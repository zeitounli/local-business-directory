(function () {
  "use strict";

  const page = document.body.dataset.page || "home";
  const categories = {
    cafe: { fa: "کافه", en: "Cafe" },
    salon: { fa: "آرایشگاه", en: "Hair salon" },
    auto: { fa: "مکانیکی", en: "Auto repair" },
    restaurant: { fa: "رستوران", en: "Restaurant" }
  };
  const categoryIds = {
    کافه: "cafe",
    cafe: "cafe",
    آرایشگاه: "salon",
    barbershop: "salon",
    "hair salon": "salon",
    مکانیکی: "auto",
    "auto repair": "auto",
    رستوران: "restaurant",
    restaurant: "restaurant"
  };

  let businesses = [];
  let dataReady = Promise.resolve();

  if (page === "home" || page === "businesses" || page === "business") {
    dataReady = fetch("data/businesses.json")
      .then((response) => {
        if (!response.ok) throw new Error(`Unable to load business listings (${response.status})`);
        return response.json();
      })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error("Business listings must be an array");
        businesses = data;
        renderPage();
        document.dispatchEvent(new CustomEvent("businessesloaded"));
      })
      .catch((error) => {
        console.error(error);
        const target = document.querySelector("[data-business-grid], [data-business-detail]");
        if (target) target.setAttribute("data-load-error", "true");
      });
  }

  function lang() {
    return I18N.getLanguage();
  }

  function safe(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function categoryId(business) {
    return categoryIds[business[lang()].category.toLowerCase()] || "cafe";
  }

  function card(business) {
    const info = business[lang()];
    const rating = I18N.t("ratingAccessible", { rating: business.rating.toFixed(1) });
    return `
      <article class="business-card">
        <div class="card-art card-art--${categoryId(business)}" aria-hidden="true">
          <span class="card-art__symbol">${categoryId(business) === "cafe" ? "☕" : categoryId(business) === "salon" ? "✂" : categoryId(business) === "auto" ? "⚙" : "♨"}</span>
          <span class="sample-badge">${safe(I18N.t("sampleBadge"))}</span>
        </div>
        <div class="business-card__body">
          <div class="business-card__topline">
            <span class="business-card__category">${safe(info.category)}</span>
            <span class="rating" aria-label="${safe(rating)}"><span aria-hidden="true">★</span> ${business.rating.toFixed(1)}</span>
          </div>
          <h3><a href="business.html?id=${encodeURIComponent(business.id)}">${safe(info.name)}</a></h3>
          <p class="business-card__address">${safe(info.address)}</p>
          <p class="business-card__description">${safe(info.description)}</p>
          <a class="text-link" href="business.html?id=${encodeURIComponent(business.id)}">${safe(I18N.t("detailsLink"))}<span aria-hidden="true"> →</span></a>
        </div>
      </article>`;
  }

  function renderCards(container, items) {
    container.innerHTML = items.map(card).join("");
  }

  function renderHome() {
    const grid = document.querySelector("[data-featured-grid]");
    if (grid) renderCards(grid, businesses.slice(0, 3));
  }

  function renderDirectory() {
    const grid = document.querySelector("[data-business-grid]");
    if (!grid) return;
    const category = document.getElementById("category-filter")?.value || "";
    const city = document.getElementById("city-filter")?.value.trim().toLocaleLowerCase() || "";
    const term = document.getElementById("directory-search")?.value.trim().toLocaleLowerCase() || "";
    const results = businesses.filter((business) => {
      const info = business[lang()];
      const normalized = `${info.name} ${info.category} ${info.address} ${info.description} ${info.tags.join(" ")} ${business.city[lang()]}`
        .toLocaleLowerCase();
      const cityMatch = !city || [business.city[lang()], business.city[lang() === "fa" ? "en" : "fa"]]
        .some((name) => name.toLocaleLowerCase().includes(city));
      return (!category || categoryId(business) === category) && cityMatch && (!term || normalized.includes(term));
    });
    renderCards(grid, results);
    document.querySelector("[data-result-count]").textContent = I18N.t("resultCount", { count: results.length });
    document.querySelector("[data-empty-state]").hidden = results.length > 0;
    grid.hidden = results.length === 0;
  }

  function renderDetail() {
    const root = document.querySelector("[data-business-detail]");
    if (!root) return;
    const business = businesses.find((item) => item.id === new URLSearchParams(window.location.search).get("id"));
    if (!business) {
      root.innerHTML = `<div class="empty-state"><span class="eyebrow">${safe(I18N.t("directoryEyebrow"))}</span><h1>${safe(I18N.t("detailMissingTitle"))}</h1><p>${safe(I18N.t("detailMissingText"))}</p><a class="button button--primary" href="businesses.html">${safe(I18N.t("viewAll"))}</a></div>`;
      root.dataset.seoTitle = `${I18N.t("detailMissingTitle")} | ${I18N.t("siteName")}`;
      root.dataset.seoDescription = I18N.t("detailMissingText");
      document.dispatchEvent(new CustomEvent("businessseochange"));
      return;
    }
    const info = business[lang()];
    const art = categoryId(business);
    root.innerHTML = `
      <a class="back-link" href="businesses.html">← ${safe(I18N.t("detailBack"))}</a>
      <article class="detail-card">
        <div class="detail-art card-art--${art}" aria-hidden="true"><span class="detail-art__symbol">${art === "cafe" ? "☕" : art === "salon" ? "✂" : art === "auto" ? "⚙" : "♨"}</span><span class="sample-badge">${safe(I18N.t("sampleBadge"))}</span></div>
        <div class="detail-content">
          <div class="business-card__topline"><span class="business-card__category">${safe(info.category)}</span><span class="rating" aria-label="${safe(I18N.t("ratingAccessible", { rating: business.rating.toFixed(1) }))}"><span aria-hidden="true">★</span> ${business.rating.toFixed(1)} <span class="rating__caption">${safe(I18N.t("ratingLabel"))}</span></span></div>
          <h1>${safe(info.name)}</h1>
          <p class="detail-description">${safe(info.description)}</p>
          <dl class="detail-list">
            <div><dt>${safe(I18N.t("detailAddressLabel"))}</dt><dd>${safe(info.address)}</dd></div>
            <div><dt>${safe(I18N.t("cityLabel"))}</dt><dd>${safe(business.city[lang()])}</dd></div>
            <div><dt>${safe(I18N.t("detailPhoneLabel"))}</dt><dd><a href="tel:${safe(business.phone)}" dir="ltr">${safe(business.phone)}</a></dd></div>
          </dl>
          <h2>${safe(I18N.t("detailTagsLabel"))}</h2>
          <ul class="tag-list">${info.tags.map((tag) => `<li>${safe(tag)}</li>`).join("")}</ul>
          <a class="button button--primary" href="tel:${safe(business.phone)}">${safe(I18N.t("callButton"))}</a>
        </div>
      </article>`;
    document.title = `${info.name} | ${I18N.t("siteName")}`;
    document.querySelector('meta[name="description"]').content = info.description;
    document.querySelector('meta[property="og:title"]').content = document.title;
    document.querySelector('meta[property="og:description"]').content = info.description;
    root.dataset.seoTitle = document.title;
    root.dataset.seoDescription = info.description;
    document.dispatchEvent(new CustomEvent("businessseochange"));
  }

  function renderPage() {
    if (page === "home") renderHome();
    if (page === "businesses") renderDirectory();
    if (page === "business") renderDetail();
  }

  function submitMailForm(form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const values = new FormData(form);
      const isAdvertise = form.dataset.form === "advertise";
      const subject = isAdvertise ? `Business listing inquiry: ${values.get("business")}` : `Website message: ${values.get("subject")}`;
      const body = Array.from(values.entries()).map(([key, value]) => `${key}: ${value}`).join("\n");
      const recipient = document.body.dataset.contactEmail || "hello@example.com";
      const link = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      const notice = form.querySelector("[data-form-notice]");
      if (notice) {
        notice.hidden = false;
        notice.textContent = I18N.t("mailClientNotice");
      }
      window.location.href = link;
    });
  }

  document.querySelectorAll("[data-form]").forEach(submitMailForm);
  document.querySelectorAll("[data-category-link]").forEach((link) => {
    link.addEventListener("click", () => {
      localStorage.setItem("local-showcase-category", link.dataset.categoryLink);
    });
  });

  const directoryForm = document.querySelector("[data-directory-form]");
  if (directoryForm) {
    directoryForm.addEventListener("submit", (event) => {
      event.preventDefault();
      renderDirectory();
    });
    directoryForm.addEventListener("input", renderDirectory);
    document.getElementById("category-filter").addEventListener("change", renderDirectory);
    document.getElementById("city-filter").addEventListener("input", renderDirectory);
  }

  const homeSearch = document.querySelector("[data-home-search]");
  if (homeSearch) {
    homeSearch.addEventListener("submit", (event) => {
      event.preventDefault();
      const params = new URLSearchParams();
      const term = document.getElementById("home-search").value.trim();
      const city = document.getElementById("home-city").value.trim();
      if (term) params.set("q", term);
      if (city) params.set("city", city);
      const query = params.toString();
      window.location.href = `businesses.html${query ? `?${query}` : ""}`;
    });
  }

  function syncLanguage() {
    if (page === "home") renderHome();
    if (page === "businesses") renderDirectory();
    if (page === "business") renderDetail();
  }

  document.addEventListener("languagechange", syncLanguage);
  dataReady.then(() => {
    if (page === "businesses") {
      const params = new URLSearchParams(window.location.search);
      document.getElementById("directory-search").value = params.get("q") || "";
      document.getElementById("city-filter").value = params.get("city") || "";
      const savedCategory = localStorage.getItem("local-showcase-category");
      if (savedCategory && categories[savedCategory]) document.getElementById("category-filter").value = savedCategory;
      renderDirectory();
    }
  });
})();
