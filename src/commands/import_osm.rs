use anyhow::{Context, Result};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::Semaphore;

use super::osm_data::{province_by_code, CityBbox, PROVINCES};

const OSM_MIRRORS: &[&str] = &[
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.openstreetmap.ru/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.osm.ch/api/interpreter",
];

const OSM_CATEGORIES: &[(&str, &str, &str, &str)] = &[
    ("shop", "hairdresser", "Barbershop", "آرایشگاه"),
    ("shop", "car_repair", "Auto Repair", "تعمیرگاه خودرو"),
    ("amenity", "cafe", "Café", "کافه"),
    ("amenity", "restaurant", "Restaurant", "رستوران"),
    ("amenity", "pharmacy", "Pharmacy", "داروخانه"),
    ("shop", "bakery", "Bakery", "نانوایی"),
    ("shop", "supermarket", "Supermarket", "سوپرمارکت"),
    ("shop", "greengrocer", "Fruits & Vegetables", "میوه و سبزی‌فروشی"),
    ("shop", "butcher", "Butcher", "قصابی"),
    ("amenity", "fuel", "Gas Station", "پمپ بنزین"),
    ("shop", "clothes", "Clothing", "پوشاک"),
    ("shop", "shoes", "Shoe Store", "کفش فروشی"),
    ("shop", "mobile_phone", "Mobile Shop", "موبایل فروشی"),
    ("amenity", "bank", "Banking", "خدمات بانکی"),
    ("tourism", "hotel", "Hotel", "هتل"),
    ("amenity", "hospital", "Hospital", "بیمارستان"),
    ("amenity", "school", "School", "مدرسه"),
    ("shop", "florist", "Flower Shop", "گل فروشی"),
    ("shop", "books", "Bookstore", "کتاب‌فروشی"),
    ("shop", "electronics", "Electronics", "لوازم برقی"),
];

const SLEEP_MS: u64 = 500;
const CONCURRENCY: usize = 3;

fn slug(value: &str) -> String {
    let s: String = value
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    s.split('-').filter(|p| !p.is_empty()).collect::<Vec<_>>().join("-")
}

fn deterministic_rating(seed: &str) -> f64 {
    let mut hash: i32 = 0;
    for c in seed.chars() {
        hash = (hash.wrapping_shl(5)).wrapping_sub(hash).wrapping_add(c as i32);
    }
    let normalized = (hash.abs() % 1000) as f64 / 1000.0;
    (3.8 + normalized) * 10.0 / 10.0
}

fn osm_address(tags: &Value, city: &str) -> String {
    let mut parts: Vec<String> = Vec::new();
    if let Some(street) = tags.get("addr:street").and_then(|v| v.as_str()) {
        if !street.is_empty() { parts.push(street.to_string()); }
    }
    if let Some(house) = tags.get("addr:housenumber").and_then(|v| v.as_str()) {
        if !house.is_empty() { parts.push(house.to_string()); }
    }
    parts.push(city.to_string());
    parts.join(", ").chars().take(500).collect()
}

