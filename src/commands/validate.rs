use anyhow::{Context, Result};
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

const ALLOWED_CATEGORIES: &[&str] = &[
    "Auto Parts", "Auto Repair", "Bakery", "Banking",
    "Barbershop", "Bookstore", "Butcher", "Café",
    "Car Dealership", "Cinema", "Clothing", "Cosmetics",
    "Dentist", "Doctor", "Dry Cleaner", "Electronics",
    "Flower Shop", "Fruits & Vegetables", "Furniture", "Gas Station",
    "Grocery Store", "Gym", "Hospital", "Hotel",
    "Jewelry", "Laundry", "Mobile Shop", "Optical Store",
    "Pharmacy", "Photography", "Printing", "Real Estate",
    "Restaurant", "School", "Shoe Store", "Sports Equipment",
    "Stationery", "Supermarket", "Swimming Pool", "Tailor",
    "Tire Shop", "Toy Store", "Travel Agency", "Veterinary",
    "Rice Store", "Coffee Shop", "Tea House", "Fast Food",
    "Kebab House", "Pizza Shop", "Sandwich Shop", "Pastry Shop",
    "Juice & Ice Cream", "Dairy Shop", "Poultry & Fish",
    "Herbal Shop", "Spice Shop", "Nuts & Dried Fruits",
    "Beverage Store", "Gift Shop", "Bicycle Shop",
    "Beauty Salon", "Tattoo Studio", "Massage", "Bathhouse / Spa",
    "Motorcycle Repair", "Appliance Repair", "Phone Repair",
    "Computer Repair", "Watch Repair", "Locksmith", "Shoe Repair",
    "Typing & Translation", "Accounting", "Lawyer", "Engineering",
    "Insurance", "Exchange", "Postal", "Home Cleaning",
    "Cardiologist", "Pediatrician", "Dermatologist", "Gynecologist",
    "Ophthalmologist", "Physiotherapy", "Laboratory", "Radiology",
    "Sonography", "Clinic", "Veterinary", "Psychology",
    "Family Counseling", "Traditional Medicine", "Midwifery",
    "Kindergarten", "Language School", "Driving School",
    "Music School", "Art School", "Computer School",
    "Test Prep", "Vocational School", "Private Tutor",
    "Educational Consulting", "Sports Club", "Football Field",
    "Sports Hall", "Martial Arts", "Yoga Studio", "Pilates Studio",
    "Amusement Park", "Playground", "Theater", "Museum",
    "Art Gallery", "Car Wash", "Parking", "Taxi Service",
    "Car Rental", "Motorcycle Shop", "Moving Company",
    "Hotel Apartment", "Guest House", "Inn", "Eco-lodge",
    "Tour Operator", "Company Office", "Technical Office",
    "Architecture Office", "Engineering Office", "Accounting Office",
    "Law Office", "Insurance Office", "Employment Agency",
    "Printing House", "Publisher", "News Agency",
    "Workshop", "Wood Workshop", "Metal Workshop",
    "Sewing Workshop", "Shoe Workshop", "Gold Workshop",
    "Pottery Workshop", "Glass Workshop", "Electrical Workshop",
    "Plumbing Workshop", "Welding Workshop", "Printing Workshop",
    "Carpet Weaving",
];

const IRAN_BOUNDS: (f64, f64, f64, f64) = (25.0, 40.0, 43.5, 63.5);

struct Stats {
    files_scanned: usize,
    records_total: usize,
    errors: Vec<String>,
    warnings: Vec<String>,
}

impl Stats {
    fn new() -> Self {
        Self {
            files_scanned: 0,
            records_total: 0,
            errors: Vec::new(),
            warnings: Vec::new(),
        }
    }
}

fn validate_category(value: &Value) -> Option<String> {
    value.get("category")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
}

