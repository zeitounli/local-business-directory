#!/usr/bin/env python3
"""Validate repository JSON, province data files, static HTML references, structured data, and sitemaps."""
import json
import pathlib
import re
import sys
import urllib.parse
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONFIG = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
SAMPLES = json.loads((ROOT / "data/businesses.json").read_text(encoding="utf-8"))
PROVINCES_DIR = ROOT / "data/provinces"

SM_NS = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
XHTML_NS = {"xhtml": "http://www.w3.org/1999/xhtml"}

PROVINCES = []
PROVINCE_RECORDS = {}
urls_by_location = {}

MAX_SITEMAP_URLS = 50000
SITEMAP_BUSINESS_CHUNK = 40000

ALLOWED_CATEGORIES = {
    "Auto Parts", "Auto Repair", "Bakery", "Banking", "Barbershop", "Bookstore", "Butcher",
    "Café", "Car Dealership", "Cinema", "Clothing", "Cosmetics", "Dentist", "Doctor",
    "Dry Cleaner", "Electronics", "Flower Shop", "Fruits & Vegetables", "Furniture",
    "Gas Station", "Grocery Store", "Gym", "Hospital", "Hotel", "Jewelry", "Laundry",
    "Mobile Shop", "Optical Store", "Pharmacy", "Photography", "Printing", "Real Estate",
    "Restaurant", "School", "Shoe Store", "Sports Equipment", "Stationery", "Supermarket",
    "Swimming Pool", "Tailor", "Tire Shop", "Toy Store", "Travel Agency", "Veterinary",
}

# Accept existing IDs, manually submitted IDs, OSM-derived IDs,
# and imported OSM IDs with optional source namespaces.
PROVINCE_ID_PATTERN = re.compile(
    r"^(?:"
    r"ir-\d\d-(?:manual-[a-z0-9]+(?:-[a-z0-9]+)*|[a-z0-9-]*-(?:node|way|relation)-\d+)"
    r"|"
    r"import--(?:node|way|relation)-\d+"
    r"|"
    r"import-(?:[a-z0-9]+-)+(?:node|way|relation)-\d+"
    r")$"
)

errors = []


def fail(message):
    errors.append(message)


def load_json(path, label):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        fail(f"{label}: invalid JSON: {error}")
        return None


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hrefs = []
        self.meta = {}
        self.json_ld = []
        self.script_parts = None
        self.canonical = None

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)

        if "href" in attributes:
            self.hrefs.append(attributes["href"])

        if tag == "link" and attributes.get("rel") == "canonical":
            self.canonical = attributes.get("href")

        if tag == "meta":
            key = attributes.get("property") or attributes.get("name")
            if key:
                self.meta[key] = attributes.get("content", "")

        if tag == "script" and attributes.get("type") == "application/ld+json":
            self.script_parts = []

    def handle_endtag(self, tag):
        if tag == "script" and self.script_parts is not None:
            self.json_ld.append("".join(self.script_parts))
            self.script_parts = None

    def handle_data(self, data):
        if self.script_parts is not None:
            self.script_parts.append(data)


def validate_json_files():
    for relative_path in ("config.json", "data/businesses.json", "manifest.json"):
        load_json(ROOT / relative_path, relative_path)

    if not isinstance(SAMPLES, list):
        fail("data/businesses.json must contain a list of sample businesses.")


