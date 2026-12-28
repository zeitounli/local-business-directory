use anyhow::{Context, Result};
use std::collections::BTreeMap;
use std::fs;

use super::generate_seo::{BusinessRecord, Province, SiteConfig};

const CATEGORY_FA: &[(&str, &str)] = &[
    ("Auto Parts", "لوازم یدکی خودرو"),
    ("Auto Repair", "تعمیرگاه خودرو"),
    ("Bakery", "نانوایی"),
    ("Banking", "خدمات بانکی"),
    ("Barbershop", "آرایشگاه"),
    ("Bookstore", "کتاب‌فروشی"),
    ("Butcher", "قصابی"),
    ("Café", "کافه"),
    ("Car Dealership", "نمایشگاه خودرو"),
    ("Cinema", "سینما"),
    ("Clothing", "پوشاک"),
    ("Cosmetics", "آرایشی‌بهداشتی"),
    ("Dentist", "دندان‌پزشک"),
    ("Doctor", "پزشک"),
    ("Dry Cleaner", "خشک‌شویی"),
    ("Electronics", "لوازم برقی"),
    ("Flower Shop", "گل‌فروشی"),
    ("Fruits & Vegetables", "میوه و سبزی‌فروشی"),
    ("Furniture", "مبلمان"),
    ("Gas Station", "پمپ بنزین"),
    ("Grocery Store", "خواربارفروشی"),
    ("Gym", "باشگاه بدنسازی"),
    ("Hospital", "بیمارستان"),
    ("Hotel", "هتل"),
    ("Jewelry", "طلافروشی"),
    ("Laundry", "لباس‌شویی"),
    ("Mobile Shop", "فروشگاه موبایل"),
    ("Optical Store", "عینک‌فروشی"),
    ("Pharmacy", "داروخانه"),
    ("Photography", "آتلیه عکاسی"),
    ("Printing", "چاپخانه"),
    ("Real Estate", "مشاور املاک"),
    ("Restaurant", "رستوران"),
    ("School", "مدرسه"),
    ("Shoe Store", "فروشگاه کفش"),
    ("Sports Equipment", "لوازم ورزشی"),
    ("Stationery", "لوازم‌التحریر"),
    ("Supermarket", "سوپرمارکت"),
    ("Swimming Pool", "استخر"),
    ("Tailor", "خیاطی"),
    ("Tire Shop", "لاستیک‌فروشی"),
    ("Toy Store", "اسباب‌بازی‌فروشی"),
    ("Travel Agency", "آژانس مسافرتی"),
    ("Veterinary", "دامپزشکی"),
];

pub fn category_fa(slug: &str) -> &'static str {
    for (en, fa) in CATEGORY_FA {
        if *en == slug {
            return fa;
        }
    }
    "کسب‌وکار"
}

