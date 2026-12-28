use anyhow::{Context, Result};
use std::fs;

use super::generate_seo::{Province, SiteConfig};

fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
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

fn province_slug(prov: &Province) -> String {
    if !prov.slug.is_empty() {
        prov.slug.clone()
    } else {
        slugify(&prov.en)
    }
}

pub fn write_sitemaps(
    config: &SiteConfig,
    provinces: &[Province],
    urls_per_file: usize,
) -> Result<()> {
    println!("\nWriting sitemaps...");

    // 1. Main sitemap.xml — index of all sitemaps
    write_sitemap_index(config, urls_per_file)?;

    // 2. Business URLs sitemap parts
    write_business_sitemaps(config, provinces, urls_per_file)?;

    // 3. Pages sitemap (province + category×city)
    write_pages_sitemap(config, provinces)?;

    Ok(())
}

fn write_sitemap_index(config: &SiteConfig, urls_per_file: usize) -> Result<()> {
    let mut parts: Vec<String> = Vec::new();
    parts.push("sitemap-pages.xml".to_string());
    parts.push("sitemap-businesses-1.xml".to_string());

    let mut body = String::new();
    body.push_str(r#"<?xml version="1.0" encoding="UTF-8"?>"#);
    body.push('\n');
    body.push_str(r#"<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">"#);
    body.push('\n');
    for part in &parts {
        body.push_str(&format!(
            "  <sitemap><loc>{}/{}</loc></sitemap>\n",
            config.url, part
        ));
    }
    body.push_str("</sitemapindex>\n");

    fs::write("sitemap.xml", &body).context("writing sitemap.xml")?;
    println!("  wrote sitemap.xml ({} sitemaps)", parts.len());

    let _ = urls_per_file;
    Ok(())
}

fn write_business_sitemaps(
    config: &SiteConfig,
    provinces: &[Province],
    urls_per_file: usize,
) -> Result<()> {
    let mut urls: Vec<String> = Vec::new();
    for prov in provinces {
        for rec in &prov.records {
            urls.push(format!(
                "{}/business.html?id={}",
                config.url,
                rec.id
            ));
        }
    }

    let chunk_size = urls_per_file.max(1);
    let chunks: Vec<&[String]> = urls.chunks(chunk_size).collect();
    let parts = chunks.len();

    for (i, chunk) in chunks.iter().enumerate() {
        let path = format!("sitemap-businesses-{}.xml", i + 1);
        let mut body = String::new();
        body.push_str(r#"<?xml version="1.0" encoding="UTF-8"?>"#);
        body.push('\n');
        body.push_str(r#"<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">"#);
        body.push('\n');
        for url in *chunk {
            body.push_str(&format!("  <url><loc>{}</loc></url>\n", xml_escape(url)));
        }
        body.push_str("</urlset>\n");
        fs::write(&path, &body).with_context(|| format!("writing {}", path))?;
    }

    println!("  wrote {} business sitemap parts", parts);
    Ok(())
}

fn write_pages_sitemap(config: &SiteConfig, provinces: &[Province]) -> Result<()> {
    let mut urls: Vec<String> = Vec::new();

    // Home
    urls.push(format!("{}/index.html", config.url));

    // Province pages
    for prov in provinces {
        let slug = province_slug(prov);
        urls.push(format!("{}/{}-province.html", config.url, slug));
    }

    // Category × city pages
    let mut seen: std::collections::BTreeSet<String> = std::collections::BTreeSet::new();
    for prov in provinces {
        for rec in &prov.records {
            if rec.category.is_empty() || rec.city_en.is_empty() {
                continue;
            }
            let city_slug = slugify(&rec.city_en);
            let cat_slug = slugify(&rec.category);
            let page = format!("{}-{}.html", city_slug, cat_slug);
            if seen.insert(page.clone()) {
                urls.push(format!("{}/{}", config.url, page));
            }
        }
    }

    let mut body = String::new();
    body.push_str(r#"<?xml version="1.0" encoding="UTF-8"?>"#);
    body.push('\n');
    body.push_str(r#"<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">"#);
    body.push('\n');
    for url in &urls {
        body.push_str(&format!("  <url><loc>{}</loc></url>\n", xml_escape(url)));
    }
    body.push_str("</urlset>\n");

    fs::write("sitemap-pages.xml", &body).context("writing sitemap-pages.xml")?;
    println!("  wrote sitemap-pages.xml ({} URLs)", urls.len());

    Ok(())
}
