/// Bounding boxes and metadata for Iranian provinces.
/// Each entry: (code, fa, en, bbox)
///
/// Bbox is (south, west, north, east) in degrees.

pub struct CityBbox {
    pub south: f64,
    pub west: f64,
    pub north: f64,
    pub east: f64,
}

pub struct Province {
    pub code: &'static str,
    pub fa: &'static str,
    pub en: &'static str,
    pub bbox: CityBbox,
}

macro_rules! bbox {
    ($s:expr, $w:expr, $n:expr, $e:expr) => {
        CityBbox { south: $s, west: $w, north: $n, east: $e }
    };
}

/// All 31 Iranian provinces with bounding boxes.
pub const PROVINCES: &[Province] = &[
    Province { code: "IR-00", fa: "مرکزی",              en: "Markazi",             bbox: bbox!(33.62, 48.55, 35.32, 51.15) },
    Province { code: "IR-01", fa: "گیلان",              en: "Gilan",               bbox: bbox!(36.60, 48.55, 38.45, 50.55) },
    Province { code: "IR-02", fa: "مازندران",           en: "Mazandaran",          bbox: bbox!(35.70, 50.10, 37.05, 54.10) },
    Province { code: "IR-03", fa: "آذربایجان شرقی",     en: "East Azerbaijan",     bbox: bbox!(36.80, 45.60, 39.20, 48.10) },
    Province { code: "IR-04", fa: "آذربایجان غربی",     en: "West Azerbaijan",     bbox: bbox!(35.85, 44.05, 39.75, 47.00) },
    Province { code: "IR-05", fa: "کرمانشاه",           en: "Kermanshah",          bbox: bbox!(33.65, 45.45, 35.35, 48.05) },
    Province { code: "IR-06", fa: "خوزستان",            en: "Khuzestan",           bbox: bbox!(29.90, 47.65, 32.95, 50.55) },
    Province { code: "IR-07", fa: "فارس",               en: "Fars",                bbox: bbox!(27.10, 51.65, 31.60, 55.60) },
    Province { code: "IR-08", fa: "کرمان",              en: "Kerman",              bbox: bbox!(26.80, 54.75, 31.90, 59.75) },
    Province { code: "IR-09", fa: "خراسان رضوی",        en: "Razavi Khorasan",     bbox: bbox!(33.50, 56.35, 37.80, 61.20) },
    Province { code: "IR-10", fa: "اصفهان",             en: "Isfahan",             bbox: bbox!(30.80, 49.65, 34.90, 55.05) },
    Province { code: "IR-11", fa: "سیستان و بلوچستان",  en: "Sistan and Baluchestan", bbox: bbox!(25.05, 58.85, 31.40, 63.35) },
    Province { code: "IR-12", fa: "کردستان",            en: "Kurdistan",           bbox: bbox!(34.40, 45.50, 36.65, 48.30) },
    Province { code: "IR-13", fa: "همدان",              en: "Hamedan",             bbox: bbox!(34.05, 47.45, 35.70, 49.55) },
    Province { code: "IR-14", fa: "چهارمحال و بختیاری", en: "Chaharmahal and Bakhtiari", bbox: bbox!(31.05, 49.55, 32.95, 51.55) },
    Province { code: "IR-15", fa: "لرستان",             en: "Lorestan",            bbox: bbox!(32.60, 46.85, 34.55, 50.05) },
    Province { code: "IR-16", fa: "ایلام",              en: "Ilam",                bbox: bbox!(31.80, 45.40, 34.05, 48.00) },
    Province { code: "IR-17", fa: "کهگیلویه و بویراحمد", en: "Kohgiluyeh and Boyer-Ahmad", bbox: bbox!(29.95, 49.55, 31.60, 52.50) },
    Province { code: "IR-18", fa: "بوشهر",              en: "Bushehr",             bbox: bbox!(27.10, 50.05, 30.45, 53.00) },
    Province { code: "IR-19", fa: "زنجان",              en: "Zanjan",              bbox: bbox!(35.50, 47.10, 37.35, 49.45) },
    Province { code: "IR-20", fa: "سمنان",              en: "Semnan",              bbox: bbox!(33.55, 51.85, 37.25, 57.20) },
    Province { code: "IR-21", fa: "یزد",                en: "Yazd",                bbox: bbox!(29.75, 52.55, 34.60, 56.45) },
    Province { code: "IR-22", fa: "هرمزگان",            en: "Hormozgan",           bbox: bbox!(25.25, 53.35, 28.75, 59.05) },
    Province { code: "IR-23", fa: "تهران",              en: "Tehran",              bbox: bbox!(34.95, 50.05, 36.20, 53.10) },
    Province { code: "IR-24", fa: "اردبیل",             en: "Ardabil",             bbox: bbox!(37.25, 47.10, 39.75, 48.95) },
    Province { code: "IR-25", fa: "قم",                 en: "Qom",                 bbox: bbox!(34.25, 50.00, 35.15, 51.35) },
    Province { code: "IR-26", fa: "قزوین",              en: "Qazvin",              bbox: bbox!(35.25, 48.85, 36.90, 50.85) },
    Province { code: "IR-27", fa: "گلستان",             en: "Golestan",            bbox: bbox!(36.25, 53.60, 38.30, 56.30) },
    Province { code: "IR-28", fa: "خراسان شمالی",       en: "North Khorasan",      bbox: bbox!(36.60, 55.45, 38.55, 58.55) },
    Province { code: "IR-29", fa: "خراسان جنوبی",       en: "South Khorasan",      bbox: bbox!(30.85, 57.75, 34.65, 61.25) },
    Province { code: "IR-30", fa: "البرز",              en: "Alborz",              bbox: bbox!(35.55, 50.05, 36.25, 51.35) },
];

pub fn province_by_code(code: &str) -> Option<&'static Province> {
    PROVINCES.iter().find(|p| p.code.eq_ignore_ascii_case(code))
}

/// Map an OSM element to a Persian-friendly category name.
/// Currently mostly passthrough; reserved for future use.
pub fn category_for_osm(osm_key: &str, osm_value: &str) -> &'static str {
    match (osm_key, osm_value) {
        ("shop", "hairdresser") => "Barbershop",
        ("shop", "car_repair") => "Auto Repair",
        ("amenity", "cafe") => "Café",
        ("amenity", "restaurant") => "Restaurant",
        ("amenity", "pharmacy") => "Pharmacy",
        ("shop", "bakery") => "Bakery",
        ("shop", "supermarket") => "Supermarket",
        ("amenity", "fuel") => "Gas Station",
        _ => "Local business",
    }
}
