(function () {
  "use strict";

  function setCanonical() {
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    const configUrl = window.CONFIG && window.CONFIG.siteUrl;
    const params = new URLSearchParams(window.location.search);
    params.delete("lang");
    if (configUrl) {
      let pagePath = window.location.pathname;
      try {
        const configuredPath = new URL(configUrl).pathname.replace(/\/$/, "");
        if (configuredPath && pagePath.indexOf(configuredPath) === 0) {
          pagePath = pagePath.slice(configuredPath.length);
        }
      } catch (error) {
        // Use the relative page path when siteUrl is not a valid URL.
      }
      canonical.href = configUrl.replace(/\/$/, "") +
        (pagePath.startsWith("/") ? pagePath : "/" + pagePath) +
        (params.size ? "?" + params.toString() : "");
    } else {
      canonical.href = window.location.origin + window.location.pathname +
        (params.size ? "?" + params.toString() : "");
    }
    setMeta('meta[property="og:url"]', canonical.href);
  }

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
    const config = window.CONFIG || {};
    const configuredName = config.siteName;
    const siteName = typeof configuredName === "string"
      ? configuredName
      : configuredName && (configuredName[document.documentElement.lang] || configuredName.en);
    document.title = options.title;
    setMeta('meta[name="description"]', options.description);
    setMeta('meta[property="og:title"]', options.title);
    setMeta('meta[property="og:description"]', options.description);
    setMeta('meta[property="og:type"]', options.type || "website");
    setMeta('meta[property="og:url"]', window.location.href);
    setMeta('meta[property="og:site_name"]', siteName || "Local Directory");
    setMeta('meta[name="twitter:card"]', "summary");
    setMeta('meta[name="twitter:title"]', options.title);
    setMeta('meta[name="twitter:description"]', options.description);

    setCanonical();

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

  /* Plausible Analytics (privacy-friendly, no cookies) */
  function loadPlausible() {
    if (document.querySelector('script[data-domain]')) return;
    const script = document.createElement("script");
    script.defer = true;
    script.setAttribute("data-domain", "zeitounli.github.io");
    script.src = "https://plausible.io/js/script.js";
    document.head.appendChild(script);
  }

  loadPlausible();

  window.SEO = { setPage: setPage, setCanonical: setCanonical };
})();