fn validate_record(record: &Value, stats: &mut Stats, source: &str, seen_ids: &mut HashSet<String>) {
    let id = record.get("id").and_then(|v| v.as_str()).unwrap_or("");

    // 1. id required & unique
    if id.is_empty() {
        stats.errors.push(format!("[{}] record without id", source));
        return;
    }
    if !seen_ids.insert(id.to_string()) {
        stats.errors.push(format!("[{}] duplicate id: {}", source, id));
    }

    // 2. fa / en required
    let fa = record.get("fa").and_then(|v| v.as_object());
    let en = record.get("en").and_then(|v| v.as_object());

    for (lang, lang_obj) in [("fa", fa), ("en", en)] {
        match lang_obj {
            None => {
                stats.errors.push(format!("[{}] {} missing language block", id, lang));
            }
            Some(obj) => {
                for field in ["name", "category", "address"] {
                    let value = obj.get(field).and_then(|v| v.as_str()).unwrap_or("");
                    if value.trim().is_empty() {
                        stats.errors.push(format!("[{}] {}.{} empty", id, lang, field));
                    }
                }
                // category must be allowed
                if let Some(cat) = obj.get("category").and_then(|v| v.as_str()) {
                    if !cat.trim().is_empty() && !ALLOWED_CATEGORIES.contains(&cat.trim()) {
                        stats.warnings.push(format!("[{}] {} unknown category: {}", id, lang, cat));
                    }
                }
            }
        }
    }

    // 3. city
    if let Some(city) = record.get("city") {
        let city_fa = city.get("fa").and_then(|v| v.as_str()).unwrap_or("");
        let city_en = city.get("en").and_then(|v| v.as_str()).unwrap_or("");
        if city_fa.trim().is_empty() && city_en.trim().is_empty() {
            stats.errors.push(format!("[{}] city.fa and city.en both empty", id));
        }
    } else {
        stats.errors.push(format!("[{}] missing city", id));
    }

    // 4. rating (if present)
    if let Some(rating) = record.get("rating").and_then(|v| v.as_f64()) {
        if !(0.0..=5.0).contains(&rating) {
            stats.errors.push(format!("[{}] rating out of range: {}", id, rating));
        }
    }

    // 5. phone (if present)
    if let Some(phone) = record.get("phone").and_then(|v| v.as_str()) {
        let trimmed = phone.trim();
        if !trimmed.is_empty() && trimmed.len() > 40 {
            stats.warnings.push(format!("[{}] phone too long: {}", id, trimmed));
        }
    }

    // 6. postal_code (if present)
    if let Some(postal) = record.get("postal_code").and_then(|v| v.as_str()) {
        let trimmed = postal.trim();
        if !trimmed.is_empty() && (trimmed.len() != 10 || !trimmed.chars().all(|c| c.is_ascii_digit())) {
            stats.warnings.push(format!("[{}] postal_code invalid: {}", id, trimmed));
        }
    }

    // 7. lat/lng (if present)
    let lat = record.get("lat").and_then(|v| v.as_f64());
    let lng = record.get("lng").and_then(|v| v.as_f64());
    if lat.is_some() != lng.is_some() {
        stats.errors.push(format!("[{}] lat/lng must be together", id));
    }
    if let (Some(la), Some(lo)) = (lat, lng) {
        let (min_lat, max_lat, min_lng, max_lng) = IRAN_BOUNDS;
        if la < min_lat || la > max_lat || lo < min_lng || lo > max_lng {
            stats.warnings.push(format!("[{}] lat/lng outside Iran: {}, {}", id, la, lo));
        }
    }

    // 8. fa.category should be English (not Persian)
    if let Some(cat) = validate_category(record.get("fa").unwrap_or(&Value::Null)) {
        if cat.chars().any(|c| ('\u{0600}'..='\u{06FF}').contains(&c)) {
            stats.warnings.push(format!("[{}] fa.category contains Persian: {}", id, cat));
        }
    }
}

