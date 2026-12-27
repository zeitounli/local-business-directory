(function () {
  "use strict";

  const WORKER_URL = "https://local-business-api.zeitounli.workers.dev";
  const CONTACT_FIELD_ERRORS = {
    name: "contactErrorName",
    email: "contactErrorEmail",
    message: "contactErrorMessage"
  };

  const categoryKeys = {
    "Auto Parts": "categoryAutoParts",
    "Auto Repair": "categoryAutoRepair",
    "Bakery": "categoryBakery",
    "Banking": "categoryBanking",
    "Barbershop": "categoryBarbershop",
    "Bookstore": "categoryBookstore",
    "Butcher": "categoryButcher",
    "Café": "categoryCafe",
    "Car Dealership": "categoryCarDealership",
    "Cinema": "categoryCinema",
    "Clothing": "categoryClothing",
    "Cosmetics": "categoryCosmetics",
    "Dentist": "categoryDentist",
    "Doctor": "categoryDoctor",
    "Dry Cleaner": "categoryDryCleaner",
    "Electronics": "categoryElectronics",
    "Flower Shop": "categoryFlowerShop",
    "Fruits & Vegetables": "categoryFruitsVegetables",
    "Furniture": "categoryFurniture",
    "Gas Station": "categoryGasStation",
    "Grocery Store": "categoryGroceryStore",
    "Gym": "categoryGym",
    "Hospital": "categoryHospital",
    "Hotel": "categoryHotel",
    "Jewelry": "categoryJewelry",
    "Laundry": "categoryLaundry",
    "Mobile Shop": "categoryMobileShop",
    "Optical Store": "categoryOpticalStore",
    "Pharmacy": "categoryPharmacy",
    "Photography": "categoryPhotography",
    "Printing": "categoryPrinting",
    "Real Estate": "categoryRealEstate",
    "Restaurant": "categoryRestaurant",
    "School": "categorySchool",
    "Shoe Store": "categoryShoeStore",
    "Sports Equipment": "categorySportsEquipment",
    "Stationery": "categoryStationery",
    "Supermarket": "categorySupermarket",
    "Swimming Pool": "categorySwimmingPool",
    "Tailor": "categoryTailor",
    "Tire Shop": "categoryTireShop",
    "Toy Store": "categoryToyStore",
    "Travel Agency": "categoryTravelAgency",
    "Veterinary": "categoryVeterinary"
  };
  const pageMeta = {
    "index.html": {
      en: ["Tehran Local | Find local businesses", "Discover trusted local businesses in Tehran. Search shops, cafés, restaurants, and services in Persian or English."],
      fa: ["تهران محلی | کسب‌وکارهای محلی تهران", "فروشگاه‌ها، کافه‌ها، رستوران‌ها و خدمات معتبر تهران را به فارسی یا انگلیسی پیدا کنید."]
    },
    "businesses.html": {
      en: ["Find local businesses | Tehran Local", "Browse and search local businesses in Tehran, including cafés, restaurants, barbershops, and auto repair services."],
      fa: ["فهرست کسب‌وکارها | تهران محلی", "کافه‌ها، رستوران‌ها، آرایشگاه‌ها، تعمیرگاه‌ها و کسب‌وکارهای محلی تهران را جست‌وجو کنید."]
    },
    "advertise.html": {
      en: ["List your business | Tehran Local", "Get your Tehran business discovered by local customers. Learn how to list your business in Tehran Local."],
      fa: ["ثبت کسب‌وکار | تهران محلی", "به مشتریان محلی کمک کنید کسب‌وکار شما را در فهرست تهران محلی پیدا کنند."]
    },
    "about.html": {
      en: ["About | Tehran Local", "Tehran Local helps people discover independent neighborhood businesses through a bilingual local directory."],
      fa: ["درباره ما | تهران محلی", "تهران محلی با فهرستی دوزبانه به شما کمک می‌کند کسب‌وکارهای مستقل محله را پیدا کنید."]
    },
    "contact.html": {
      en: ["Contact | Tehran Local", "Contact us about business listings, updates, or feedback."],
      fa: ["تماس با ما | تهران محلی", "برای پرسش، اصلاح اطلاعات یا ارسال پیشنهاد با تهران محلی در ارتباط باشید."]
    },
    "404.html": {
      en: ["Page not found | Tehran Local", "The page could not be found. Return to Tehran Local to find neighborhood businesses."],
      fa: ["صفحه پیدا نشد | تهران محلی", "این صفحه پیدا نشد. برای پیدا کردن کسب‌وکارهای محلی به تهران محلی برگردید."]
    },
    "business.html": {
      en: ["Business profile | Tehran Local", "View a local business profile, including location and contact information."],
      fa: ["جزئیات کسب‌وکار | تهران محلی", "اطلاعات، نشانی و راه تماس با کسب‌وکارهای محلی را در تهران محلی ببینید."]
    }
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  function localized(item, language) {
    return item[language] || item.en || {};
  }

  function categoryIcon(category) {
    return {
      "Auto Parts": "🔧", "Auto Repair": "⚙", "Bakery": "🥖", "Banking": "🏦", "Barbershop": "✂", "Bookstore": "📚", "Butcher": "🥩", "Café": "☕", "Car Dealership": "🚗", "Cinema": "🎬", "Clothing": "👕", "Cosmetics": "💄", "Dentist": "🦷", "Doctor": "🩺", "Dry Cleaner": "🧼", "Electronics": "📺", "Flower Shop": "💐", "Fruits & Vegetables": "🍎", "Furniture": "🛋", "Gas Station": "⛽", "Grocery Store": "🛍", "Gym": "🏋", "Hospital": "🏥", "Hotel": "🏨", "Jewelry": "💍", "Laundry": "🧺", "Mobile Shop": "📱", "Optical Store": "👓", "Pharmacy": "💊", "Photography": "📷", "Printing": "🖨", "Real Estate": "🏠", "Restaurant": "🍽", "School": "🏫", "Shoe Store": "👟", "Sports Equipment": "⚽", "Stationery": "✏", "Supermarket": "🛒", "Swimming Pool": "🏊", "Tailor": "🧵", "Tire Shop": "🛞", "Toy Store": "🧸", "Travel Agency": "✈", "Veterinary": "🐾"
    }[category] || "⌂";
  }

  function makeCard(business, language) {
    const content = localized(business, language);
    const city = localized(business.city, language);
    const categoryKey = categoryKeys[business.en.category];
    const categoryName = categoryKey ? I18N.t(categoryKey) : content.category;
    const tags = (content.tags || []).slice(0, 2).map(function (tag) {
      return '<span class="tag">' + escapeHtml(tag) + '</span>';
    }).join("");
    return '<article class="business-card">' +
      '<div class="card-art" aria-hidden="true"><span>' + categoryIcon(business.en.category) + '</span><span class="card-art-city">' + escapeHtml(city) + '</span></div>' +
      '<div class="card-content"><div class="card-meta"><span class="category-pill">' + escapeHtml(categoryName) + '</span><span class="rating"><span aria-hidden="true">★</span> ' + escapeHtml(Number(business.rating).toFixed(1)) + '</span></div>' +
      '<h3><a href="business.html?id=' + encodeURIComponent(business.id) + '">' + escapeHtml(content.name) + '</a></h3>' +
      '<p class="card-description">' + escapeHtml(content.description) + '</p><p class="card-address"><span aria-hidden="true">⌖</span> ' + escapeHtml(content.address) + '</p>' +
      (tags ? '<div class="tag-list">' + tags + '</div>' : '') +
      '<a class="card-link" href="business.html?id=' + encodeURIComponent(business.id) + '">' + escapeHtml(I18N.t("viewDetails")) + '<span aria-hidden="true"> →</span></a></div></article>';
  }

  function renderFeatured(businesses) {
    const host = document.getElementById("featured-businesses");
    if (!host) return;
    host.innerHTML = businesses.slice(0, 3).map(function (business) {
      return makeCard(business, I18N.getLanguage());
    }).join("");
    const empty = document.getElementById("featured-empty");
    if (empty) empty.hidden = businesses.length > 0;
  }

  function normalized(value) {
    return String(value || "").toLocaleLowerCase().trim();
  }

  // Virtualised directory grid.
  // Windowing pattern for very long lists: the grid keeps the full scroll
  // height while only the rows around the viewport live in the DOM. Modelled
  // on react-window's FixedSizeGrid / overscanCount
  // (https://github.com/bvaughn/react-window) and the spacer approach used by
  // Clusterize.js (https://github.com/NeXTs/Clusterize.js).
  const OVERSCAN_ROWS = 3;
  const SEARCH_DEBOUNCE_MS = 250;
  const directoryView = {
    host: null,
    grid: null,
    search: null,
    items: [],
    signature: "",
    columns: 0,
    gap: 0,
    rowHeight: 0,
    firstRow: -1,
    lastRow: -1,
    pending: false,
    bound: false,
    source: null
  };

  function measureDirectoryColumns() {
    const view = directoryView;
    if (!view.grid) return;
    const styles = window.getComputedStyle(view.grid);
    const tracks = (styles.gridTemplateColumns || "").trim();
    let columns = 1;
    if (tracks && tracks !== "none") {
      const repeat = tracks.match(/^repeat\((\d+)/);
      columns = repeat ? Number(repeat[1]) : tracks.split(/\s+/).length;
    }
    view.columns = Math.max(1, columns || 1);
    view.gap = parseFloat(styles.rowGap) || parseFloat(styles.gap) || 0;
  }

  function noteDirectoryHeightChanged() {
    const view = directoryView;
    view.rowHeight = 0;
    view.firstRow = -1;
    view.lastRow = -1;
    view.grid.textContent = "";
  }

  function measureDirectoryRowHeight() {
    const view = directoryView;
    if (!view.grid || view.items.length === 0) return 0;
    const language = I18N.getLanguage();
    const sampleSize = Math.min(view.items.length, Math.max(1, view.columns || 1));
    let sample = "";
    for (let index = 0; index < sampleSize; index++) sample += makeCard(view.items[index], language);
    view.grid.innerHTML = sample;
    let height = 0;
    const cards = view.grid.children;
    for (let index = 0; index < cards.length; index++) {
      const cardHeight = cards[index].getBoundingClientRect().height;
      if (cardHeight > height) height = cardHeight;
    }
    view.grid.textContent = "";
    view.rowHeight = height;
    return height;
  }

  function layoutDirectoryWindow() {
    const view = directoryView;
    if (!view.host || !view.grid) return;
    const host = view.host;
    const total = view.items.length;
    if (total === 0) {
      if (view.firstRow !== -1 || view.lastRow !== -1) {
        view.grid.textContent = "";
        view.firstRow = -1;
        view.lastRow = -1;
      }
      host.style.height = "0px";
      return;
    }
    const columns = Math.max(1, view.columns || 1);
    const rowHeight = view.rowHeight || measureDirectoryRowHeight() || 400;
    const pitch = rowHeight + view.gap;
    const rowCount = Math.ceil(total / columns);
    host.style.height = Math.round(rowCount * rowHeight + (rowCount - 1) * view.gap) + "px";

    const scrollY = window.scrollY || window.pageYOffset || 0;
    const hostTop = host.getBoundingClientRect().top + scrollY;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 800;
    const firstVisible = Math.max(0, Math.min(rowCount - 1, Math.floor((scrollY - hostTop) / pitch)));
    const visibleRows = Math.ceil(viewportHeight / pitch) + 1;
    const startRow = Math.max(0, firstVisible - OVERSCAN_ROWS);
    const endRow = Math.min(rowCount, firstVisible + visibleRows + OVERSCAN_ROWS);

    if (startRow === view.firstRow && endRow === view.lastRow) return;
    view.firstRow = startRow;
    view.lastRow = endRow;

    const from = startRow * columns;
    const to = Math.min(total, endRow * columns);
    const language = I18N.getLanguage();
    let html = "";
    for (let index = from; index < to; index++) html += makeCard(view.items[index], language);
    view.grid.innerHTML = html;
    view.grid.style.transform = "translate3d(0, " + (startRow * pitch) + "px, 0)";

    // Feed pattern: each card reports where it sits inside the full result set.
    const cards = view.grid.children;
    for (let index = 0; index < cards.length; index++) {
      cards[index].setAttribute("aria-posinset", String(from + index + 1));
      cards[index].setAttribute("aria-setsize", String(total));
    }
  }

  function scheduleDirectoryLayout() {
    const view = directoryView;
    if (view.pending) return;
    view.pending = true;
    window.requestAnimationFrame(function () {
      view.pending = false;
      layoutDirectoryWindow();
    });
  }

  function refreshDirectoryLayout() {
    const view = directoryView;
    if (!view.host) return;
    measureDirectoryColumns();
    noteDirectoryHeightChanged();
    layoutDirectoryWindow();
  }

  function ensureDirectoryView() {
    const view = directoryView;
    if (view.host) return view.host;
    const host = document.getElementById("business-list");
    if (!host) return null;
    host.classList.add("is-virtualized");
    host.setAttribute("role", "feed");
    // The grid re-windows while scrolling, so it must not stay a live region;
    // #results-count announces the result total instead.
    host.removeAttribute("aria-live");
    const grid = document.createElement("div");
    grid.className = "business-grid virtual-grid";
    host.appendChild(grid);
    view.host = host;
    view.grid = grid;
    measureDirectoryColumns();
    return host;
  }

  function bindDirectoryEvents() {
    const view = directoryView;
    if (view.bound) return;
    view.bound = true;
    window.addEventListener("scroll", scheduleDirectoryLayout, { passive: true });
    let resizeTimer = 0;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(refreshDirectoryLayout, 150);
    });
  }

  function buildDirectorySearchIndex(businesses) {
    return businesses.map(function (business) {
      const searchable = [
        business.en.name, business.en.category, business.en.address, business.en.description,
        (business.en.tags || []).join(" "), business.fa.name, business.fa.category,
        business.fa.address, business.fa.description, (business.fa.tags || []).join(" "),
        business.city.en, business.city.fa
      ].join(" ");
      return normalized(searchable);
    });
  }

  function renderDirectory(businesses) {
    const host = ensureDirectoryView();
    if (!host) return;
    bindDirectoryEvents();
    const view = directoryView;
    const language = I18N.getLanguage();
    const term = normalized(document.getElementById("directory-search").value);
    const category = document.getElementById("category-filter").value;
    const city = document.getElementById("city-filter").value;
    const signature = [language, term, category, city].join("\u0001");
    if (signature !== view.signature || businesses !== view.source) {
      view.signature = signature;
      view.source = businesses;
      if (view.searchSource !== businesses) {
        view.search = buildDirectorySearchIndex(businesses);
        view.searchSource = businesses;
      }
      const searchIndex = view.search;
      view.items = businesses.filter(function (business, position) {
        if (!localized(business, language).name) return false;
        if (category && business.en.category !== category) return false;
        if (city && business.city.en !== city) return false;
        if (term && searchIndex[position].indexOf(term) === -1) return false;
        return true;
      });
      noteDirectoryHeightChanged();
      const empty = document.getElementById("business-empty");
      if (empty) empty.hidden = view.items.length > 0;
      const count = document.getElementById("results-count");
      if (count) {
        const countValue = new Intl.NumberFormat(language === "fa" ? "fa-IR" : "en").format(view.items.length);
        count.textContent = I18N.t("resultCount").replace("{count}", countValue);
      }
    }
    layoutDirectoryWindow();
    refreshDirectoryMap();
  }

  // ---------------------------------------------------------------------------
  // Data layer: one JSON file per province (data/provinces/IR-XX.json) listed in
  // data/provinces/index.json. Files are fetched on demand and cached in memory.
  // data/businesses.json stays as the small curated sample set.
  // ---------------------------------------------------------------------------
  const SAMPLE_DATA_URL = "data/businesses.json";
  const PROVINCES_INDEX_URL = "data/provinces/index.json";
  const SEARCH_INDEX_URL = "data/search-index.json";

  const dataCache = { manifest: null, provinces: {}, searchIndex: null };
  const directoryState = { manifest: null, code: "", records: [], loadToken: 0 };
  let sampleBusinesses = [];
  let detailBusiness = null;

  function fetchJson(url) {
    return fetch(url).then(function (response) {
      if (!response.ok) throw new Error("Request failed (" + response.status + "): " + url);
      return response.json();
    });
  }

  function loadManifest() {
    if (!dataCache.manifest) {
      dataCache.manifest = fetchJson(PROVINCES_INDEX_URL).catch(function (error) {
        dataCache.manifest = null;
        throw error;
      });
    }
    return dataCache.manifest;
  }

  // A large province may be split into part files listed in its manifest entry
  // (files: [...]); smaller provinces list a single file.
  function loadProvince(code) {
    const key = String(code || "").toUpperCase();
    if (!dataCache.provinces[key]) {
      dataCache.provinces[key] = loadManifest().then(function (manifest) {
        const entry = manifest && (manifest.provinces || []).find(function (province) {
          return province.code === key;
        });
        const files = entry && Array.isArray(entry.files) && entry.files.length ? entry.files : [key + ".json"];
        return Promise.all(files.map(function (file) {
          return fetchJson("data/provinces/" + encodeURIComponent(file));
        })).then(function (lists) {
          return lists.reduce(function (all, list) {
            return Array.isArray(list) ? all.concat(list) : all;
          }, []);
        });
      }).catch(function (error) {
        delete dataCache.provinces[key];
        throw error;
      });
    }
    return dataCache.provinces[key];
  }

  function loadSamples() {
    if (!dataCache.samples) {
      dataCache.samples = fetchJson(SAMPLE_DATA_URL).then(function (list) {
        return Array.isArray(list) ? list : [];
      }).catch(function (error) {
        dataCache.samples = null;
        throw error;
      });
    }
    return dataCache.samples;
  }

  // Curated samples (data/businesses.json) live outside the province files; fold
  // the ones for cities present in a loaded province into its record list so the
  // directory keeps showing them alongside the OSM listings.
  function mergeSamples(records, samples) {
    if (!samples || !samples.length) return records;
    const ids = new Set(records.map(function (business) { return business.id; }));
    const cities = new Set(records.map(function (business) { return business.city && business.city.en; }));
    const extra = samples.filter(function (business) {
      return business && business.city && cities.has(business.city.en) && !ids.has(business.id);
    });
    return extra.length ? records.concat(extra) : records;
  }

  // data/search-index.json is a manifest (provinces, parts, total); the compact
  // items live in the part files and are concatenated once in manifest order.
  function loadSearchIndex() {
    if (!dataCache.searchIndex) {
      dataCache.searchIndex = fetchJson(SEARCH_INDEX_URL).then(function (manifest) {
        if (Array.isArray(manifest.items)) return manifest;
        const parts = Array.isArray(manifest.parts) ? manifest.parts : [];
        return Promise.all(parts.map(fetchJson)).then(function (lists) {
          const items = [];
          lists.forEach(function (list) {
            if (Array.isArray(list)) items.push.apply(items, list);
          });
          manifest.items = items;
          return manifest;
        });
      }).catch(function (error) {
        dataCache.searchIndex = null;
        throw error;
      });
    }
    return dataCache.searchIndex;
  }

  function localizedProvince(province) {
    return I18N.getLanguage() === "fa" ? province.fa : province.en;
  }

  function formatNumber(value) {
    return new Intl.NumberFormat(I18N.getLanguage() === "fa" ? "fa-IR" : "en").format(value);
  }

  function populateCategoryFilter() {
    const select = document.getElementById("category-filter");
    if (!select) return;
    const current = select.value;
    const params = new URLSearchParams(window.location.search);
    const categories = Object.keys(categoryKeys).sort();
    select.innerHTML = '<option value="">' + escapeHtml(I18N.t("allCategories")) + "</option>" +
      categories.map(function (category) {
        return '<option value="' + escapeHtml(category) + '">' + escapeHtml(I18N.t(categoryKeys[category])) + "</option>";
      }).join("");
    if (categories.includes(current)) select.value = current;
    else if (categories.includes(params.get("category"))) select.value = params.get("category");
  }

  function populateProvinceFilter(manifest, selectedCode) {
    const select = document.getElementById("province-filter");
    if (!select) return;
    const provinces = manifest.provinces.slice().sort(function (a, b) {
      return a.fa.localeCompare(b.fa, "fa");
    });
    select.innerHTML = '<option value="">' + escapeHtml(I18N.t("allProvinces")) + "</option>" +
      provinces.map(function (province) {
        return '<option value="' + escapeHtml(province.code) + '">' + escapeHtml(localizedProvince(province)) +
          " (" + escapeHtml(formatNumber(province.count)) + ")</option>";
      }).join("");
    select.value = selectedCode || "";
  }

  function populateCityFilter(records, selectedCity) {
    const select = document.getElementById("city-filter");
    if (!select) return;
    const seen = new Map();
    (records || []).forEach(function (business) {
      if (business && business.city && business.city.en && !seen.has(business.city.en)) seen.set(business.city.en, business.city);
    });
    const cities = Array.from(seen.keys()).sort(function (a, b) { return a.localeCompare(b, "en"); });
    select.innerHTML = '<option value="">' + escapeHtml(I18N.t("allCities")) + "</option>" +
      cities.map(function (city) {
        const names = seen.get(city);
        const label = I18N.getLanguage() === "fa" ? names.fa : names.en;
        return '<option value="' + escapeHtml(city) + '">' + escapeHtml(label) + "</option>";
      }).join("");
    select.value = cities.includes(selectedCity) ? selectedCity : "";
  }

  function setProvinceHint(visible) {
    const hint = document.getElementById("province-hint");
    if (hint) hint.hidden = !visible;
  }

  function setDirectoryLoading(loading) {
    const indicator = document.getElementById("directory-loading");
    if (indicator) indicator.hidden = !loading;
  }

  function syncDirectoryUrl() {
    const form = document.getElementById("directory-filters");
    if (!form) return;
    const params = new URLSearchParams();
    const term = document.getElementById("directory-search").value.trim();
    const category = document.getElementById("category-filter").value;
    const city = document.getElementById("city-filter").value;
    const province = document.getElementById("province-filter") ? document.getElementById("province-filter").value : "";
    if (province) params.set("province", province);
    if (term) params.set("q", term);
    if (category) params.set("category", category);
    if (city) params.set("city", city);
    if (mapState.active) params.set("view", "map");
    const query = params.toString();
    history.replaceState(null, "", window.location.pathname + (query ? "?" + query : ""));
  }

  function renderProvinceDirectory(code, options) {
    options = options || {};
    const token = ++directoryState.loadToken;
    directoryState.code = code;
    setProvinceHint(false);
    if (!code) { renderAllProvincesDirectory(token); return; }
    setDirectoryLoading(true);
    Promise.all([
      loadProvince(code),
      loadSamples().catch(function () { return []; })
    ]).then(function (loaded) {
      if (token !== directoryState.loadToken) return;
      setDirectoryLoading(false);
      const records = mergeSamples(loaded[0], loaded[1]);
      directoryState.records = records;
      const citySelect = document.getElementById("city-filter");
      const keepCity = options.resetCity ? "" : (options.city || (citySelect ? citySelect.value : ""));
      populateCityFilter(records, keepCity);
      renderDirectory(records);
    }).catch(function (error) {
      if (token !== directoryState.loadToken) return;
      setDirectoryLoading(false);
      console.error("Unable to load province data:", error);
      directoryState.records = [];
      populateCityFilter([], "");
      renderDirectory([]);
      const count = document.getElementById("results-count");
      if (count) count.textContent = I18N.t("provinceLoadError");
    });
  }

  // "All provinces" search: the compiled data/search-index.json holds a compact
  // [province, record, searchable text, category] tuple per business, so global
  // search never has to download every province file. Only provinces that have
  // at least one match are fetched, then filtered in full (address/tags too).
  function renderAllProvincesDirectory(token) {
    const searchInput = document.getElementById("directory-search");
    const categorySelect = document.getElementById("category-filter");
    const term = normalized(searchInput ? searchInput.value : "");
    const category = categorySelect ? categorySelect.value : "";
    populateCityFilter([], "");
    if (!term) {
      directoryState.records = [];
      renderDirectory([]);
      const count = document.getElementById("results-count");
      if (count) count.textContent = I18N.t("allProvincesHint");
      setProvinceHint(true);
      return;
    }
    setProvinceHint(false);
    setDirectoryLoading(true);
    const count = document.getElementById("results-count");
    if (count) count.textContent = I18N.t("searchingAllProvinces");
    loadSearchIndex().then(function (index) {
      if (token !== directoryState.loadToken) return;
      const matchedByProvince = new Map();
      const items = index.items;
      for (let position = 0; position < items.length; position++) {
        const entry = items[position];
        if (entry[2].indexOf(term) === -1) continue;
        if (category && entry[3] !== category) continue;
        const code = index.provinces[entry[0]];
        if (!matchedByProvince.has(code)) matchedByProvince.set(code, []);
        matchedByProvince.get(code).push(entry[1]);
      }
      const codes = Array.from(matchedByProvince.keys());
      if (!codes.length) {
        setDirectoryLoading(false);
        directoryState.records = [];
        renderDirectory([]);
        return;
      }
      // Fetch the provinces that hold matches and pick the matched records.
      const pending = codes.map(loadProvince).concat([loadSamples().catch(function () { return []; })]);
      Promise.all(pending).then(function (loaded) {
        if (token !== directoryState.loadToken) return;
        setDirectoryLoading(false);
        const samples = loaded[loaded.length - 1];
        const records = [];
        codes.forEach(function (code, position) {
          const list = loaded[position];
          matchedByProvince.get(code).forEach(function (recordIndex) {
            if (list[recordIndex]) records.push(list[recordIndex]);
          });
        });
        (samples || []).forEach(function (business) { records.push(business); });
        directoryState.records = records;
        // renderDirectory re-applies the live search text, category and city
        // filters, so the samples added above are narrowed here as well.
        renderDirectory(records);
      });
    }).catch(function (error) {
      if (token !== directoryState.loadToken) return;
      setDirectoryLoading(false);
      console.error("Unable to search across provinces:", error);
      const counter = document.getElementById("results-count");
      if (counter) counter.textContent = I18N.t("provinceLoadError");
    });
  }

  function refreshDirectory() {
    if (directoryState.code) renderDirectory(directoryState.records);
    else renderAllProvincesDirectory(++directoryState.loadToken);
  }

  function bindDirectoryFilterForm(form) {
    if (!form || form.dataset.bound === "1") return;
    form.dataset.bound = "1";
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      syncDirectoryUrl();
      refreshDirectory();
    });
    let searchTimer = 0;
    form.addEventListener("input", function (event) {
      if (event.target && event.target.id === "directory-search") {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          searchTimer = 0;
          refreshDirectory();
        }, SEARCH_DEBOUNCE_MS);
      } else {
        clearTimeout(searchTimer);
        refreshDirectory();
      }
    });
    form.addEventListener("change", function (event) {
      if (event.target && event.target.id === "province-filter") {
        syncDirectoryUrl();
        renderProvinceDirectory(event.target.value, { resetCity: true });
      } else {
        refreshDirectory();
      }
    });
  }

  function initializeDirectory() {
    const form = document.getElementById("directory-filters");
    if (!form || !document.getElementById("business-list")) return;
    const params = new URLSearchParams(window.location.search);
    populateCategoryFilter();
    const searchInput = document.getElementById("directory-search");
    if (searchInput && params.get("q")) searchInput.value = params.get("q");
    loadManifest().then(function (manifest) {
      directoryState.manifest = manifest;
      let code = (params.get("province") || "").toUpperCase();
      const urlCity = params.get("city") || "";
      if (!code && urlCity) {
        const found = manifest.provinces.find(function (province) {
          return Array.isArray(province.cities) && province.cities.includes(urlCity);
        });
        if (found) code = found.code;
      }
      const explicitAll = params.get("province") === "all";
      if (explicitAll) {
        code = "";
      } else if (!manifest.provinces.some(function (province) { return province.code === code; })) {
        code = manifest.provinces.length ? manifest.provinces[0].code : "";
      }
      populateProvinceFilter(manifest, code);
      bindDirectoryFilterForm(form);
      bindDirectoryViewSwitch();
      renderProvinceDirectory(code, { city: urlCity });
      if (params.get("view") === "map") setDirectoryView("map");
    }).catch(function (error) {
      console.error("Unable to load the province index:", error);
      showLoadError();
    });
  }

  // ---------------------------------------------------------------------------
  // Map view: Leaflet 1.9 draws the base map (same library as advertise.html)
  // and Supercluster (mapbox/supercluster, the clustering engine behind Mapbox
  // GL JS) groups the points on the client. Only the current result set is
  // indexed — one province, or the matches of a nationwide search — so a phone
  // never loads all ~102k records at once. The map follows the list filters
  // one way: filters change the map, never the other way around.
  // ---------------------------------------------------------------------------
  const MAP_LIBRARIES = {
    css: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
    leaflet: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
    supercluster: "https://unpkg.com/supercluster@8.0.1/dist/supercluster.min.js",
    tiles: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  };
  const MAP_DEFAULT_CENTER = [35.6892, 51.389];
  const mapState = {
    active: false, map: null, layers: null, index: null, byId: null,
    points: 0, withoutCoords: 0, lastItems: null, lastLanguage: "", frame: 0, loading: null,
    renderKey: "", skipPan: 0
  };

  function loadMapAsset(kind, href) {
    return new Promise(function (resolve, reject) {
      let element;
      if (kind === "css") {
        element = document.createElement("link");
        element.rel = "stylesheet";
        element.href = href;
      } else {
        element = document.createElement("script");
        element.src = href;
        element.async = true;
        element.crossOrigin = "";
      }
      element.onload = function () { resolve(); };
      element.onerror = function () { reject(new Error("Unable to load " + href)); };
      document.head.appendChild(element);
    });
  }

  function ensureMapLibraries() {
    if (mapState.loading) return mapState.loading;
    mapState.loading = Promise.resolve().then(function () {
      if (window.L && window.Supercluster) return;
      if (!window.L) loadMapAsset("css", MAP_LIBRARIES.css).catch(function () {});
      const leaflet = window.L ? Promise.resolve() : loadMapAsset("script", MAP_LIBRARIES.leaflet).then(function () {
        if (!window.L) throw new Error("Leaflet did not initialise");
      });
      const supercluster = window.Supercluster ? Promise.resolve() : loadMapAsset("script", MAP_LIBRARIES.supercluster).then(function () {
        if (!window.Supercluster) throw new Error("Supercluster did not initialise");
      });
      return Promise.all([leaflet, supercluster]);
    }).catch(function (error) {
      mapState.loading = null;
      throw error;
    });
    return mapState.loading;
  }

  function businessCoords(business) {
    if (!business || business.lat == null || business.lng == null) return null;
    const lat = Number(business.lat);
    const lng = Number(business.lng);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return [lat, lng];
  }

  function initDirectoryMap() {
    const container = document.getElementById("business-map");
    if (!container || !window.L || !window.Supercluster) return null;
    if (mapState.map) return mapState.map;
    const map = window.L.map(container, { minZoom: 4, maxZoom: 18, zoomControl: true, attributionControl: true });
    window.L.tileLayer(MAP_LIBRARIES.tiles, { maxZoom: 19, attribution: MAP_LIBRARIES.attribution }).addTo(map);
    map.setView(MAP_DEFAULT_CENTER, 10);
    mapState.layers = window.L.layerGroup().addTo(map);
    map.on("moveend", function () {
      // Leaflet nudges ("auto-pans") the map to fit an open popup; that shift must not rebuild the markers.
      if (mapState.skipPan > 0) { mapState.skipPan = 0; return; }
      scheduleMapRender();
    });
    map.on("zoomend", scheduleMapRender);
    map.on("resize", scheduleMapRender);
    mapState.map = map;
    return map;
  }

  function scheduleMapRender() {
    if (mapState.frame) return;
    mapState.frame = window.requestAnimationFrame(function () {
      mapState.frame = 0;
      renderMapClusters();
    });
  }

  function mapSizeClass(count) {
    if (count >= 1000) return "lg";
    if (count >= 100) return "md";
    if (count >= 10) return "sm";
    return "xs";
  }

  function mapSizePixels(sizeClass) {
    return { xs: 34, sm: 40, md: 46, lg: 54 }[sizeClass] || 34;
  }

  function businessPopupHtml(business) {
    const content = localized(business, I18N.getLanguage());
    const categoryKey = categoryKeys[business.en.category];
    const categoryName = categoryKey ? I18N.t(categoryKey) : content.category;
    const rating = Number(business.rating);
    const ratingHtml = isFinite(rating) ? '<span class="map-popup-rating"><span aria-hidden="true">★</span> ' + escapeHtml(rating.toFixed(1)) + "</span>" : "";
    return '<div class="map-popup">' +
      '<p class="map-popup-meta"><span>' + escapeHtml(categoryName) + "</span>" + ratingHtml + "</p>" +
      "<h3>" + escapeHtml(content.name) + "</h3>" +
      '<p class="map-popup-address">' + escapeHtml(content.address) + "</p>" +
      '<a class="map-popup-link" href="business.html?id=' + encodeURIComponent(business.id) + '">' + escapeHtml(I18N.t("viewDetails")) + '<span aria-hidden="true"> →</span></a>' +
      "</div>";
  }

  function zoomIntoCluster(feature, position) {
    const map = mapState.map;
    if (!map || !mapState.index) return;
    const expansion = mapState.index.getClusterExpansionZoom(feature.properties.cluster_id);
    const current = Math.round(map.getZoom());
    const zoom = Math.min(Math.max(Number(expansion) || current + 2, current + 1), 18);
    map.setView(position, zoom);
  }

  function renderMapClusters() {
    const map = mapState.map;
    const layers = mapState.layers;
    if (!map || !layers) return;
    // Re-rendering replaces the markers; drop any popup still tied to a removed marker.
    map.closePopup();
    const popupPane = map.getPane("popupPane");
    if (popupPane) {
      while (popupPane.firstChild) popupPane.removeChild(popupPane.firstChild);
    }
    const index = mapState.index;
    if (!index) { layers.clearLayers(); mapState.renderKey = ""; return; }
    const L = window.L;
    const byId = mapState.byId;
    const zoom = Math.round(map.getZoom());
    const bounds = map.getBounds();
    const clusters = index.getClusters([bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()], zoom);
    // Small pans that bring no new cluster into view keep the existing markers (and any open popup).
    let renderKey = String(zoom);
    for (let i = 0; i < clusters.length; i++) {
      const props = clusters[i].properties;
      renderKey += "|" + (props.cluster ? "c" + props.cluster_id + ":" + props.point_count : "p" + props.id);
    }
    if (renderKey === mapState.renderKey) return;
    mapState.renderKey = renderKey;
    layers.clearLayers();
    for (let i = 0; i < clusters.length; i++) {
      const feature = clusters[i];
      const coords = feature.geometry.coordinates;
      const position = [coords[1], coords[0]];
      if (feature.properties && feature.properties.cluster) {
        const count = feature.properties.point_count;
        const sizeClass = mapSizeClass(count);
        const pixels = mapSizePixels(sizeClass);
        const title = I18N.t("mapClusterTitle").replace("{count}", formatNumber(count));
        const marker = L.marker(position, {
          icon: L.divIcon({
            className: "map-cluster map-cluster-" + sizeClass,
            html: '<span aria-hidden="true">' + escapeHtml(formatNumber(count)) + "</span>",
            iconSize: [pixels, pixels],
            iconAnchor: [pixels / 2, pixels / 2]
          }),
          title: title,
          keyboard: true,
          zIndexOffset: 500
        });
        marker.on("click", function () { zoomIntoCluster(feature, position); });
        layers.addLayer(marker);
        continue;
      }
      const business = byId ? byId.get(feature.properties.id) : null;
      if (!business) continue;
      const content = localized(business, I18N.getLanguage());
      const marker = L.marker(position, {
        icon: L.divIcon({
          className: "map-pin",
          html: '<span aria-hidden="true">' + escapeHtml(categoryIcon(business.en.category)) + "</span>",
          iconSize: [30, 30],
          iconAnchor: [15, 15],
          popupAnchor: [0, -16]
        }),
        title: content.name,
        keyboard: true,
        riseOnHover: true
      });
      marker.bindPopup(businessPopupHtml(business), { maxWidth: 240, minWidth: 190, autoPanPadding: [24, 24] });
      marker.on("popupopen", function () { mapState.skipPan = 1; });
      layers.addLayer(marker);
    }
  }

  function fitMapToPoints(features) {
    const map = mapState.map;
    if (!map || !features.length) return;
    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
    for (let i = 0; i < features.length; i++) {
      const coords = features[i].geometry.coordinates;
      if (coords[1] < minLat) minLat = coords[1];
      if (coords[1] > maxLat) maxLat = coords[1];
      if (coords[0] < minLng) minLng = coords[0];
      if (coords[0] > maxLng) maxLng = coords[0];
    }
    if (features.length === 1 || (minLat === maxLat && minLng === maxLng)) {
      map.setView([minLat, minLng], 15);
      return;
    }
    map.fitBounds([[minLat, minLng], [maxLat, maxLng]], { padding: [24, 24], maxZoom: 14 });
  }

  function updateMapChrome() {
    const count = document.getElementById("map-count");
    if (count) {
      const onMap = I18N.t("mapCountOnMap").replace("{count}", formatNumber(mapState.points));
      const without = I18N.t("mapNoLocation").replace("{count}", formatNumber(mapState.withoutCoords));
      count.textContent = onMap + " · " + without;
    }
    const empty = document.getElementById("map-empty");
    if (empty) empty.hidden = mapState.points > 0;
  }

  function setMapStatus(message) {
    const status = document.getElementById("map-status");
    if (!status) return;
    status.textContent = message || "";
    status.hidden = !message;
  }

  function buildMapIndex(items, language) {
    const features = [];
    const byId = new Map();
    let without = 0;
    for (let i = 0; i < items.length; i++) {
      const business = items[i];
      const coords = businessCoords(business);
      if (!coords) { without++; continue; }
      if (!business.id) continue;
      byId.set(business.id, business);
      features.push({ type: "Feature", properties: { id: business.id }, geometry: { type: "Point", coordinates: [coords[1], coords[0]] } });
    }
    mapState.points = features.length;
    mapState.withoutCoords = without;
    mapState.byId = byId;
    mapState.index = features.length ? new window.Supercluster({ radius: 60, maxZoom: 15, minPoints: 2 }).load(features) : null;
    mapState.renderKey = "";
    updateMapChrome();
    fitMapToPoints(features);
    renderMapClusters();
  }

  function refreshDirectoryMap(force) {
    if (!mapState.active || !mapState.map) return;
    const items = directoryView.items || [];
    const language = I18N.getLanguage();
    if (!force && items === mapState.lastItems && language === mapState.lastLanguage) return;
    mapState.lastItems = items;
    mapState.lastLanguage = language;
    setMapStatus("");
    buildMapIndex(items, language);
  }

  function setDirectoryView(view) {
    const host = document.getElementById("business-list");
    const panel = document.getElementById("map-panel");
    const listButton = document.getElementById("view-list-button");
    const mapButton = document.getElementById("view-map-button");
    if (!host || !panel) return;
    const active = view === "map";
    mapState.active = active;
    if (listButton) {
      listButton.classList.toggle("selected", !active);
      listButton.setAttribute("aria-pressed", String(!active));
    }
    if (mapButton) {
      mapButton.classList.toggle("selected", active);
      mapButton.setAttribute("aria-pressed", String(active));
    }
    host.hidden = active;
    panel.hidden = !active;
    if (active) {
      if (!mapState.map) setMapStatus(I18N.t("mapLoading"));
      ensureMapLibraries().then(function () {
        if (!mapState.active) return;
        const map = initDirectoryMap();
        if (!map) throw new Error("Map container unavailable");
        map.invalidateSize();
        refreshDirectoryMap(true);
      }).catch(function (error) {
        console.error("Unable to load the map:", error);
        setMapStatus(I18N.t("mapLoadError"));
      });
    } else {
      if (mapState.map) mapState.map.closePopup();
      setMapStatus("");
      refreshDirectoryLayout();
    }
    const params = new URLSearchParams(window.location.search);
    if (active) params.set("view", "map");
    else params.delete("view");
    const query = params.toString();
    history.replaceState(null, "", window.location.pathname + (query ? "?" + query : ""));
  }

  function bindDirectoryViewSwitch() {
    const listButton = document.getElementById("view-list-button");
    const mapButton = document.getElementById("view-map-button");
    if (!listButton || !mapButton || listButton.dataset.bound === "1") return;
    listButton.dataset.bound = "1";
    mapButton.dataset.bound = "1";
    listButton.addEventListener("click", function () { if (mapState.active) setDirectoryView("list"); });
    mapButton.addEventListener("click", function () { if (!mapState.active) setDirectoryView("map"); });
    const back = document.getElementById("map-back");
    if (back) back.addEventListener("click", function () { if (mapState.active) setDirectoryView("list"); });
  }

  function initializeFeatured() {
    fetchJson(SAMPLE_DATA_URL).then(function (list) {
      if (!Array.isArray(list)) throw new Error("Directory data must be an array");
      sampleBusinesses = list;
      renderFeatured(list);
    }).catch(function (error) {
      console.error("Unable to load featured businesses:", error);
      showLoadError();
    });
  }

  function lookUpBusiness(id) {
    return fetchJson(SAMPLE_DATA_URL).then(function (samples) {
      const list = Array.isArray(samples) ? samples : [];
      const sample = list.find(function (business) { return business.id === id; });
      if (sample) return sample;
      const match = /^(ir-\d\d)-/i.exec(String(id || ""));
      if (!match) return null;
      return loadProvince(match[1].toUpperCase()).then(function (records) {
        return records.find(function (business) { return business.id === id; }) || null;
      });
    });
  }

  function initializeBusinessDetail() {
    const id = new URLSearchParams(window.location.search).get("id");
    lookUpBusiness(id).then(function (business) {
      detailBusiness = business;
      renderBusinessDetail(business ? [business] : []);
    }).catch(function (error) {
      console.error("Unable to load business detail:", error);
      showLoadError();
    });
  }

  function renderBusinessDetail(businesses) {
    const host = document.getElementById("business-detail");
    if (!host) return;
    const id = new URLSearchParams(window.location.search).get("id");
    const business = businesses.find(function (entry) { return entry.id === id; });
    if (!business) {
      host.innerHTML = '<div class="not-found-card"><h1>' + escapeHtml(I18N.t("businessNotFound")) + '</h1><p>' + escapeHtml(I18N.t("businessNotFoundCopy")) + '</p></div>';
      const metadata = pageMeta["business.html"][I18N.getLanguage()];
      SEO.setPage({ title: metadata[0], description: metadata[1] });
      return;
    }
    const language = I18N.getLanguage();
    const content = localized(business, language);
    const city = localized(business.city, language);
    const categoryKey = categoryKeys[business.en.category];
    const categoryName = categoryKey ? I18N.t(categoryKey) : content.category;
    const phone = String(business.phone || "").replace(/[^\d+]/g, "");
    const tags = (content.tags || []).map(function (tag) { return '<li class="tag">' + escapeHtml(tag) + '</li>'; }).join("");
    host.innerHTML = '<div class="detail-hero"><div class="detail-art" aria-hidden="true">' + categoryIcon(business.en.category) + '</div><div>' +
      '<span class="category-pill">' + escapeHtml(categoryName) + '</span><h1>' + escapeHtml(content.name) + '</h1><p class="detail-location">' + escapeHtml(city) + ' · ' + escapeHtml(content.address) + '</p>' +
      '<p class="detail-rating"><span aria-hidden="true">★</span> ' + escapeHtml(Number(business.rating).toFixed(1)) + ' <span class="muted">' + escapeHtml(I18N.t("ratingLabel")) + '</span></p></div></div>' +
      '<div class="detail-columns"><section class="detail-description"><h2>' + escapeHtml(content.name) + '</h2><p>' + escapeHtml(content.description) + '</p>' +
      (tags ? '<h2>' + escapeHtml(I18N.t("tagsLabel")) + '</h2><ul class="tag-list detail-tags">' + tags + '</ul>' : '') + '</section>' +
      '<aside class="contact-card"><h2>' + escapeHtml(I18N.t("shareBusiness")) + '</h2><p class="contact-item"><strong>' + escapeHtml(I18N.t("addressLabel")) + '</strong><br>' + escapeHtml(content.address) + '<br>' + escapeHtml(city) + '</p>' +
      '<p class="contact-item"><strong>' + escapeHtml(I18N.t("categoryCaption")) + '</strong><br>' + escapeHtml(categoryName) + '</p>' +
      (phone ? '<a class="button button-primary button-full" href="tel:' + escapeHtml(phone) + '">' + escapeHtml(I18N.t("callBusiness")) + '</a>' : '') +
      '<a class="button button-outline button-full" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(content.address + ", " + city) + '">' + escapeHtml(I18N.t("directions")) + '</a>' +
      '<a class="text-link detail-manage-link" href="manage.html?id=' + encodeURIComponent(business.id) + '">' + escapeHtml(I18N.t("manageClaimLink")) + '</a></aside></div>';

    SEO.setPage({
      title: content.name + " | " + categoryName + " | " + I18N.t("brand"),
      description: content.description + " " + content.address + ", " + city + ".",
      structuredData: {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        "@id": window.location.href,
        "name": content.name,
        "description": content.description,
        "telephone": phone || undefined,
        "url": window.location.href,
        "address": {
          "@type": "PostalAddress",
          "streetAddress": content.address,
          "addressLocality": localized(business.city, language),
          "addressCountry": "IR"
        },
        "aggregateRating": undefined
      }
    });
  }

  function setFormStatus(form, key, isError) {
    const status = form.querySelector(".form-status");
    if (!status) return;
    status.dataset.i18n = key;
    status.textContent = I18N.t(key);
    status.hidden = false;
    status.classList.toggle("is-error", Boolean(isError));
    status.setAttribute("role", isError ? "alert" : "status");
  }

  function initializeForms() {
    const form = document.getElementById("contact-form");
    if (!form) return;
    const submitButton = form.querySelector('button[type="submit"]');
    const fields = {
      name: form.elements.namedItem("name"),
      email: form.elements.namedItem("email"),
      message: form.elements.namedItem("message")
    };
    const honeypot = form.elements.namedItem("website");
    let inFlight = false;

    function value(field) {
      return field && typeof field.value === "string" ? field.value.trim() : "";
    }

    function clientValidationKey() {
      const name = value(fields.name);
      if (name.length < 2 || name.length > 100) return "contactErrorName";
      const email = value(fields.email);
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "contactErrorEmail";
      const message = value(fields.message);
      if (message.length < 2 || message.length > 3000) return "contactErrorMessage";
      return "";
    }

    function setBusy(busy) {
      inFlight = busy;
      form.setAttribute("aria-busy", String(busy));
      if (!submitButton) return;
      submitButton.disabled = busy;
      const key = busy ? "contactSending" : "sendMessage";
      submitButton.dataset.i18n = key;
      submitButton.textContent = I18N.t(key);
    }

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (inFlight) return;
      const problem = clientValidationKey();
      if (problem) {
        setFormStatus(form, problem, true);
        return;
      }
      setBusy(true);
      setFormStatus(form, "contactSending", false);
      try {
        const response = await fetch(WORKER_URL + "/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: value(fields.name),
            email: value(fields.email),
            message: value(fields.message),
            website: value(honeypot),
            language: I18N.getLanguage()
          })
        });
        let result = null;
        try {
          result = await response.json();
        } catch (error) {
          result = null;
        }
        if (response.ok && result && result.ok) {
          form.reset();
          setFormStatus(form, "contactSuccess", false);
        } else if (response.status === 400 && result && CONTACT_FIELD_ERRORS[result.field]) {
          setFormStatus(form, CONTACT_FIELD_ERRORS[result.field], true);
        } else if (response.status === 429) {
          setFormStatus(form, "contactErrorRate", true);
        } else if (response.status === 404 || response.status === 503) {
          setFormStatus(form, "contactErrorUnavailable", true);
        } else {
          setFormStatus(form, "contactErrorGeneric", true);
        }
      } catch (error) {
        setFormStatus(form, "contactErrorNetwork", true);
      } finally {
        setBusy(false);
      }
    });
  }

  function applyPageMetadata() {
    const file = window.location.pathname.split("/").pop() || "index.html";
    const metadata = pageMeta[file] || pageMeta["index.html"];
    const localizedMetadata = metadata[I18N.getLanguage()];
    if (window.SEO) {
      const brand = I18N.t("brand");
      const title = localizedMetadata[0].replace(/Tehran Local|تهران محلی/g, brand);
      const description = localizedMetadata[1].replace(/Tehran Local|تهران محلی/g, brand);
      SEO.setPage({ title: title, description: description });
    }
  }

  function showLoadError() {
    const target = document.getElementById("business-list") || document.getElementById("featured-businesses") || document.getElementById("business-detail");
    if (target) target.innerHTML = '<p class="empty-state">' + escapeHtml(I18N.t("dataLoadError")) + '</p>';
  }

  document.addEventListener("DOMContentLoaded", function () {
    const year = document.getElementById("current-year");
    if (year) year.textContent = String(new Date().getFullYear());
    initializeForms();
    applyPageMetadata();

    const hasDirectory = Boolean(document.getElementById("business-list"));
    const hasDetail = Boolean(document.getElementById("business-detail"));
    const hasFeatured = Boolean(document.getElementById("featured-businesses"));
    if (hasDirectory) initializeDirectory();
    if (hasDetail) initializeBusinessDetail();
    if (hasFeatured) initializeFeatured();

    window.addEventListener("languagechange", function () {
      applyPageMetadata();
      if (hasFeatured) renderFeatured(sampleBusinesses);
      if (hasDirectory) {
        const provinceSelect = document.getElementById("province-filter");
        const categorySelect = document.getElementById("category-filter");
        const citySelect = document.getElementById("city-filter");
        const category = categorySelect ? categorySelect.value : "";
        const city = citySelect ? citySelect.value : "";
        populateCategoryFilter();
        if (categorySelect) categorySelect.value = category;
        if (!directoryState.manifest) return;
        if (provinceSelect) populateProvinceFilter(directoryState.manifest, directoryState.code);
        populateCityFilter(directoryState.records, city);
        if (directoryState.code) renderDirectory(directoryState.records);
        else refreshDirectory();
      }
      if (hasDetail) renderBusinessDetail(detailBusiness ? [detailBusiness] : []);
    });
  });
})();
