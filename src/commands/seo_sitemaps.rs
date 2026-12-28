use anyhow::{Context, Result};
use std::collections::BTreeSet;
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

    write_business_sitemaps(config, provinces, urls_per_file)?;
    let business_parts = {
        let mut total = 0usize;
        for prov in provinces {
            total += prov.records.len();
        }
        let chunk = urls_per_file.max(1);
        (total + chunk - 1) / chunk
    };

    write_pages_sitemap(config, provinces)?;
    write_sitemap_index(config, business_parts)?;

    Ok(())
}

fn write_sitemap_index(config: &SiteConfig, business_parts: usize) -> Result<()> {
    let mut parts: Vec<String> = Vec::new();
    parts.push("sitemap-pages.xml".to_string());
    for i in 1..=business_parts.max(1) {
        parts.push(format!("sitemap-businesses-{}.xml", i));
    }

    let mut body = String::new();
    body.push_str("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
    body.push_str("<sitemapindex xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
    for part in &parts {
        body.push_str(&format!(
            "  <sitemap><loc>{}/{}</loc></sitemap>\n",
            xml_escape(&config.url),
            xml_escape(part)
        ));
    }
    body.push_str("</sitemapindex>\n");

    fs::write("sitemap.xml", &body).context("writing sitemap.xml")?;
    println!("  wrote sitemap.xml ({} sitemaps)", parts.len());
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
            urls.push(format!("{}/business.html?id={}", config.url, rec.id));
        }
    }

    let chunk_size = urls_per_file.max(1);
    let chunks: Vec<&[String]> = urls.chunks(chunk_size).collect();
    let parts = chunks.len().max(1);

    for (i, chunk) in chunks.iter().enumerate() {
        let path = format!("sitemap-businesses-{}.xml", i + 1);
        let mut body = String::new();
        body.push_str("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
        body.push_str("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
        for url in *chunk {
            body.push_str(&format!("  <url><loc>{}</loc></url>\n", xml_escape(url)));
        }
        body.push_str("</urlset>\n");
        fs::write(&path, &body).with_context(|| format!("writing {}", path))?;
    }

    println!("  wrote {} business sitemap part(s)", parts);
    Ok(())
}

fn write_pages_sitemap(config: &SiteConfig, provinces: &[Province]) -> Result<()> {
    let mut urls: Vec<String> = Vec::new();
    urls.push(format!("{}/index.html", config.url));

    for prov in provinces {
        let slug = province_slug(prov);
        urls.push(format!("{}/{}-province.html", config.url, slug));
    }

    let mut seen: BTreeSet<String> = BTreeSet::new();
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
    body.push_str("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
    body.push_str("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
    for url in &urls {
        body.push_str(&format!("  <url><loc>{}</loc></url>\n", xml_escape(url)));
    }
    body.push_str("</urlset>\n");

    fs::write("sitemap-pages.xml", &body).context("writing sitemap-pages.xml")?;
    println!("  wrote sitemap-pages.xml ({} URLs)", urls.len());

    Ok(())
}