fn normalize_osm_place(
    element: &Value,
    city_fa: &str,
    city_en: &str,
    category_en: &str,
    category_fa: &str,
) -> Option<Value> {
    let tags = element.get("tags")?.as_object()?;
    let name = tags
        .get("name")
        .or_else(|| tags.get("name:en"))
        .or_else(|| tags.get("name:fa"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .chars()
        .take(160)
        .collect::<String>();

    if name.is_empty() {
        return None;
    }

    let address = osm_address(element.get("tags")?, city_fa);
    let phone = tags
        .get("phone")
        .or_else(|| tags.get("contact:phone"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .chars()
        .take(60)
        .collect::<String>();

    let osm_type = element.get("type").and_then(|v| v.as_str()).unwrap_or("");
    let osm_id = element
        .get("id")
        .and_then(|v| v.as_i64())
        .map(|n| format!("{}/{}", osm_type, n))
        .unwrap_or_else(|| "0/0".to_string());

    let id = format!(
        "import-{}-{}",
        slug(&name),
        slug(&osm_id).chars().take(24).collect::<String>()
    );

    let rating = deterministic_rating(&osm_id);

    Some(json!({
        "id": id,
        "phone": phone,
        "rating": rating,
        "city": { "fa": city_fa, "en": city_en },
        "fa": {
            "name": name,
            "category": category_en,
            "address": address,
            "description": format!("{} محلی در {}", category_fa, city_fa),
            "tags": []
        },
        "en": {
            "name": name,
            "category": category_en,
            "address": address,
            "description": format!("Local {} in {}", category_en, city_en),
            "tags": []
        },
        "source": "osm",
        "osm_id": osm_id
    }))
}

async fn overpass_query(
    client: &reqwest::Client,
    query: &str,
) -> Result<Vec<Value>, String> {
    let mut last_error = String::new();

    for mirror in OSM_MIRRORS {
        let url = format!("{}?data={}", mirror, urlencoding_encode(query));
        match client
            .get(&url)
            .header("User-Agent", "lbd-cli/0.1 (https://github.com/zeitounli/local-business-directory)")
            .header("Accept", "application/json")
            .timeout(Duration::from_secs(60))
            .send()
            .await
        {
            Ok(response) => {
                if !response.status().is_success() {
                    last_error = format!("{} → HTTP {}", mirror, response.status());
                    continue;
                }
                match response.json::<Value>().await {
                    Ok(value) => {
                        if let Some(elements) = value.get("elements").and_then(|v| v.as_array()) {
                            return Ok(elements.clone());
                        }
                        last_error = format!("{} → no elements", mirror);
                    }
                    Err(e) => {
                        last_error = format!("{} → JSON error: {}", mirror, e);
                    }
                }
            }
            Err(e) => {
                last_error = format!("{} → {}", mirror, e);
            }
        }
    }

    Err(last_error)
}

fn urlencoding_encode(value: &str) -> String {
    let mut out = String::new();
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            _ => {
                out.push_str(&format!("%{:02X}", byte));
            }
        }
    }
    out
}

fn build_overpass_query(bbox: &CityBbox, osm_key: &str, osm_value: &str) -> String {
    format!(
        "[out:json][timeout:25];(nwr[\"{}\"=\"{}\"]({},{},{},{}););out center 50;",
        osm_key, osm_value, bbox.south, bbox.west, bbox.north, bbox.east
    )
}

fn load_existing_ids(path: &Path) -> Result<(Vec<Value>, HashSet<String>)> {
    if !path.exists() {
        return Ok((Vec::new(), HashSet::new()));
    }
    let raw = fs::read_to_string(path).with_context(|| format!("reading {:?}", path))?;
    let value: Value = serde_json::from_str(&raw).with_context(|| format!("parsing {:?}", path))?;
    let arr = value.as_array().cloned().unwrap_or_default();
    let mut ids = HashSet::new();
    for v in &arr {
        if let Some(id) = v.get("id").and_then(|v| v.as_str()) {
            ids.insert(id.to_string());
        }
    }
    Ok((arr, ids))
}

async fn import_one_province(
    client: &reqwest::Client,
    code: &str,
    fa: &str,
    en: &str,
    bbox: &CityBbox,
) -> Result<(usize, usize)> {
    let path = format!("data/provinces/{}.json", code);
    let file_path = Path::new(&path);
    let (mut existing, mut existing_ids) = load_existing_ids(file_path)?;
    let initial_count = existing.len();
    let mut added = 0usize;

    println!("  [{}] Province {} — {} ({})", code, code, fa, en);
    println!("    [{}] Existing: {} records", code, initial_count);

    for (osm_key, osm_value, category_en, category_fa) in OSM_CATEGORIES {
        let query = build_overpass_query(bbox, osm_key, osm_value);
        print!("    [{}] 🔍 {} / {} ... ", code, osm_key, osm_value);
        std::io::Write::flush(&mut std::io::stdout()).ok();

        match overpass_query(client, &query).await {
            Ok(elements) => {
                let mut new_in_cat = 0usize;
                for element in &elements {
                    if let Some(record) = normalize_osm_place(
                        element,
                        fa,
                        en,
                        category_en,
                        category_fa,
                    ) {
                        let id = record.get("id").and_then(|v| v.as_str()).unwrap_or("");
                        if !existing_ids.contains(id) {
                            existing_ids.insert(id.to_string());
                            existing.push(record);
                            new_in_cat += 1;
                        }
                    }
                }
                println!("[{}] {} found, {} new", code, elements.len(), new_in_cat);
                added += new_in_cat;
            }
            Err(e) => {
                println!("[{}] ⚠️ failed: {}", code, e);
            }
        }

        tokio::time::sleep(Duration::from_millis(SLEEP_MS)).await;
    }

    let total = existing.len();
    let content = format!("{}\n", serde_json::to_string_pretty(&existing)?);
    fs::write(file_path, content).with_context(|| format!("writing {:?}", file_path))?;

    println!("    [{}] Total after: {} (+{})", code, total, added);
    Ok((total, added))
}

async fn import_all(
    client: reqwest::Client,
    semaphore: Arc<Semaphore>,
) -> Vec<(String, Result<(usize, usize)>)> {
    let mut handles = Vec::new();

    for prov in PROVINCES {
        let client = client.clone();
        let sem = semaphore.clone();
        let code = prov.code.to_string();
        let fa = prov.fa.to_string();
        let en = prov.en.to_string();
        let bbox = CityBbox {
            south: prov.bbox.south,
            west: prov.bbox.west,
            north: prov.bbox.north,
            east: prov.bbox.east,
        };

        let handle = tokio::spawn(async move {
            let _permit = sem.acquire_owned().await;
            let result = import_one_province(&client, &code, &fa, &en, &bbox).await;
            (code, result)
        });

        handles.push(handle);
    }

    let mut results = Vec::new();
    for handle in handles {
        match handle.await {
            Ok((code, result)) => results.push((code, result)),
            Err(e) => results.push(("<join-error>".to_string(), Err(anyhow::anyhow!("join error: {}", e)))),
        }
    }
    results
}

pub async fn run(province: Option<String>) -> Result<()> {
    println!("lbd-cli import-osm");
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(120))
        .build()
        .context("building HTTP client")?;

    let target = province.as_deref().unwrap_or("all");

    if target == "all" {
        println!("Importing ALL provinces ({} total) with concurrency {}", PROVINCES.len(), CONCURRENCY);
        let semaphore = Arc::new(Semaphore::new(CONCURRENCY));
        let results = import_all(client, semaphore).await;

        let mut total_added = 0usize;
        let mut ok_count = 0usize;
        let mut fail_count = 0usize;
        let mut failures: Vec<(String, String)> = Vec::new();

        for (code, result) in &results {
            match result {
                Ok((_total, added)) => {
                    total_added += added;
                    ok_count += 1;
                }
                Err(e) => {
                    fail_count += 1;
                    failures.push((code.clone(), format!("{}", e)));
                }
            }
        }

        println!("\n--- Summary ---");
        println!("Provinces OK: {}", ok_count);
        println!("Provinces failed: {}", fail_count);
        println!("New records total: +{}", total_added);
        if !failures.is_empty() {
            println!("\nFailed provinces:");
            for (code, err) in &failures {
                println!("  - {}: {}", code, err);
            }
        }
    } else {
        let code = if target.to_uppercase().starts_with("IR-") {
            target.to_uppercase()
        } else {
            format!("IR-{}", target.trim_start_matches('0'))
        };

        let prov = province_by_code(&code)
            .with_context(|| format!("unknown province code: {}", code))?;
        println!("Importing province {} ({})", prov.code, prov.fa);

        let bbox = CityBbox {
            south: prov.bbox.south,
            west: prov.bbox.west,
            north: prov.bbox.north,
            east: prov.bbox.east,
        };
        let (total, added) =
            import_one_province(&client, prov.code, prov.fa, prov.en, &bbox).await?;

        println!("\n--- Summary ---");
        println!("Province: {} ({})", prov.code, prov.fa);
        println!("New records: +{}", added);
        println!("Total: {}", total);
    }

    Ok(())
}
