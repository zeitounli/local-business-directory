use anyhow::{Context, Result};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

const SEARCH_INDEX_PARTS: usize = 5;
const ITEMS_PER_PART: usize = 50000;
const SITEMAP_URLS_PER_FILE: usize = 10000;

#[derive(Clone)]
pub struct BusinessRecord {
    pub id: String,
    pub name_fa: String,
    pub name_en: String,
    pub category: String,
    pub city_fa: String,
    pub city_en: String,
    pub province_code: String,
    pub province_fa: String,
    pub province_en: String,
    pub address_fa: String,
    pub address_en: String,
    pub description_fa: String,
    pub description_en: String,
    pub phone: String,
    pub rating: f64,
}

pub struct Province {
    pub code: String,
    pub fa: String,
    pub en: String,
    pub slug: String,
    pub records: Vec<BusinessRecord>,
}

pub struct SiteConfig {
    pub name_fa: String,
    pub name_en: String,
    pub url: String,
    pub year: String,
}

fn load_config() -> SiteConfig {
    let defaults = SiteConfig {
        name_fa: "ویترین محلی".to_string(),
        name_en: "Local Directory".to_string(),
        url: "https://zeitounli.github.io/local-business-directory".to_string(),
        year: "2026".to_string(),
    };
    let path = Path::new("config.json");
    if !path.exists() {
        return defaults;
    }
    let raw = match fs::read_to_string(path) {
        Ok(s) => s,
        Err(_) => return defaults,
    };
    let value: Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(_) => return defaults,
    };
    let name = value.get("siteName").and_then(|v| v.as_object());
    SiteConfig {
        name_fa: name
            .and_then(|n| n.get("fa"))
            .and_then(|v| v.as_str())
            .unwrap_or(&defaults.name_fa)
            .to_string(),
        name_en: name
            .and_then(|n| n.get("en"))
            .and_then(|v| v.as_str())
            .unwrap_or(&defaults.name_en)
            .to_string(),
        url: value
            .get("siteUrl")
            .and_then(|v| v.as_str())
            .unwrap_or(&defaults.url)
            .trim_end_matches('/')
            .to_string(),
        year: value
            .get("guideYear")
            .map(|v| v.to_string())
            .unwrap_or(defaults.year),
    }
}

fn load_provinces_index() -> Result<BTreeMap<String, (String, String, String)>> {
    let mut result = BTreeMap::new();
    let path = Path::new("data/provinces/index.json");
    if !path.exists() {
        return Ok(result);
    }
    let raw = fs::read_to_string(path).context("reading index.json")?;
    let value: Value = serde_json::from_str(&raw).context("parsing index.json")?;
    if let Some(provinces) = value.get("provinces").and_then(|v| v.as_array()) {
        for p in provinces {
            let code = p.get("code").and_then(|v| v.as_str()).unwrap_or("");
            let fa = p.get("fa").and_then(|v| v.as_str()).unwrap_or("");
            let en = p.get("en").and_then(|v| v.as_str()).unwrap_or("");
            let slug = p.get("slug").and_then(|v| v.as_str()).unwrap_or("");
            if !code.is_empty() {
                result.insert(
                    code.to_string(),
                    (fa.to_string(), en.to_string(), slug.to_string()),
                );
            }
        }
    }
    Ok(result)
}