fn slugify(value: &str) -> String {
    value
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-")
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

fn province_slug(prov: &Province) -> String {
    if !prov.slug.is_empty() {
        prov.slug.clone()
    } else {
        slugify(&prov.en)
    }
}

pub fn write_province_pages(config: &SiteConfig, provinces: &[Province]) -> Result<()> {
    println!("\nWriting province pages...");
    for prov in provinces {
        let slug = province_slug(prov);
        let path = format!("{}-province.html", slug);
        let html = render_province_page(config, prov);
        fs::write(&path, html).with_context(|| format!("writing {}", path))?;
    }
    println!("  wrote {} province pages", provinces.len());
    Ok(())
}

fn render_province_page(config: &SiteConfig, prov: &Province) -> String {
    let title_fa = format!("کسب‌وکارهای محلی {} — {}", prov.fa, config.name_fa);
    let desc_fa = format!(
        "فهرست {} کسب‌وکار محلی در استان {}، ایران.",
        prov.records.len(),
        prov.fa
    );
    let slug = province_slug(prov);
    let canonical = format!("{}/{}-province.html", config.url, slug);

    let mut cards = String::new();
    for rec in &prov.records {
        cards.push_str(&render_record_card(rec, config));
    }

    let website_ld = super::jsonld::website_jsonld(&config.name_fa, &config.url);
    let org_ld = super::jsonld::organization_jsonld(
        &config.name_fa,
        &config.url,
        &format!("{}/favicon.svg", config.url),
    );
    let breadcrumb_ld = super::jsonld::breadcrumb_jsonld(&[
        ("خانه", &format!("{}/index.html", config.url)),
        (&prov.fa, &canonical),
    ]);

    format!(
        r#"<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title_fa}</title>
<meta name="description" content="{desc_fa}">
<link rel="canonical" href="{canonical}">
<meta property="og:type" content="website">
<meta property="og:title" content="{title_fa}">
<meta property="og:description" content="{desc_fa}">
<meta property="og:url" content="{canonical}">
<link rel="stylesheet" href="css/style.css">
{website_ld}
{org_ld}
{breadcrumb_ld}
</head>
<body>
<header class="site-header"><div class="container"><a class="brand" href="index.html">{name_fa}</a></div></header>
<main class="container narrow section">
<h1>{title_fa}</h1>
<p class="hero-copy">{desc_fa}</p>
<div class="business-grid">
{cards}
</div>
<p><a href="index.html">بازگشت به صفحه‌ی اصلی</a></p>
</main>
</body>
</html>
"#,
        title_fa = escape_html(&title_fa),
        desc_fa = escape_html(&desc_fa),
        canonical = escape_html(&canonical),
        name_fa = escape_html(&config.name_fa),
        cards = cards,
        website_ld = website_ld,
        org_ld = org_ld,
        breadcrumb_ld = breadcrumb_ld,
    )
}

pub fn write_category_city_pages(config: &SiteConfig, provinces: &[Province]) -> Result<()> {
    println!("\nWriting category × city pages...");

    let mut groups: BTreeMap<(String, String), Vec<&BusinessRecord>> = BTreeMap::new();
    for prov in provinces {
        for rec in &prov.records {
            if rec.category.is_empty() || rec.city_en.is_empty() {
                continue;
            }
            let city_slug = slugify(&rec.city_en);
            let key = (city_slug, rec.category.clone());
            groups.entry(key).or_default().push(rec);
        }
    }

    let mut written = 0usize;
    for ((city_slug, category), records) in &groups {
        let cat_slug = slugify(category);
        let path = format!("{}-{}.html", city_slug, cat_slug);
        let html = render_category_city_page(config, &path, city_slug, category, records);
        fs::write(&path, html).with_context(|| format!("writing {}", path))?;
        written += 1;
    }
    println!("  wrote {} category×city pages", written);
    Ok(())
}

fn render_category_city_page(
    config: &SiteConfig,
    filename: &str,
    city_slug: &str,
    category: &str,
    records: &[&BusinessRecord],
) -> String {
    let cat_fa = category_fa(category);
    let city_display = records
        .first()
        .map(|r| if r.city_fa.is_empty() { r.city_en.clone() } else { r.city_fa.clone() })
        .unwrap_or_else(|| city_slug.to_string());

    let title_fa = format!("{} در {} — {}", cat_fa, city_display, config.name_fa);
    let desc_fa = format!(
        "{} {} محلی در {}، ایران.",
        records.len(),
        cat_fa,
        city_display
    );
    let canonical = format!("{}/{}", config.url, filename);

    let mut cards = String::new();
    for rec in records {
        cards.push_str(&render_record_card(rec, config));
    }

    let website_ld = super::jsonld::website_jsonld(&config.name_fa, &config.url);
    let breadcrumb_ld = super::jsonld::breadcrumb_jsonld(&[
        ("خانه", &format!("{}/index.html", config.url)),
        (&city_display, &canonical),
        (cat_fa, &canonical),
    ]);

    format!(
        r#"<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title_fa}</title>
<meta name="description" content="{desc_fa}">
<link rel="canonical" href="{canonical}">
<meta property="og:title" content="{title_fa}">
<meta property="og:description" content="{desc_fa}">
<meta property="og:url" content="{canonical}">
<link rel="stylesheet" href="css/style.css">
{website_ld}
{breadcrumb_ld}
</head>
<body>
<header class="site-header"><div class="container"><a class="brand" href="index.html">{name_fa}</a></div></header>
<main class="container narrow section">
<h1>{title_fa}</h1>
<p class="hero-copy">{desc_fa}</p>
<div class="business-grid">
{cards}
</div>
<p><a href="index.html">بازگشت به صفحه‌ی اصلی</a></p>
</main>
</body>
</html>
"#,
        title_fa = escape_html(&title_fa),
        desc_fa = escape_html(&desc_fa),
        canonical = escape_html(&canonical),
        name_fa = escape_html(&config.name_fa),
        cards = cards,
        website_ld = website_ld,
        breadcrumb_ld = breadcrumb_ld,
    )
}

fn render_record_card(rec: &BusinessRecord, config: &SiteConfig) -> String {
    let name = if rec.name_fa.is_empty() { &rec.name_en } else { &rec.name_fa };
    let cat_fa = category_fa(&rec.category);
    let city = if rec.city_fa.is_empty() { &rec.city_en } else { &rec.city_fa };
    let address = if rec.address_fa.is_empty() { &rec.address_en } else { &rec.address_fa };
    let digits: String = rec.phone.chars().filter(|c| c.is_ascii_digit() || *c == '+').collect();
    let tel_href = format!("tel:{}", digits);
    let phone_row = if rec.phone.is_empty() {
        String::new()
    } else {
        format!(
            r#"<div class="row"><span class="icon">📞</span><span class="text"><a href="{}">{}</a></span></div>"#,
            tel_href,
            escape_html(&rec.phone)
        )
    };
    let jsonld = super::jsonld::local_business_jsonld(rec, &config.url);
    format!(
        r#"{jsonld}<article class="biz-card">
<div class="biz-card-header"><div class="biz-card-title"><h3 class="biz-card-name">{name}</h3></div><span class="biz-card-category">{cat}</span></div>
<div class="biz-card-body">
<div class="row"><span class="icon">📍</span><span class="text">{address}</span></div>
<div class="row"><span class="icon">🏙️</span><span class="text">{city}</span></div>
{phone}
</div>
<div class="biz-card-footer"><div class="biz-rating">⭐ {rating:.1}</div><a class="biz-view-btn" href="business.html?id={id}">مشاهده</a></div>
</article>"#,
        name = escape_html(name),
        cat = escape_html(cat_fa),
        address = escape_html(address),
        city = escape_html(city),
        phone = phone_row,
        rating = rec.rating,
        id = escape_html(&rec.id),
        jsonld = jsonld,
    )
}
