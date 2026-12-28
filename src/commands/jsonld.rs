use serde_json::{json, Value};

use super::generate_seo::BusinessRecord;

pub fn local_business_jsonld(rec: &BusinessRecord, site_url: &str) -> String {
    let mut obj = serde_json::Map::new();
    obj.insert("@context".to_string(), json!("https://schema.org"));
    obj.insert("@type".to_string(), json!("LocalBusiness"));

    let name = if !rec.name_fa.is_empty() { &rec.name_fa } else { &rec.name_en };
    obj.insert("name".to_string(), json!(name));

    if !rec.description_fa.is_empty() {
        obj.insert("description".to_string(), json!(rec.description_fa));
    }

    if !rec.phone.is_empty() {
        obj.insert("telephone".to_string(), json!(rec.phone));
    }

    let street = if !rec.address_fa.is_empty() { &rec.address_fa } else { &rec.address_en };
    let city = if !rec.city_fa.is_empty() { &rec.city_fa } else { &rec.city_en };
    let region = if !rec.province_fa.is_empty() { &rec.province_fa } else { &rec.province_en };

    let address_obj = json!({
        "@type": "PostalAddress",
        "streetAddress": street,
        "addressLocality": city,
        "addressRegion": region,
        "addressCountry": "IR"
    });
    obj.insert("address".to_string(), address_obj);

    let url = format!("{}/business.html?id={}", site_url, rec.id);
    obj.insert("url".to_string(), json!(url));

    if rec.rating > 0.0 {
        obj.insert(
            "aggregateRating".to_string(),
            json!({
                "@type": "AggregateRating",
                "ratingValue": format!("{:.1}", rec.rating),
                "bestRating": "5",
                "worstRating": "1",
                "ratingCount": "1"
            }),
        );
    }

    if !rec.category.is_empty() {
        obj.insert("additionalType".to_string(), json!(rec.category));
    }

    let value = Value::Object(obj);
    format!(
        "<script type=\"application/ld+json\">{}</script>",
        serde_json::to_string(&value).unwrap_or_else(|_| "{}".to_string())
    )
}

pub fn organization_jsonld(site_name: &str, site_url: &str, logo_url: &str) -> String {
    let value = json!({
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": site_name,
        "url": site_url,
        "logo": logo_url
    });
    format!(
        "<script type=\"application/ld+json\">{}</script>",
        serde_json::to_string(&value).unwrap_or_else(|_| "{}".to_string())
    )
}

pub fn website_jsonld(site_name: &str, site_url: &str) -> String {
    let value = json!({
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": site_name,
        "url": site_url,
        "potentialAction": {
            "@type": "SearchAction",
            "target": format!("{}/?q={{search_term_string}}", site_url),
            "query-input": "required name=search_term_string"
        }
    });
    format!(
        "<script type=\"application/ld+json\">{}</script>",
        serde_json::to_string(&value).unwrap_or_else(|_| "{}".to_string())
    )
}

pub fn breadcrumb_jsonld(items: &[(&str, &str)]) -> String {
    let list: Vec<Value> = items
        .iter()
        .enumerate()
        .map(|(i, (name, url))| {
            json!({
                "@type": "ListItem",
                "position": i + 1,
                "name": name,
                "item": url
            })
        })
        .collect();

    let value = json!({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": list
    });
    format!(
        "<script type=\"application/ld+json\">{}</script>",
        serde_json::to_string(&value).unwrap_or_else(|_| "{}".to_string())
    )
}

pub fn item_list_jsonld(name: &str, items: &[(&str, &str)]) -> String {
    let list: Vec<Value> = items
        .iter()
        .enumerate()
        .map(|(i, (title, url))| {
            json!({
                "@type": "ListItem",
                "position": i + 1,
                "name": title,
                "url": url
            })
        })
        .collect();

    let value = json!({
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": name,
        "itemListElement": list
    });
    format!(
        "<script type=\"application/ld+json\">{}</script>",
        serde_json::to_string(&value).unwrap_or_else(|_| "{}".to_string())
    )
}
