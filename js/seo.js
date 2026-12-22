(function () {
  "use strict";

  function setMeta(selector, content) {
    let element = document.querySelector(selector);
    if (!element) {
      element = document.createElement("meta");
      if (selector.indexOf('property=') !== -1) element.setAttribute("property", selector.match(/property="([^"]+)"/)[1]);
      else element.setAttribute("name", selector.match(/name="([^"]+)"/)[1]);
      document.head.appendChild(element);
    }
    element.setAttribute("content", content);
  }

  function setPage(options) {
    document.title = options.title;
    setMeta('meta[name="description"]', options.description);
    setMeta('meta[property="og:title"]', options.title);
    setMeta('meta[property="og:description"]', options.description);
    setMeta('meta[property="og:type"]', options.type || "website");
    setMeta('meta[property="og:url"]', window.location.href);
    setMeta('meta[property="og:site_name"]', window.siteConfig && window.siteConfig.siteName || "Tehran Local");
    setMeta('meta[name="twitter:card"]', "summary");
    setMeta('meta[name="twitter:title"]', options.title);
    setMeta('meta[name="twitter:description"]', options.description);

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = window.location.href;

    let structuredData = document.getElementById("structured-data");
    if (options.structuredData) {
      if (!structuredData) {
        structuredData = document.createElement("script");
        structuredData.id = "structured-data";
        structuredData.type = "application/ld+json";
        document.head.appendChild(structuredData);
      }
      structuredData.textContent = JSON.stringify(options.structuredData);
    } else if (structuredData) {
      structuredData.remove();
    }
  }

  window.SEO = { setPage: setPage };
})();
