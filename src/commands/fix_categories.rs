use anyhow::{Context, Result};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

fn category_map() -> HashMap<&'static str, &'static str> {
    let mut m = HashMap::new();

    // Food & Drink
    m.insert("رستوران", "Restaurant");
    m.insert("فست‌فود", "Fast Food");
    m.insert("فست فود", "Fast Food");
    m.insert("کافه", "Café");
    m.insert("قهوه‌فروشی", "Coffee Shop");
    m.insert("قهوه فروشی", "Coffee Shop");
    m.insert("چای‌خانه", "Tea House");
    m.insert("چای خانه", "Tea House");
    m.insert("آبمیوه و بستنی", "Juice & Ice Cream");
    m.insert("قنادی", "Pastry Shop");
    m.insert("نانوایی", "Bakery");
    m.insert("کبابی", "Kebab House");
    m.insert("پیتزا فروشی", "Pizza Shop");
    m.insert("ساندویچ فروشی", "Sandwich Shop");
    m.insert("برنج‌فروشی", "Rice Store");
    m.insert("برنج فروشی", "Rice Store");
    m.insert("خواربار فروشی", "Grocery Store");
    m.insert("خواربارفروشی", "Grocery Store");
    m.insert("سوپرمارکت", "Supermarket");
    m.insert("میوه و سبزی‌فروشی", "Fruits & Vegetables");
    m.insert("میوه و سبزی فروشی", "Fruits & Vegetables");
    m.insert("قصابی", "Butcher");
    m.insert("مرغ و ماهی فروشی", "Poultry & Fish");
    m.insert("لبنیات فروشی", "Dairy Shop");
    m.insert("عطاری", "Herbal Shop");
    m.insert("ادویه‌فروشی", "Spice Shop");
    m.insert("ادویه فروشی", "Spice Shop");
    m.insert("خشکبار فروشی", "Nuts & Dried Fruits");
    m.insert("نوشیدنی فروشی", "Beverage Store");

    // Shopping
    m.insert("پوشاک", "Clothing");
    m.insert("کفش فروشی", "Shoe Store");
    m.insert("کیف فروشی", "Bag Store");
    m.insert("پوشاک ورزشی", "Sportswear");
    m.insert("لباس عروس", "Bridal Shop");
    m.insert("پارچه فروشی", "Fabric Store");
    m.insert("خیاطی", "Tailor");
    m.insert("طلا و جواهر", "Jewelry");
    m.insert("طلافروشی", "Jewelry");
    m.insert("ساعت فروشی", "Watch Shop");
    m.insert("عینک فروشی", "Optical Store");
    m.insert("عینک‌فروشی", "Optical Store");
    m.insert("لوازم آرایشی و بهداشتی", "Cosmetics");
    m.insert("آرایشی‌بهداشتی", "Cosmetics");
    m.insert("عطر و ادکلن", "Perfume Shop");
    m.insert("لوازم خانگی", "Home Appliances");
    m.insert("لوازم آشپزخانه", "Kitchenware");
    m.insert("مبلمان و دکوراسیون", "Furniture");
    m.insert("مبلمان", "Furniture");
    m.insert("فرش و موکت", "Carpet Store");
    m.insert("پرده و پارچه", "Curtains");
    m.insert("لوازم برقی", "Electronics");
    m.insert("موبایل فروشی", "Mobile Shop");
    m.insert("فروشگاه موبایل", "Mobile Shop");
    m.insert("کامپیوتر و لپ‌تاپ", "Computer Store");
    m.insert("کتاب فروشی", "Bookstore");
    m.insert("کتاب‌فروشی", "Bookstore");
    m.insert("لوازم‌التحریر", "Stationery");
    m.insert("لوازم التحریر", "Stationery");
    m.insert("اسباب‌بازی", "Toy Store");
    m.insert("اسباب بازی", "Toy Store");
    m.insert("گل فروشی", "Flower Shop");
    m.insert("گل‌فروشی", "Flower Shop");
    m.insert("هدیه فروشی", "Gift Shop");
    m.insert("لوازم ورزشی", "Sports Equipment");
    m.insert("دوچرخه فروشی", "Bicycle Shop");

    // Services
    m.insert("آرایشگاه مردانه", "Barbershop");
    m.insert("آرایشگاه", "Barbershop");
    m.insert("سالن زیبایی", "Beauty Salon");
    m.insert("خالکوبی", "Tattoo Studio");
    m.insert("ماساژ", "Massage");
    m.insert("حمام و سونا", "Bathhouse / Spa");
    m.insert("خشکشویی", "Dry Cleaner");
    m.insert("خشک‌شویی", "Dry Cleaner");
    m.insert("لباسشویی", "Laundry");
    m.insert("لباس‌شویی", "Laundry");
    m.insert("تعمیرگاه خودرو", "Auto Repair");
    m.insert("تعمیرگاه موتورسیکلت", "Motorcycle Repair");
    m.insert("لوازم یدکی خودرو", "Auto Parts");
    m.insert("لاستیک فروشی", "Tire Shop");
    m.insert("لاستیک‌فروشی", "Tire Shop");
    m.insert("تعمیر لوازم خانگی", "Appliance Repair");
    m.insert("تعمیر موبایل", "Phone Repair");
    m.insert("تعمیر کامپیوتر", "Computer Repair");
    m.insert("تعمیر ساعت", "Watch Repair");
    m.insert("کلید سازی", "Locksmith");
    m.insert("تعمیر کفش", "Shoe Repair");
    m.insert("عکاسی", "Photography");
    m.insert("آتلیه عکاسی", "Photography");
    m.insert("چاپ و تبلیغات", "Printing");
    m.insert("چاپخانه", "Printing");
    m.insert("تایپ و ترجمه", "Typing & Translation");
    m.insert("حسابداری", "Accounting");
    m.insert("وکالت", "Lawyer");
    m.insert("مهندسی و معماری", "Engineering");
    m.insert("مشاور املاک", "Real Estate");
    m.insert("بیمه", "Insurance");
    m.insert("صرافی", "Exchange");
    m.insert("خدمات بانکی", "Banking");
    m.insert("خدمات پستی", "Postal");
    m.insert("نظافت منزل", "Home Cleaning");

    // Health
    m.insert("داروخانه", "Pharmacy");
    m.insert("پزشک عمومی", "Doctor");
    m.insert("پزشک", "Doctor");
    m.insert("دندانپزشکی", "Dentist");
    m.insert("دندان‌پزشک", "Dentist");
    m.insert("متخصص قلب", "Cardiologist");
    m.insert("متخصص اطفال", "Pediatrician");
    m.insert("متخصص پوست", "Dermatologist");
    m.insert("متخصص زنان", "Gynecologist");
    m.insert("متخصص چشم", "Ophthalmologist");
    m.insert("فیزیوتراپی", "Physiotherapy");
    m.insert("آزمایشگاه", "Laboratory");
    m.insert("رادیولوژی", "Radiology");
    m.insert("سونوگرافی", "Sonography");
    m.insert("کلینیک", "Clinic");
    m.insert("بیمارستان", "Hospital");
    m.insert("دامپزشکی", "Veterinary");
    m.insert("روانشناسی", "Psychology");
    m.insert("مشاوره خانواده", "Family Counseling");
    m.insert("طب سنتی", "Traditional Medicine");
    m.insert("مامایی", "Midwifery");

    // Education
    m.insert("مهدکودک", "Kindergarten");
    m.insert("دبستان / دبیرستان", "School");
    m.insert("مدرسه", "School");
    m.insert("آموزشگاه زبان", "Language School");
    m.insert("آموزشگاه رانندگی", "Driving School");
    m.insert("آموزشگاه موسیقی", "Music School");
    m.insert("آموزشگاه هنر", "Art School");
    m.insert("آموزشگاه کامپیوتر", "Computer School");
    m.insert("آموزشگاه کنکور", "Test Prep");
    m.insert("آموزشگاه فنی‌وحرفه‌ای", "Vocational School");
    m.insert("مربی خصوصی", "Private Tutor");
    m.insert("مشاوره تحصیلی", "Educational Consulting");

    // Sports
    m.insert("باشگاه بدنسازی", "Gym");
    m.insert("استخر", "Swimming Pool");
    m.insert("باشگاه ورزشی", "Sports Club");
    m.insert("زمین فوتبال", "Football Field");
    m.insert("سالن ورزشی", "Sports Hall");
    m.insert("باشگاه رزمی", "Martial Arts");
    m.insert("باشگاه یوگا", "Yoga Studio");
    m.insert("باشگاه پیلاتس", "Pilates Studio");
    m.insert("شهربازی", "Amusement Park");
    m.insert("پارک بازی", "Playground");
    m.insert("سینما", "Cinema");
    m.insert("تئاتر", "Theater");
    m.insert("موزه", "Museum");
    m.insert("گالری هنری", "Art Gallery");

    // Automotive
    m.insert("نمایشگاه خودرو", "Car Dealership");
    m.insert("کارواش", "Car Wash");
    m.insert("پارکینگ", "Parking");
    m.insert("تاکسی سرویس", "Taxi Service");
    m.insert("اجاره خودرو", "Car Rental");
    m.insert("موتورسیکلت فروشی", "Motorcycle Shop");
    m.insert("باربری", "Moving Company");
    m.insert("پمپ بنزین", "Gas Station");

    // Accommodation
    m.insert("هتل", "Hotel");
    m.insert("هتل آپارتمان", "Hotel Apartment");
    m.insert("مهمان‌پذیر", "Guest House");
    m.insert("مسافرخانه", "Inn");
    m.insert("اقامتگاه بوم‌گردی", "Eco-lodge");
    m.insert("آژانس مسافرتی", "Travel Agency");
    m.insert("تور گردشگری", "Tour Operator");

    // Office
    m.insert("دفتر شرکت", "Company Office");
    m.insert("دفتر فنی", "Technical Office");
    m.insert("دفتر معماری", "Architecture Office");
    m.insert("دفتر مهندسی", "Engineering Office");
    m.insert("دفتر حسابداری", "Accounting Office");
    m.insert("دفتر وکالت", "Law Office");
    m.insert("دفتر بیمه", "Insurance Office");
    m.insert("دفتر استخدام", "Employment Agency");
    m.insert("چاپخانه", "Printing House");
    m.insert("انتشارات", "Publisher");
    m.insert("خبرگزاری", "News Agency");

    // Industry
    m.insert("کارگاه تولیدی", "Workshop");
    m.insert("کارگاه چوب", "Wood Workshop");
    m.insert("کارگاه فلز", "Metal Workshop");
    m.insert("کارگاه خیاطی", "Sewing Workshop");
    m.insert("کارگاه کفش", "Shoe Workshop");
    m.insert("کارگاه طلا", "Gold Workshop");
    m.insert("کارگاه سفال", "Pottery Workshop");
    m.insert("کارگاه شیشه", "Glass Workshop");
    m.insert("کارگاه برق", "Electrical Workshop");
    m.insert("کارگاه لوله‌کشی", "Plumbing Workshop");
    m.insert("کارگاه جوشکاری", "Welding Workshop");
    m.insert("کارگاه چاپ", "Printing Workshop");
    m.insert("کارگاه قالی‌بافی", "Carpet Weaving");

    m
}