def validate_business_record(business, label):
    if not isinstance(business, dict):
        fail(f"{label}: business must be an object.")
        return False

    valid = True
    business_id = business.get("id")

    if not isinstance(business_id, str) or not business_id.strip():
        fail(f"{label}: missing business id.")
        valid = False

    rating = business.get("rating")
    if not isinstance(rating, (int, float)) or isinstance(rating, bool):
        fail(f"{label}: rating must be a number.")
        valid = False

    city = business.get("city")
    if not isinstance(city, dict) or not city.get("en") or not city.get("fa"):
        fail(f"{label}: city must include en and fa names.")
        valid = False

    for language in ("en", "fa"):
        block = business.get(language)

        if not isinstance(block, dict):
            fail(f"{label}: missing {language} block.")
            valid = False
            continue

        for field in ("name", "category", "address", "description"):
            if not isinstance(block.get(field), str) or not block[field].strip():
                fail(f"{label}: {language}.{field} must be a non-empty string.")
                valid = False

        if not isinstance(block.get("tags", []), list):
            fail(f"{label}: {language}.tags must be a list.")
            valid = False

    category = (
        business.get("en", {}).get("category")
        if isinstance(business.get("en"), dict)
        else None
    )

    if category not in ALLOWED_CATEGORIES:
        fail(f"{label}: unknown category {category!r}.")
        valid = False

    fa_block = business.get("fa")
    if not isinstance(fa_block, dict) or fa_block.get("category") != category:
        fail(f"{label}: fa.category must match en.category.")
        valid = False

    # Optional coordinates for the map view:
    # either both are numbers in range or neither is present.
    lat, lng = business.get("lat"), business.get("lng")

    if lat is not None or lng is not None:
        if not all(
            isinstance(value, (int, float)) and not isinstance(value, bool)
            for value in (lat, lng)
        ):
            fail(f"{label}: lat and lng must both be numbers.")
            valid = False
        elif not (-90 <= lat <= 90 and -180 <= lng <= 180):
            fail(f"{label}: lat/lng out of range.")
            valid = False

    return valid


def validate_provinces():
    """Load the per-province data files, cross-check the manifest, and validate every record."""
    global PROVINCE_RECORDS, PROVINCES

    PROVINCE_RECORDS = {}
    PROVINCES = []

    index_path = PROVINCES_DIR / "index.json"

    if not index_path.is_file():
        fail("data/provinces/index.json is missing.")
        return []

    index = load_json(index_path, "data/provinces/index.json")

    if not isinstance(index, dict):
        return []

    provinces = index.get("provinces")

    if not isinstance(provinces, list) or not provinces:
        fail("data/provinces/index.json must list at least one province.")
        return []

    regions = load_json(PROVINCES_DIR / "regions.json", "data/provinces/regions.json")

    if isinstance(regions, list) and len(regions) != 31:
        fail(
            f"data/provinces/regions.json must describe 31 provinces, found {len(regions)}."
        )

    PROVINCES = provinces
    seen_codes = set()
    total = 0

    for province in provinces:
        code = province.get("code")
        label = f"data/provinces/{code}.json"

        if not re.fullmatch(r"IR-\d\d", str(code or "")):
            fail(f"data/provinces/index.json: invalid province code {code!r}.")
            continue

        if code in seen_codes:
            fail(f"data/provinces/index.json: duplicate province code {code}.")

        seen_codes.add(code)

        for field in ("slug", "fa", "en", "file", "count"):
            if not province.get(field):
                fail(f"data/provinces/index.json: {code} is missing {field}.")

        if province.get("file") != f"{code}.json":
            fail(f"data/provinces/index.json: {code} file must be {code}.json.")

        files = province.get("files") or [f"{code}.json"]

        if not isinstance(files, list) or not files or files[0] != province.get("file"):
            fail(
                f"data/provinces/index.json: {code} files list must start with {code}.json."
            )
            files = [f"{code}.json"]

        expected_files = [f"{code}.json"] + [
            f"{code}.part{index}.json"
            for index in range(2, len(files) + 1)
        ]

        if files != expected_files:
            fail(
                f"data/provinces/index.json: {code} files must be consecutive parts {expected_files}."
            )

        records = []

        for file in files:
            part = load_json(PROVINCES_DIR / file, f"data/provinces/{file}")

            if not isinstance(part, list):
                fail(f"data/provinces/{file}: must contain a list of businesses.")
                continue

            records.extend(part)

        PROVINCE_RECORDS[code] = records

        if province.get("count") != len(records):
            fail(
                f"data/provinces/index.json: {code} count {province.get('count')} != {len(records)} records."
            )

        total += len(records)
        seen_ids = set()
        cities = set()

        for position, record in enumerate(records):
            if validate_business_record(record, f"{label}[{position}]"):
                business_id = record["id"]

                if not PROVINCE_ID_PATTERN.fullmatch(business_id):
                    fail(f"{label}: unexpected province business id {business_id!r}.")

                if business_id in seen_ids:
                    fail(f"{label}: duplicate business id {business_id}.")

                seen_ids.add(business_id)
                cities.add(record["city"]["en"])

        manifest_cities = set(province.get("cities") or [])

        if manifest_cities != cities:
            fail(f"data/provinces/index.json: {code} cities list is out of date.")

    if index.get("total") != total:
        fail(f"data/provinces/index.json: total {index.get('total')} != {total} records.")

    return provinces


