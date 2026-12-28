/**
 * smart-search.js
 * جستجوی هوشمند برای دایرکتوری کسب‌وکارها
 * - Autocomplete با پیشنهاد دسته‌بندی
 * - جستجو در نام، دسته، آدرس، توضیحات، تگ‌ها
 * - رتبه‌بندی نتایج (بهترین تطابق اول)
 * - پشتیبانی از کلمات کلیدی دسته‌ها
 */
(function () {
  "use strict";

  // داده‌های دسته‌بندی (از data/categories.json بارگذاری می‌شود)
  let categoriesData = null;
  let categoriesList = []; // [{id, fa, en, keywords, group}]

  // ایندکس جستجو
  let searchIndex = []; // [{ref, haystack, nameFa, nameEn, category, cityFa, cityEn}]

  // کش نتایج اخیر
  let lastQuery = "";
  let lastResults = [];

  // === بارگذاری دسته‌بندی‌ها ===
  async function loadCategories() {
    try {
      const res = await fetch("data/categories.json", { cache: "force-cache" });
      if (!res.ok) throw new Error("Failed to load categories");
      categoriesData = await res.json();
      categoriesList = [];
      if (categoriesData && Array.isArray(categoriesData.groups)) {
        categoriesData.groups.forEach(group => {
          if (Array.isArray(group.categories)) {
            group.categories.forEach(cat => {
              categoriesList.push({
                id: cat.id,
                fa: cat.fa,
                en: cat.en,
                keywords: Array.isArray(cat.keywords) ? cat.keywords : [],
                groupId: group.id,
                groupFa: group.fa,
                groupEn: group.en,
                groupIcon: group.icon
              });
            });
          }
        });
      }
      return categoriesList;
    } catch (e) {
      console.warn("[smart-search] loadCategories failed:", e);
      return [];
    }
  }

  // === ساخت ایندکس ===
  function buildIndex(businesses) {
    searchIndex = businesses.map(b => {
      const fa = b.fa || {};
      const en = b.en || {};
      const nameFa = fa.name || en.name || "";
      const nameEn = en.name || "";
      const catFa = fa.category || en.category || "";
      const catEn = en.category || "";
      const cityFa = b.city?.fa || "";
      const cityEn = b.city?.en || "";
      const haystack = [
        nameFa, nameEn, catFa, catEn,
        fa.address, en.address,
        fa.description, en.description,
        ...(fa.tags || []), ...(en.tags || []),
        cityFa, cityEn, b.phone
      ].filter(Boolean).join(" ").toLowerCase();
      return {
        ref: b,
        haystack,
        nameFa,
        nameEn,
        category: catFa || catEn,
        cityFa,
        cityEn
      };
    });
  }

  // === جستجوی دسته‌بندی ===
  function searchCategories(query) {
    if (!query || query.length < 1) return [];
    const q = query.toLowerCase().trim();
    if (q.length < 2) return [];

    const results = [];
    categoriesList.forEach(cat => {
      let score = 0;
      const faLower = (cat.fa || "").toLowerCase();
      const enLower = (cat.en || "").toLowerCase();
      const keywordsLower = cat.keywords.map(k => k.toLowerCase());

      // تطابق دقیق نام
      if (faLower === q || enLower === q) score += 100;
      // شروع با عبارت
      if (faLower.startsWith(q) || enLower.startsWith(q)) score += 50;
      // شامل عبارت
      if (faLower.includes(q) || enLower.includes(q)) score += 20;
      // کلمات کلیدی
      keywordsLower.forEach(kw => {
        if (kw === q) score += 80;
        else if (kw.startsWith(q)) score += 40;
        else if (kw.includes(q)) score += 15;
      });

      if (score > 0) {
        results.push({ cat, score });
      }
    });

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, 8).map(r => r.cat);
  }

  // === جستجوی کسب‌وکارها ===
  function searchBusinesses(query) {
    if (!query || query.length < 1) return searchIndex.map(s => s.ref);
    const q = query.toLowerCase().trim();
    if (q.length < 2) return searchIndex.map(s => s.ref);

    const tokens = q.split(/\s+/).filter(Boolean);
    const results = [];

    searchIndex.forEach(item => {
      let score = 0;
      const h = item.haystack;

      // همه‌ی کلمات باید در haystack باشند
      let allMatch = true;
      tokens.forEach(tok => {
        if (!h.includes(tok)) allMatch = false;
      });
      if (!allMatch) return;

      // رتبه‌بندی
      const nameFaLower = item.nameFa.toLowerCase();
      const nameEnLower = item.nameEn.toLowerCase();
      const catLower = item.category.toLowerCase();

      // تطابق دقیق نام
      if (nameFaLower === q || nameEnLower === q) score += 100;
      // شروع نام
      if (nameFaLower.startsWith(q) || nameEnLower.startsWith(q)) score += 50;
      // شامل نام
      if (nameFaLower.includes(q) || nameEnLower.includes(q)) score += 30;
      // تطابق دسته
      if (catLower === q) score += 40;
      if (catLower.includes(q)) score += 10;
      // طول haystack (کوتاه‌تر = بهتر)
      score += Math.max(0, 10 - Math.floor(h.length / 50));

      results.push({ ref: item.ref, score });
    });

    results.sort((a, b) => b.score - a.score);
    return results.map(r => r.ref);
  }

  // === جستجوی ترکیبی ===
  function smartSearch(query, options = {}) {
    const limit = options.limit || 10;
    const includeCategories = options.includeCategories !== false;

    if (query === lastQuery && lastResults.length > 0) {
      return lastResults;
    }

    const businesses = searchBusinesses(query);
    const categories = includeCategories ? searchCategories(query) : [];

    const result = {
      query: query.trim(),
      businesses: businesses.slice(0, limit),
      categories: categories.slice(0, 5),
      totalBusinesses: businesses.length,
      totalCategories: categories.length
    };

    lastQuery = query;
    lastResults = [result];

    return [result];
  }

  // === بارگذاری + راه‌اندازی ===
  async function init(businesses) {
    if (!categoriesList.length) {
      await loadCategories();
    }
    buildIndex(businesses);
  }

  // === API عمومی ===
  window.SmartSearch = {
    init,
    search: smartSearch,
    searchBusinesses,
    searchCategories,
    getCategories: () => categoriesList,
    getCategoriesData: () => categoriesData,
    isReady: () => categoriesList.length > 0 && searchIndex.length > 0
  };
})();