fn extract_business(value: &Value, code: &str, province_fa: &str, province_en: &str) -> Option<BusinessRecord> {
    let id = value.get("id").and_then(|v| v.as_str())?.to_string();
    let fa = value.get("fa")?.as_object()?;
    let en = value.get("en")?.as_object()?;

    let city = value.get("city").and_then(|v| v.as_object());
    let city_fa = city
        .and_then(|c| c.get("fa"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let city_en = city
        .and_then(|c| c.get("en"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    Some(BusinessRecord {
        id,
        name_fa: fa.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        name_en: en.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        category: en
            .get("category")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string(),
        city_fa,
        city_en,
        province_code: code.to_string(),
        province_fa: province_fa.to_string(),
        province_en: province_en.to_string(),
        address_fa: fa.get("address").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        address_en: en.get("address").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        description_fa: fa.get("description").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        description_en: en.get("description").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        phone: value.get("phone").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        rating: value.get("rating").and_then(|v| v.as_f64()).unwrap_or(0.0),
    })
}

fn load_provinces(config: &SiteConfig) -> Result<Vec<Province>> {
    let mut provinces_map: BTreeMap<String, Province> = BTreeMap::new();
    let index = load_provinces_index()?;

    let dir = Path::new("data/provinces");
    if !dir.exists() {
        return Ok(Vec::new());
    }

    for entry in WalkDir::new(dir).min_depth(1).max_depth(1) {
        let entry = entry?;
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = path.file_name().and_then(|s| s.to_str()).unwrap_or("");
        if !name.starts_with("IR-") || !name.ends_with(".json") {
            continue;
        }
        if name.contains("index") || name.contains("fetch-state") {
            continue;
        }

        let code = name.trim_end_matches(".json").to_string();
        let (fa, en, slug) = index
            .get(&code)
            .cloned()
            .unwrap_or_else(|| (code.clone(), code.clone(), code.to_lowercase().replace('-', "-")));

        let raw = fs::read_to_string(path).with_context(|| format!("reading {:?}", path))?;
        let value: Value = serde_json::from_str(&raw).with_context(|| format!("parsing {:?}", path))?;

        let mut records = Vec::new();
        if let Value::Array(arr) = value {
            for v in arr {
                if let Some(rec) = extract_business(&v, &code, &fa, &en) {
                    records.push(rec);
                }
            }
        }

        provinces_map
            .entry(code.clone())
            .and_modify(|p| p.records.extend(records.clone()))
            .or_insert(Province {
                code,
                fa,
                en,
                slug,
                records,
            });
    }

    let _ = config; // reserved for future use
    Ok(provinces_map.into_values().collect())
}

// ---------- Public entry ----------

pub fn run() -> Result<()> {
    println!("lbd-cli generate-seo");
    println!("Loading configuration...");
    let config = load_config();
    println!("Site URL: {}", config.url);

    println!("Loading province data...");
    let provinces = load_provinces(&config)?;
    let total_records: usize = provinces.iter().map(|p| p.records.len()).sum();
    println!(
        "Loaded {} provinces, {} records",
        provinces.len(),
        total_records
    );

    // 1. Build search index
    build_search_index(&provinces)?;

    // 2. Build sitemaps
    crate::commands::seo_sitemaps::write_sitemaps(&config, &provinces, SITEMAP_URLS_PER_FILE)?;

    // 3. Build province pages
    crate::commands::seo_templates::write_province_pages(&config, &provinces)?;

    // 4. Build category×city pages
    crate::commands::seo_templates::write_category_city_pages(&config, &provinces)?;

    println!("\n--- Summary ---");
    println!("Provinces: {}", provinces.len());
    println!("Records: {}", total_records);
    println!("Wrote: data/search-index.json");
    println!("Wrote: sitemap*.xml");
    println!("Wrote: *-province.html");
    println!("Wrote: *-{category}.html");
    println!("Done.");

    Ok(())
}

fn build_search_index(provinces: &[Province]) -> Result<()> {
    println!("\nBuilding search index...");

    let mut entries: Vec<Value> = Vec::new();
    let mut by_province: BTreeMap<String, usize> = BTreeMap::new();
    let mut by_category: BTreeMap<String, usize> = BTreeMap::new();

    for prov in provinces {
        *by_province.entry(prov.code.clone()).or_insert(0) += prov.records.len();
        for rec in &prov.records {
            *by_category.entry(rec.category.clone()).or_insert(0) += 1;
            entries.push(json!({
                "id": rec.id,
                "n_fa": rec.name_fa,
                "n_en": rec.name_en,
                "cat": rec.category,
                "c_fa": rec.city_fa,
                "c_en": rec.city_en,
                "p": rec.province_code,
                "a_fa": rec.address_fa,
                "a_en": rec.address_en,
            }));
        }
    }

    let total = entries.len();
    let chunk_size = ITEMS_PER_PART.max(1);
    let chunks: Vec<&[Value]> = entries.chunks(chunk_size).collect();
    let parts_count = chunks.len().min(SEARCH_INDEX_PARTS.max(1));

    let mut manifest_parts: Vec<Value> = Vec::new();
    for (i, chunk) in chunks.iter().take(parts_count).enumerate() {
        let part_path = format!("data/search-index-{}.json", i + 1);
        let part_value = json!({
            "part": i + 1,
            "count": chunk.len(),
            "items": chunk,
        });
        fs::write(&part_path, format!("{}\n", serde_json::to_string(&part_value)?))
            .with_context(|| format!("writing {}", part_path))?;
        manifest_parts.push(json!({
            "part": i + 1,
            "file": format!("search-index-{}.json", i + 1),
            "count": chunk.len(),
        }));
        println!("  wrote {} ({} items)", part_path, chunk.len());
    }

    let manifest = json!({
        "version": "1.0",
        "total": total,
        "parts": manifest_parts,
        "by_province": by_province,
        "by_category": by_category,
    });
    fs::write(
        "data/search-index.json",
        format!("{}\n", serde_json::to_string_pretty(&manifest)?),
    )
    .context("writing data/search-index.json")?;
    println!("  wrote data/search-index.json ({} items, {} parts)", total, manifest_parts.len());

    Ok(())
}