def validate_search_index():
    path = ROOT / "data/search-index.json"
    index = load_json(path, "data/search-index.json")

    if not isinstance(index, dict):
        return

    provinces = index.get("provinces")

    if not isinstance(provinces, list):
        fail("data/search-index.json must contain a provinces list.")
        return

    part_names = index.get("parts")

    if not isinstance(part_names, list) or not part_names:
        fail("data/search-index.json must list its search index parts.")
        return

    for number, name in enumerate(part_names, start=1):
        if name != f"data/search-index-{number}.json":
            fail(
                f"data/search-index.json: part {number} must be data/search-index-{number}.json."
            )

    items = []

    for name in part_names:
        part = load_json(ROOT / name, name)

        if not isinstance(part, list):
            fail(f"{name}: must contain a list of search items.")
            continue

        items.extend(part)

    if index.get("total") != len(items):
        fail(f"data/search-index.json: total {index.get('total')} != {len(items)} items.")

    by_code = {province.get("code"): province for province in PROVINCES}

    for code in provinces:
        if code not in by_code:
            fail(f"data/search-index.json: unknown province {code}.")

    items_per_province = {code: 0 for code in provinces}

    for position, item in enumerate(items):
        if not isinstance(item, list) or len(item) != 4:
            fail(
                f"data/search-index.json: item {position} must be [province, record, text, category]."
            )
            continue

        province_index, record_index, text, category = item

        if not isinstance(province_index, int) or not 0 <= province_index < len(provinces):
            fail(f"data/search-index.json: item {position} has an invalid province index.")
            continue

        if not isinstance(record_index, int) or record_index < 0:
            fail(f"data/search-index.json: item {position} has an invalid record index.")
            continue

        if not isinstance(text, str) or not text or text != text.lower():
            fail(
                f"data/search-index.json: item {position} text must be non-empty lower-case."
            )

        if category not in ALLOWED_CATEGORIES:
            fail(
                f"data/search-index.json: item {position} has unknown category {category!r}."
            )

        code = provinces[province_index]
        records = PROVINCE_RECORDS.get(code) or []

        if record_index >= len(records):
            fail(
                f"data/search-index.json: item {position} points past the end of {code}.json."
            )
            continue

        if records[record_index].get("en", {}).get("category") != category:
            fail(
                f"data/search-index.json: item {position} category does not match the record."
            )

        items_per_province[code] += 1

    for province in PROVINCES:
        code = province.get("code")

        if items_per_province.get(code, 0) != len(PROVINCE_RECORDS.get(code, [])):
            fail(
                f"data/search-index.json: {code} has {items_per_province.get(code, 0)} items, expected {len(PROVINCE_RECORDS.get(code, []))}."
            )


def business_id_set():
    ids = set()

    for business in SAMPLES:
        if isinstance(business, dict) and business.get("id"):
            ids.add(business["id"])

    for records in PROVINCE_RECORDS.values():
        for record in records:
            if isinstance(record, dict) and record.get("id"):
                ids.add(record["id"])

    return ids