fn collect_files(explicit: &Option<String>) -> Result<Vec<PathBuf>> {
    if let Some(path) = explicit {
        let p = PathBuf::from(path);
        if !p.exists() {
            anyhow::bail!("File not found: {}", path);
        }
        return Ok(vec![p]);
    }

    let mut files = Vec::new();
    let businesses = Path::new("data/businesses.json");
    if businesses.exists() {
        files.push(businesses.to_path_buf());
    }

    let provinces_dir = Path::new("data/provinces");
    if provinces_dir.exists() {
        for entry in WalkDir::new(provinces_dir).min_depth(1).max_depth(1) {
            let entry = entry?;
            let path = entry.path();
            if path.is_file() {
                if let Some(name) = path.file_name().and_then(|s| s.to_str()) {
                    if name.starts_with("IR-") && name.ends_with(".json") && !name.contains("index") && !name.contains("fetch-state") {
                        files.push(path.to_path_buf());
                    }
                }
            }
        }
    }

    Ok(files)
}

fn normalize_value(value: &mut Value, map: &HashMap<&str, &str>, stats: &mut (usize, usize)) -> bool {
    let mut changed = false;

    match value {
        Value::Array(arr) => {
            for item in arr.iter_mut() {
                if normalize_record(item, map, stats) {
                    changed = true;
                }
            }
        }
        Value::Object(obj) => {
            if obj.contains_key("fa") || obj.contains_key("en") {
                if normalize_record(value, map, stats) {
                    changed = true;
                }
            } else {
                for (_k, v) in obj.iter_mut() {
                    if normalize_value(v, map, stats) {
                        changed = true;
                    }
                }
            }
        }
        _ => {}
    }

    changed
}

