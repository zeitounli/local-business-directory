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

  function renderDirectory(businesses) {
    const host = document.getElementById("business-list");
    if (!host) return;
    const language = I18N.getLanguage();
    const term = normalized(document.getElementById("directory-search").value);
    const category = document.getElementById("category-filter").value;
    const city = document.getElementById("city-filter").value;
    const filtered = businesses.filter(function (business) {
      const content = localized(business, language);
      const searchable = [
        business.en.name, business.en.category, business.en.address, business.en.description,
        (business.en.tags || []).join(" "), business.fa.name, business.fa.category,
        business.fa.address, business.fa.description, (business.fa.tags || []).join(" "),
        business.city.en, business.city.fa
      ].join(" ");
      return (!term || normalized(searchable).includes(term)) &&
        (!category || business.en.category === category) &&
        (!city || business.city.en === city) && Boolean(content.name);
    });
    host.innerHTML = filtered.map(function (business) {
      return makeCard(business, language);
    }).join("");
    const empty = document.getElementById("business-empty");
    if (empty) empty.hidden = filtered.length > 0;
    const count = document.getElementById("results-count");
    if (count) {
      const countValue = new Intl.NumberFormat(language === "fa" ? "fa-IR" : "en").format(filtered.length);
      count.textContent = I18N.t("resultCount").replace("{count}", countValue);
    }
  }

  function populateFilters(businesses, initializeFromUrl) {
    const categorySelect = document.getElementById("category-filter");
    const citySelect = document.getElementById("city-filter");
    if (!categorySelect || !citySelect) return;
    const currentCategory = categorySelect.value;
    const currentCity = citySelect.value;
    const categories = Array.from(new Set(businesses.map(function (business) { return business.en.category; }))).sort();
    const cities = Array.from(new Set(businesses.map(function (business) { return business.city.en; }))).sort();
    const params = new URLSearchParams(window.location.search);
    const selectedCategory = params.get("category");
    const selectedCity = params.get("city");
    categorySelect.innerHTML = '<option value="">' + escapeHtml(I18N.t("allCategories")) + '</option>' +
      categories.map(function (category) {
        const key = categoryKeys[category];
        return '<option value="' + escapeHtml(category) + '">' + escapeHtml(key ? I18N.t(key) : category) + '</option>';
      }).join("");
    citySelect.innerHTML = '<option value="">' + escapeHtml(I18N.t("allCities")) + '</option>' +
      cities.map(function (city) {
        const business = businesses.find(function (entry) { return entry.city.en === city; });
        return '<option value="' + escapeHtml(city) + '">' + escapeHtml(localized(business.city, I18N.getLanguage())) + '</option>';
      }).join("");
    if (categories.includes(currentCategory)) categorySelect.value = currentCategory;
    else if (categories.includes(selectedCategory)) categorySelect.value = selectedCategory;
    if (cities.includes(currentCity)) citySelect.value = currentCity;
    else if (cities.includes(selectedCity)) citySelect.value = selectedCity;
    if (initializeFromUrl) {
      const query = params.get("q");
      if (query) document.getElementById("directory-search").value = query;
    }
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
      '<a class="button button-outline button-full" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(content.address + ", " + city) + '">' + escapeHtml(I18N.t("directions")) + '</a></aside></div>';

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

    fetch("data/businesses.json")
      .then(function (response) {
        if (!response.ok) throw new Error("Directory data request failed with status " + response.status);
        return response.json();
      })
      .then(function (businesses) {
        if (!Array.isArray(businesses)) throw new Error("Directory data must be an array");
        window.businessDirectory = businesses;
        renderFeatured(businesses);
        populateFilters(businesses, true);
        renderDirectory(businesses);
        renderBusinessDetail(businesses);

        const filterForm = document.getElementById("directory-filters");
        if (filterForm) {
          filterForm.addEventListener("submit", function (event) {
            event.preventDefault();
            const params = new URLSearchParams();
            const q = document.getElementById("directory-search").value.trim();
            const category = document.getElementById("category-filter").value;
            const city = document.getElementById("city-filter").value;
            if (q) params.set("q", q);
            if (category) params.set("category", category);
            if (city) params.set("city", city);
            const query = params.toString();
            history.replaceState(null, "", window.location.pathname + (query ? "?" + query : ""));
            renderDirectory(businesses);
          });
          filterForm.addEventListener("input", function () { renderDirectory(businesses); });
          filterForm.addEventListener("change", function () { renderDirectory(businesses); });
        }
        window.addEventListener("languagechange", function () {
          applyPageMetadata();
          renderFeatured(businesses);
          populateFilters(businesses, false);
          renderDirectory(businesses);
          renderBusinessDetail(businesses);
        });
      })
      .catch(function (error) {
        console.error("Unable to initialize the business directory:", error);
        showLoadError();
      });
  });
})();