def validate_html_files():
    business_ids = business_id_set()
    sample_ids = {business.get("id") for business in SAMPLES}

    for business in SAMPLES:
        validate_business_record(business, "data/businesses.json")

    duplicates = len(
        sample_ids & {
            record.get("id")
            for records in PROVINCE_RECORDS.values()
            for record in records
        }
    )

    if duplicates:
        fail(f"data/businesses.json duplicates {duplicates} province business ids.")

    html_files = sorted(ROOT.glob("*.html"))

    if not html_files:
        fail("No root HTML pages were found.")
        return

    for page in html_files:
        source = page.read_text(encoding="utf-8")

        if not re.search(r"<!doctype\s+html", source, re.IGNORECASE):
            fail(f"{page.name}: missing HTML doctype.")

        if not re.search(r"</html>\s*$", source, re.IGNORECASE):
            fail(f"{page.name}: missing closing html tag.")

        parser = PageParser()
        parser.feed(source)
        parser.close()

        for metadata in (
            "og:type", "og:site_name", "og:title", "og:description", "og:url",
            "twitter:card", "twitter:title", "twitter:description",
        ):
            if not parser.meta.get(metadata):
                fail(f"{page.name}: missing {metadata} metadata.")

        expected_url = CONFIG["siteUrl"].rstrip("/") + (
            "/" if page.name == "index.html" else f"/{page.name}"
        )

        if parser.canonical != expected_url:
            fail(f"{page.name}: canonical URL must be {expected_url}.")

        if parser.meta.get("og:url") != expected_url:
            fail(f"{page.name}: og:url must match the configured canonical URL.")

        if parser.meta.get("og:site_name") != CONFIG["siteName"]["en"]:
            fail(f"{page.name}: og:site_name must match config.json.")

        for block in parser.json_ld:
            try:
                json.loads(block)
            except json.JSONDecodeError as error:
                fail(f"{page.name}: invalid JSON-LD: {error}")

        generated = "<!-- Generated by scripts/generate-seo-pages.js" in source

        if generated:
            alternates = re.findall(r'hreflang="([^"]+)"', source)

            if set(alternates) != {"en", "fa", "x-default"}:
                fail(f"{page.name}: expected en, fa, and x-default hreflang links.")

        for href in parser.hrefs:
            parsed = urllib.parse.urlparse(href)

            if parsed.scheme or parsed.netloc or href.startswith("#"):
                continue

            target_name = urllib.parse.unquote(parsed.path) or "index.html"
            target = (ROOT / target_name).resolve()

            if not target.is_relative_to(ROOT):
                fail(f"{page.name}: local link escapes the repository: {href}.")
                continue

            if target_name == "business.html" and parsed.query:
                business_id = urllib.parse.parse_qs(parsed.query).get("id", [None])[0]

                if business_id not in business_ids:
                    fail(f"{page.name}: business link has unknown id in {href}.")

            elif not target.is_file():
                fail(f"{page.name}: broken local link {href}.")


def sitemap_locations(root, label, ns):
    urls = root.findall("sm:url", SM_NS)
    locations = [
        url.findtext("sm:loc", namespaces=SM_NS)
        for url in urls
    ]

    if any(not location for location in locations):
        fail(f"{label} contains an empty loc.")

    if len(locations) != len(set(locations)):
        fail(f"{label} contains duplicate URL entries.")

    if len(urls) > MAX_SITEMAP_URLS:
        fail(f"{label} has {len(urls)} URLs, above the {MAX_SITEMAP_URLS} sitemap limit.")

    return urls, locations


def validate_pages_sitemap(locations):
    for location in locations:
        if not location:
            continue

        parsed = urllib.parse.urlparse(location)

        if parsed.netloc == urllib.parse.urlparse(CONFIG["siteUrl"]).netloc:
            base_path = urllib.parse.urlparse(CONFIG["siteUrl"]).path.rstrip("/") + "/"
            relative_path = (
                urllib.parse.unquote(parsed.path)
                .removeprefix(base_path)
                .lstrip("/")
            )

            if (
                relative_path
                and relative_path != "index.html"
                and not (ROOT / relative_path).is_file()
            ):
                fail(f"sitemap-pages.xml references missing page {location}.")

        path_name = parsed.path.rsplit("/", 1)[-1]

        if path_name.endswith(".html") and "-" in path_name:
            alternates = {
                item.get("hreflang")
                for item in urls_by_location[location].findall("xhtml:link", XHTML_NS)
            } if location in urls_by_location else set()

            if alternates != {"en", "fa", "x-default"}:
                fail(f"sitemap-pages.xml lacks language alternates for {location}.")