fn normalize_record(value: &mut Value, map: &HashMap<&str, &str>, stats: &mut (usize, usize)) -> bool {
    let mut changed = false;
    if let Value::Object(obj) = value {
        if let Some(fa) = obj.get_mut("fa") {
            if let Value::Object(fa_obj) = fa {
                if let Some(cat_val) = fa_obj.get_mut("category") {
                    if let Value::String(cat) = cat_val {
                        let original = cat.clone();
                        let trimmed = original.trim();
                        if let Some(en) = map.get(trimmed) {
                            *cat = en.to_string();
                            stats.1 += 1;
                            changed = true;
                        } else if original != trimmed {
                            *cat = trimmed.to_string();
                            stats.1 += 1;
                            changed = true;
                        }
                        if changed {
                            stats.0 += 1;
                        }
                    }
                }
            }
        }
    }
    changed
}

pub fn run(file: Option<String>, dry_run: bool) -> Result<()> {
    let files = collect_files(&file).context("collecting target files")?;
    if files.is_empty() {
        println!("No JSON files found. Are you in the repository root?");
        return Ok(());
    }

    let map = category_map();
    let mut total_records_changed: usize = 0;
    let mut total_categories_fixed: usize = 0;
    let mut total_files_changed: usize = 0;

    for path in &files {
        let raw = fs::read_to_string(path).with_context(|| format!("reading {:?}", path))?;
        let mut value: Value = serde_json::from_str(&raw).with_context(|| format!("parsing {:?}", path))?;

        let mut stats = (0usize, 0usize);
        let before = value.clone();
        normalize_value(&mut value, &map, &mut stats);

        if value != before {
            total_files_changed += 1;
            total_records_changed += stats.0;
            total_categories_fixed += stats.1;

            if dry_run {
                println!("[dry-run] would update {} ({} records, {} categories)", path.display(), stats.0, stats.1);
            } else {
                let out = serde_json::to_string_pretty(&value)?;
                fs::write(path, format!("{}\n", out)).with_context(|| format!("writing {:?}", path))?;
                println!("updated {} ({} records, {} categories)", path.display(), stats.0, stats.1);
            }
        }
    }

    println!("\n--- Summary ---");
    println!("Files scanned: {}", files.len());
    println!("Files changed: {}", total_files_changed);
    println!("Records changed: {}", total_records_changed);
    println!("Categories fixed: {}", total_categories_fixed);
    if dry_run {
        println!("(dry-run: no files were written)");
    }

    Ok(())
}
