(function () {
  "use strict";

  const pageKeys = {
    home: ["metaHomeTitle", "metaHomeDescription"],
    businesses: ["metaBusinessesTitle", "metaBusinessesDescription"],
    business: ["metaBusinessTitle", "metaBusinessDescription"],
    advertise: ["metaAdvertiseTitle", "metaAdvertiseDescription"],
    about: ["metaAboutTitle", "metaAboutDescription"],
    contact: ["metaContactTitle", "metaContactDescription"],
    notFound: ["meta404Title", "meta404Description"]
  };
  const baseUrl = "https://zeitounli.github.io/local-business-directory/";
  const page = document.body.dataset.page || "home";

  function update() {
    const [titleKey, descriptionKey] = pageKeys[page] || pageKeys.home;
    const business = document.querySelector("[data-business-detail]");
    const title = page === "business" && business?.dataset.seoTitle
      ? business.dataset.seoTitle
      : I18N.t(titleKey);
    const description = page === "business" && business?.dataset.seoDescription
      ? business.dataset.seoDescription
      : I18N.t(descriptionKey);
    document.title = title;
    document.querySelector('meta[name="description"]').content = description;
    document.querySelector('meta[property="og:title"]').content = title;
    document.querySelector('meta[property="og:description"]').content = description;
    document.querySelector('meta[name="twitter:title"]').content = title;
    document.querySelector('meta[name="twitter:description"]').content = description;

    const params = new URLSearchParams(window.location.search);
    params.delete("lang");
    const query = page === "business" && params.size ? `?${params}` : "";
    const path = page === "home" ? "" : `${page === "notFound" ? "404" : page}.html`;
    const canonical = `${baseUrl}${path}${query}`;
    document.querySelector('link[rel="canonical"]').href = canonical;
    document.querySelector('meta[property="og:url"]').content = canonical;
    document.querySelector('meta[property="og:locale"]').content = I18N.getLanguage() === "fa" ? "fa_IR" : "en_US";
    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((link) => {
      const language = link.hreflang;
      link.href = language === "x-default"
        ? canonical
        : `${canonical}${query ? "&" : "?"}lang=${language}`;
    });

    const languageTag = I18N.getLanguage() === "fa" ? "fa-IR" : "en";
    const structuredData = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "@id": `${baseUrl}#website`,
          name: I18N.t("siteName"),
          url: baseUrl,
          inLanguage: languageTag
        },
        {
          "@type": page === "businesses" ? "CollectionPage" : "WebPage",
          "@id": `${canonical}#webpage`,
          name: title,
          url: canonical,
          description,
          inLanguage: languageTag,
          isPartOf: { "@id": `${baseUrl}#website` }
        }
      ]
    };
    let script = document.getElementById("structured-data");
    if (!script) {
      script = document.createElement("script");
      script.id = "structured-data";
      script.type = "application/ld+json";
      document.head.append(script);
    }
    script.textContent = JSON.stringify(structuredData);
  }

  document.addEventListener("languagechange", update);
  document.addEventListener("businessseochange", update);
  update();
})();