def validate_sitemap():
    global urls_by_location

    urls_by_location = {}
    path = ROOT / "sitemap.xml"

    try:
        index_root = ET.parse(path).getroot()
    except (OSError, ET.ParseError) as error:
        fail(f"sitemap.xml: invalid XML: {error}")
        return

    if index_root.tag != "{http://www.sitemaps.org/schemas/sitemap/0.9}sitemapindex":
        fail(
            "sitemap.xml must be a sitemapindex pointing at sitemap-pages.xml and sitemap-businesses-*.xml."
        )
        return

    children = []

    for child in index_root.findall("sm:sitemap", SM_NS):
        location = child.findtext("sm:loc", namespaces=SM_NS)

        if not location:
            fail("sitemap.xml contains an empty child loc.")
            continue

        children.append(location)

    if len(children) != len(set(children)):
        fail("sitemap.xml lists the same child sitemap twice.")

    expected_children = ["sitemap-pages.xml"] + [
        f"sitemap-businesses-{number}.xml"
        for number in range(
            1,
            len(business_id_set()) // SITEMAP_BUSINESS_CHUNK + 2
        )
    ]

    names = []

    for location in children:
        parsed = urllib.parse.urlparse(location)
        base_path = urllib.parse.urlparse(CONFIG["siteUrl"]).path.rstrip("/") + "/"

        if location.startswith(CONFIG["siteUrl"].rstrip("/") + "/"):
            names.append(
                urllib.parse.unquote(parsed.path).removeprefix(base_path)
            )
        else:
            fail(
                f"sitemap.xml child {location} is not under the configured site URL."
            )

    if "sitemap-pages.xml" not in names:
        fail("sitemap.xml must include sitemap-pages.xml.")

    on_disk = sorted(item.name for item in ROOT.glob("sitemap-*.xml"))
    extras = sorted(set(on_disk) - set(names))

    if extras:
        fail(f"Obsolete sitemap files are present on disk: {', '.join(extras)}.")

    missing = sorted(set(names) - set(on_disk))

    if missing:
        fail(f"sitemap.xml references missing files: {', '.join(missing)}.")

    business_ids = business_id_set()
    covered_ids = []
    total_urls = 0

    for name in names:
        file = ROOT / name

        if not file.is_file():
            continue

        try:
            root = ET.parse(file).getroot()
        except (OSError, ET.ParseError) as error:
            fail(f"{name}: invalid XML: {error}")
            continue

        if root.tag != "{http://www.sitemaps.org/schemas/sitemap/0.9}urlset":
            fail(f"{name}: root element must be a urlset.")
            continue

        urls, locations = sitemap_locations(root, name, SM_NS)
        total_urls += len(urls)

        if name == "sitemap-pages.xml":
            for url, location in zip(urls, locations):
                if location:
                    urls_by_location[location] = url

            validate_pages_sitemap(locations)

        elif name.startswith("sitemap-businesses-"):
            if len(urls) > SITEMAP_BUSINESS_CHUNK:
                fail(
                    f"{name} has {len(urls)} URLs, above the {SITEMAP_BUSINESS_CHUNK} chunk size."
                )

            for location in locations:
                if not location:
                    continue

                parsed = urllib.parse.urlparse(location)
                business_id = urllib.parse.parse_qs(parsed.query).get("id", [None])[0]

                if (
                    parsed.path.rsplit("/", 1)[-1] != "business.html"
                    or business_id not in business_ids
                ):
                    fail(f"{name}: invalid business URL {location}.")
                else:
                    covered_ids.append(business_id)

        else:
            fail(f"sitemap.xml references an unexpected child sitemap {name}.")

    if len(covered_ids) != len(set(covered_ids)):
        fail("Business URLs are duplicated across sitemap-businesses-*.xml files.")

    if set(covered_ids) != business_ids:
        fail(
            f"sitemap-businesses-*.xml covers {len(set(covered_ids))} business ids, expected {len(business_ids)}."
        )

    print(
        f"  sitemaps: {len(names)} files, {total_urls} URLs, "
        f"{len(set(covered_ids))} business listings"
    )

    robots = (ROOT / "robots.txt").read_text(encoding="utf-8")
    expected_sitemap = urllib.parse.urljoin(
        CONFIG["siteUrl"].rstrip("/") + "/",
        "sitemap.xml"
    )

    if expected_sitemap not in robots:
        fail(f"robots.txt must reference {expected_sitemap}.")


def main():
    validate_json_files()
    validate_provinces()
    validate_search_index()
    validate_html_files()
    validate_sitemap()

    if errors:
        for error in errors[:200]:
            print(f"ERROR: {error}", file=sys.stderr)

        if len(errors) > 200:
            print(f"... and {len(errors) - 200} more errors", file=sys.stderr)

        return 1

    print(
        f"Validated JSON, "
        f"{sum(len(items) for items in PROVINCE_RECORDS.values())} province records in "
        f"{len(PROVINCE_RECORDS)} files, "
        f"{len(list(ROOT.glob('*.html')))} HTML pages, JSON-LD, local links, "
        "and sitemap index."
    )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