fn validate_file(path: &Path, stats: &mut Stats, seen_ids: &mut HashSet<String>) {
    stats.files_scanned += 1;

    let raw = match fs::read_to_string(path) {
        Ok(s) => s,
        Err(e) => {
            stats.errors.push(format!("[{}] read failed: {}", path.display(), e));
            return;
        }
    };

    let value: Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(e) => {
            stats.errors.push(format!("[{}] JSON parse failed: {}", path.display(), e));
            return;
        }
    };

    match &value {
        Value::Array(arr) => {
            for record in arr {
                stats.records_total += 1;
                validate_record(record, stats, &path.display().to_string(), seen_ids);
            }
        }
        _ => {
            stats.errors.push(format!("[{}] root must be JSON array", path.display()));
        }
    }
}

pub fn run() -> Result<()> {
    println!("lbd-cli validate");

    let mut stats = Stats::new();
    let mut seen_ids: HashSet<String> = HashSet::new();

    // 1. businesses.json
    let businesses = Path::new("data/businesses.json");
    if businesses.exists() {
        validate_file(businesses, &mut stats, &mut seen_ids);
    } else {
        stats.errors.push("data/businesses.json not found".to_string());
    }

    // 2. data/provinces/IR-*.json
    let provinces_dir = Path::new("data/provinces");
    if provinces_dir.exists() {
        for entry in WalkDir::new(provinces_dir).min_depth(1).max_depth(1) {
            let entry = entry.context("walkdir")?;
            let path = entry.path();
            if path.is_file() {
                if let Some(name) = path.file_name().and_then(|s| s.to_str()) {
                    if name.starts_with("IR-") && name.ends_with(".json") && !name.contains("index") && !name.contains("fetch-state") {
                        validate_file(path, &mut stats, &mut seen_ids);
                    }
                }
            }
        }
    } else {
        stats.warnings.push("data/provinces not found".to_string());
    }

    // 3. data/provinces/index.json
    let index_path = Path::new("data/provinces/index.json");
    if index_path.exists() {
        stats.files_scanned += 1;
        match fs::read_to_string(index_path).and_then(|s| serde_json::from_str::<Value>(&s).map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))) {
            Ok(value) => {
                if let Some(provinces) = value.get("provinces").and_then(|v| v.as_array()) {
                    for prov in provinces {
                        let code = prov.get("code").and_then(|v| v.as_str()).unwrap_or("");
                        let files = prov.get("files").and_then(|v| v.as_array());
                        if code.is_empty() {
                            stats.errors.push("[index.json] province without code".to_string());
                        }
                        if files.is_none() && prov.get("file").is_none() {
                            stats.errors.push(format!("[index.json] province {} without file(s)", code));
                        }
                    }
                }
            }
            Err(e) => stats.errors.push(format!("[data/provinces/index.json] parse failed: {}", e)),
        }
    }

    // 4. Report
    println!("\n--- Validate Summary ---");
    println!("Files scanned: {}", stats.files_scanned);
    println!("Records total: {}", stats.records_total);
    println!("Errors: {}", stats.errors.len());
    println!("Warnings: {}", stats.warnings.len());

    if !stats.warnings.is_empty() {
        println!("\n--- Warnings (first 20) ---");
        for (i, w) in stats.warnings.iter().take(20).enumerate() {
            println!("  {} {}", i + 1, w);
        }
        if stats.warnings.len() > 20 {
            println!("  ... and {} more", stats.warnings.len() - 20);
        }
    }

    if !stats.errors.is_empty() {
        println!("\n--- Errors (first 20) ---");
        for (i, e) in stats.errors.iter().take(20).enumerate() {
            println!("  {} {}", i + 1, e);
        }
        if stats.errors.len() > 20 {
            println!("  ... and {} more", stats.errors.len() - 20);
        }
        println!("\nValidation FAILED");
        std::process::exit(1);
    }

    println!("\nValidation OK");
    Ok(())
}
