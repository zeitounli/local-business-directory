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

fn rfc2822_now() -> String {
    "Mon, 01 Jan 2026 00:00:00 +0330".to_string()
}

pub fn write_rss(config: &SiteConfig, provinces: &[Province]) -> Result<()> {
    println!("\nWriting RSS feed...");

    let mut items = String::new();
    let mut count = 0usize;

    'outer: for prov in provinces {
        for rec in &prov.records {
            if count >= 100 {
                break 'outer;
            }
            let name = if !rec.name_fa.is_empty() { &rec.name_fa } else { &rec.name_en };
            let desc = if !rec.description_fa.is_empty() {
                &rec.description_fa
            } else if !rec.description_en.is_empty() {
                &rec.description_en
            } else {
                name
            };
            let link = format!("{}/business.html?id={}", config.url, rec.id);
            items.push_str(&format!(
                r#"    <item>
      <title>{title}</title>
      <link>{link}</link>
      <description>{desc}</description>
      <guid isPermaLink="true">{link}</guid>
      <pubDate>{date}</pubDate>
    </item>
"#,
                title = xml_escape(name),
                link = xml_escape(&link),
                desc = xml_escape(desc),
                date = rfc2822_now(),
            ));
            count += 1;
        }
    }

    let body = format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>{name}</title>
    <link>{url}</link>
    <description>{desc}</description>
    <language>fa</language>
    <atom:link href="{url}/rss.xml" rel="self" type="application/rss+xml"/>
{items}  </channel>
</rss>
"#,
        name = xml_escape(&config.name_fa),
        url = xml_escape(&config.url),
        desc = xml_escape("فهرست کسب‌وکارهای محلی ایران"),
        items = items,
    );

    fs::write("rss.xml", &body).context("writing rss.xml")?;
    println!("  wrote rss.xml ({} items)", count);
    Ok(())
}
