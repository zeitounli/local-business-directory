"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const config = JSON.parse(fs.readFileSync(path.join(root, "config.json"), "utf8"));
const businesses = JSON.parse(fs.readFileSync(path.join(root, "data/businesses.json"), "utf8"));
const template = fs.readFileSync(path.join(root, "templates/city-category.html"), "utf8");

function persianYear() {
  return String(config.guideYear).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

const categories = {
  Barbershop: { key: "Barbershop", slug: "barbershops", en: "Barbershops", fa: "آرایشگاه‌ها", faSingular: "آرایشگاه", icon: "✂" },
  "Auto Repair": { key: "Auto Repair", slug: "auto-repair", en: "Auto Repair", fa: "تعمیرگاه‌های خودرو", faSingular: "تعمیرگاه خودرو", icon: "⚙" },
  "Café": { key: "Café", slug: "cafes", en: "Cafes", fa: "کافه‌ها", faSingular: "کافه", icon: "☕" },
  Restaurant: { key: "Restaurant", slug: "restaurants", en: "Restaurants", fa: "رستوران‌ها", faSingular: "رستوران", icon: "🍽" },
  Pharmacy: { key: "Pharmacy", slug: "pharmacies", en: "Pharmacies", fa: "داروخانه‌ها", faSingular: "داروخانه", icon: "💊" },
  Bakery: { key: "Bakery", slug: "bakeries", en: "Bakeries", fa: "نانوایی‌ها", faSingular: "نانوایی", icon: "🥖" },
  Supermarket: { key: "Supermarket", slug: "supermarkets", en: "Supermarkets", fa: "سوپرمارکت‌ها", faSingular: "سوپرمارکت", icon: "🛒" },
  "Gas Station": { key: "Gas Station", slug: "gas-stations", en: "Gas Stations", fa: "پمپ‌های بنزین", faSingular: "پمپ بنزین", icon: "⛽" }
};

const cityContent = {
  Tehran: {
    slug: "tehran", fa: "تهران",
    neighborhoods: ["Valiasr and Saei Park", "Tajrish", "Yousef Abad", "Vanak", "Pasdaran", "Abbas Abad"],
    neighborhoodsFa: ["ولیعصر و پارک ساعی", "تجریش", "یوسف‌آباد", "ونک", "پاسداران", "عباس‌آباد"]
  },
  Isfahan: {
    slug: "isfahan", fa: "اصفهان",
    neighborhoods: ["Jolfa", "Chaharbagh", "Abbas Abad", "Mardavij", "Khaju", "Bozorgmehr"],
    neighborhoodsFa: ["جلفا", "چهارباغ", "عباس‌آباد", "مرداویج", "خواجو", "بزرگمهر"]
  },
  Shiraz: {
    slug: "shiraz", fa: "شیراز",
    neighborhoods: ["Zand Boulevard", "Eram", "Qasr-e Dasht", "Maali Abad", "Anvari", "Vakil Bazaar"],
    neighborhoodsFa: ["بلوار زند", "ارم", "قصردشت", "معالی‌آباد", "انوری", "بازار وکیل"]
  },
  Mashhad: {
    slug: "mashhad", fa: "مشهد",
    neighborhoods: ["Imam Reza", "Ahmadabad", "Vakilabad", "Kouhsangi", "Sajjad", "Tarbiat"],
    neighborhoodsFa: ["امام رضا", "احمدآباد", "وکیل‌آباد", "کوهسنگی", "سجاد", "تربیت"]
  },
  Tabriz: {
    slug: "tabriz", fa: "تبریز",
    neighborhoods: ["Eel Goli", "Valiasr", "Imam Khomeini", "Bagh-e Gol", "Shahnaz", "Azerbaijan"],
    neighborhoodsFa: ["ائل‌گلی", "ولیعصر", "امام خمینی", "باغ گل", "شهناز", "آذربایجان"]
  },
  Karaj: {
    slug: "karaj", fa: "کرج",
    neighborhoods: ["Gohardasht", "Azimiyeh", "Fardis", "Mehrshahr", "Rajaei Shahr", "Kalak"],
    neighborhoodsFa: ["گوهردشت", "عظیمیه", "فردیس", "مهرشهر", "رجایی‌شهر", "کلاک"]
  },
  Ahvaz: {
    slug: "ahvaz", fa: "اهواز",
    neighborhoods: ["Kianpars", "Zeytoon", "Amanieh", "Naderi", "Karmandan", "Padadshahr"],
    neighborhoodsFa: ["کیانپارس", "زیتون", "امانیه", "نادری", "کارمندان", "پادادشهر"]
  },
  Qom: {
    slug: "qom", fa: "قم",
    neighborhoods: ["Haram", "Pardisan", "Safashahr", "Shahid Beheshti", "19 Dey", "Jomhouri"],
    neighborhoodsFa: ["حرم", "پردیسان", "صفاشهر", "شهید بهشتی", "۱۹ دی", "جمهوری"]
  },
  Rasht: {
    slug: "rasht", fa: "رشت",
    neighborhoods: ["Golsar", "Manzariyeh", "Pirsara", "Saqqarisazi", "Sabzeh Meydan", "Chamarsara"],
    neighborhoodsFa: ["گلسار", "منظریه", "پیرسرا", "ثقاری‌سازی", "سبزه‌میدان", "چمارسرا"]
  },
  Yazd: {
    slug: "yazd", fa: "یزد",
    neighborhoods: ["Amir Chakhmaq", "Safaieh", "Fahadan", "Azadshahr", "Kouhpayeh", "Mozafari"],
    neighborhoodsFa: ["امیرچقماق", "صفائیه", "فهادان", "آزادشهر", "کوهپایه", "مظفری"]
  }
};

const priceRanges = {
  Tehran: {
    Barbershop: ["250,000–700,000 toman per visit", "حدود ۲۵۰ تا ۷۰۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,500,000–8,000,000 toman for common service work", "حدود ۱٫۵ تا ۸ میلیون تومان برای خدمات متداول"],
    "Café": ["150,000–500,000 toman per person", "حدود ۱۵۰ تا 500 هزار تومان برای هر نفر"],
    Restaurant: ["300,000–1,200,000 toman per person", "حدود ۳۰۰ هزار تا ۱٫۲ میلیون تومان برای هر نفر"],
    Pharmacy: ["50,000–500,000 toman for common medicines", "حدود ۵۰ تا ۵۰۰ هزار تومان برای داروهای متداول"],
    Bakery: ["20,000–150,000 toman per purchase", "حدود ۲۰ تا ۱۵۰ هزار تومان برای هر خرید"],
    Supermarket: ["200,000–2,000,000 toman per basket", "حدود ۲۰۰ هزار تا ۲ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Isfahan: {
    Barbershop: ["200,000–600,000 toman per visit", "حدود ۲۰۰ تا ۶۰۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,200,000–7,000,000 toman for common service work", "حدود ۱٫۲ تا ۷ میلیون تومان برای خدمات متداول"],
    "Café": ["120,000–420,000 toman per person", "حدود ۱۲۰ تا ۴۲۰ هزار تومان برای هر نفر"],
    Restaurant: ["250,000–950,000 toman per person", "حدود ۲۵۰ تا ۹۵۰ هزار تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Shiraz: {
    Barbershop: ["200,000–600,000 toman per visit", "حدود ۲۰۰ تا ۶۰۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,200,000–7,000,000 toman for common service work", "حدود ۱٫۲ تا ۷ میلیون تومان برای خدمات متداول"],
    "Café": ["120,000–450,000 toman per person", "حدود ۱۲۰ تا ۴۵۰ هزار تومان برای هر نفر"],
    Restaurant: ["250,000–1,000,000 toman per person", "حدود ۲۵۰ هزار تا ۱ میلیون تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Mashhad: {
    Barbershop: ["200,000–600,000 toman per visit", "حدود ۲۰۰ تا ۶۰۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,200,000–7,000,000 toman for common service work", "حدود ۱٫۲ تا ۷ میلیون تومان برای خدمات متداول"],
    "Café": ["120,000–420,000 toman per person", "حدود ۱۲۰ تا ۴۲۰ هزار تومان برای هر نفر"],
    Restaurant: ["250,000–950,000 toman per person", "حدود ۲۵۰ تا ۹۵۰ هزار تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Tabriz: {
    Barbershop: ["180,000–550,000 toman per visit", "حدود ۱۸۰ تا ۵۵۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,100,000–6,500,000 toman for common service work", "حدود ۱٫۱ تا ۶٫۵ میلیون تومان برای خدمات متداول"],
    "Café": ["110,000–400,000 toman per person", "حدود ۱۱۰ تا ۴۰۰ هزار تومان برای هر نفر"],
    Restaurant: ["220,000–900,000 toman per person", "حدود ۲۲۰ تا ۹۰۰ هزار تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Karaj: {
    Barbershop: ["180,000–550,000 toman per visit", "حدود ۱۸۰ تا ۵۵۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,100,000–6,500,000 toman for common service work", "حدود ۱٫۱ تا ۶٫۵ میلیون تومان برای خدمات متداول"],
    "Café": ["110,000–400,000 toman per person", "حدود ۱۱۰ تا ۴۰۰ هزار تومان برای هر نفر"],
    Restaurant: ["220,000–900,000 toman per person", "حدود ۲۲۰ تا ۹۰۰ هزار تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Ahvaz: {
    Barbershop: ["150,000–500,000 toman per visit", "حدود ۱۵۰ تا ۵۰۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,000,000–6,000,000 toman for common service work", "حدود ۱ تا ۶ میلیون تومان برای خدمات متداول"],
    "Café": ["100,000–380,000 toman per person", "حدود ۱۰۰ تا ۳۸۰ هزار تومان برای هر نفر"],
    Restaurant: ["200,000–850,000 toman per person", "حدود ۲۰۰ تا ۸۵۰ هزار تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
};

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function setMetaContent(html, property, content) {
  const pattern = new RegExp('<meta\\b(?=[^>]*\\bproperty="' + property + '")[^>]*>', "i");
  const match = html.match(pattern);
  if (!match) throw new Error("Missing meta property " + property + ".");
  const tag = match[0].replace(/\bcontent="[^"]*"/i, 'content="' + escapeHtml(content) + '"');
  return html.replace(pattern, tag);
}

function applyConfiguredMetadata(relativePath, html) {
  const origin = config.siteUrl.replace(/\/+$/, "");
  const pagePath = relativePath === "index.html" ? "/" : "/" + relativePath;
  const canonicalUrl = origin + pagePath;
  const englishName = escapeHtml(config.siteName.en);
  const persianName = escapeHtml(config.siteName.fa);
  const applyConfiguredName = (value) => value
    .split("Tehran Local").join(englishName)
    .split("تهران محلی").join(persianName);
  html = html.replace(/<meta\b[^>]*>/gi, applyConfiguredName);
  html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, applyConfiguredName);
  html = setMetaContent(html, "og:site_name", config.siteName.en);
  html = setMetaContent(html, "og:url", canonicalUrl);

  const canonicalTag = '<link rel="canonical" href="' + escapeHtml(canonicalUrl) + '">';
  const canonicalPattern = /<link\b(?=[^>]*\brel="canonical")[^>]*>/i;
  if (canonicalPattern.test(html)) {
    return html.replace(canonicalPattern, canonicalTag);
  }
  if (!/<\/head>/i.test(html)) {
    throw new Error("Could not add canonical metadata to " + relativePath + ".");
  }
  return html.replace(/<\/head>/i, "  " + canonicalTag + "\n</head>");
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

function getPageUrl(slug) {
  return config.siteUrl.replace(/\/+$/, "") + "/" + slug + ".html";
}

function getIntro(city, category, language) {
  const places = language === "en"
    ? city.neighborhoods.join(", ")
    : city.neighborhoodsFa.join("، ");
  const range = priceRanges[city.en][category.key][language === "en" ? 0 : 1];
  if (language === "en") {
    return "Choosing the right " + category.en.toLowerCase() + " in " + city.en +
      " starts with comparing location, service details, and availability instead of relying on one headline rating. Around " +
      places + ", visitors will find different mixes of appointment-based shops, destination venues, and convenient neighborhood stops, so a short change of route can affect both time and cost. This " + config.guideYear + " guide groups sample local options to make that first comparison easier. Use the indicative range of " +
      range + " only as an example for planning: it is an editorial estimate, not a current quote, a survey, or a promise from any business. Before setting out, confirm opening hours, exact location, services, and whether advance booking is needed. Ask providers to explain what the quoted price includes, including parts, ingredients, taxes, or minimum charges when relevant. Compare the total value, travel time, and payment terms rather than choosing on price alone. Contact a shortlist directly, check recent details, and make your final choice based on your needs and budget.";
  }
  return "برای انتخاب " + category.fa + " در " + city.fa +
    " بهتر است موقعیت، جزئیات خدمات و زمان دسترسی را کنار هم بسنجید. در محدوده‌های " +
    places + " ترکیبی از کسب‌وکارهای نوبتی، مقصدهای شناخته‌شده و گزینه‌های روزمره محله دیده می‌شود. این راهنمای " + persianYear() + " نمونه‌هایی محلی را کنار هم می‌گذارد تا مقایسه اولیه آسان‌تر شود. بازه تقریبی " +
    range + " را فقط نمونه‌ای برای برنامه‌ریزی در نظر بگیرید: این عدد برآورد توضیحی است، نه قیمت روز، پیمایش بازار یا تعهد هیچ کسب‌وکاری. پیش از حرکت، ساعت کاری، نشانی دقیق، نوع خدمات و نیاز به رزرو را مستقیم بررسی کنید. از ارائه‌دهنده بخواهید اجزای قیمت، از جمله قطعات، مواد اولیه، مالیات یا حداقل هزینه را توضیح دهد. ارزش کلی، زمان رفت‌وآمد و شرایط پرداخت را هم بسنجید و تنها بر اساس ارزان‌ترین گزینه تصمیم نگیرید. چند گزینه را انتخاب کنید، اطلاعات تازه را تلفنی تأیید کنید و در نهایت بر پایه نیاز و بودجه خود تصمیم بگیرید.";
}

function countWords(text) {
  return text.trim().split(/\s+/u).filter(Boolean).length;
}

function makeFaq(city, category, language) {
  const range = priceRanges[city.en][category.key][language === "en" ? 0 : 1];
  if (language === "en") {
    return [
      {
        question: "How can I compare " + category.en.toLowerCase() + " in " + city.en + "?",
        answer: "Compare the service details, neighborhood, availability, and full price. Contact each provider directly because these sample listings are not verified."
      },
      {
        question: "What should I budget for a visit?",
        answer: "This guide shows an illustrative " + config.guideYear + " planning range of " + range + ". It is not a live quote; ask the business for current prices and what is included."
      },
      {
        question: "Are the businesses and ratings verified?",
        answer: "No. The directory entries and ratings are editorial examples prepared for this static demonstration. Verify identity, address, services, and recent customer information independently."
      },
      {
        question: "Should I make an appointment before visiting?",
        answer: "Ask the business about opening hours, appointment requirements, wait times, payment methods, and cancellation terms before you travel."
      }
    ];
  }
  return [
    {
      question: "چطور " + category.fa + " در " + city.fa + " را مقایسه کنم؟",
      answer: "جزئیات خدمات، محله، زمان دسترسی و هزینه کامل را با هم بسنجید. چون این فهرست نمونه و تأییدنشده است، اطلاعات را مستقیم از هر کسب‌وکار بپرسید."
    },
    {
      question: "برای مراجعه چه بودجه‌ای در نظر بگیرم؟",
      answer: "این راهنما بازه نمونه و تقریبی " + persianYear() + " را " + range + " نشان می‌دهد. این رقم قیمت روز نیست؛ هزینه فعلی و موارد شامل‌شده را از کسب‌وکار بپرسید."
    },
    {
      question: "آیا کسب‌وکارها و امتیازها تأیید شده‌اند؟",
      answer: "خیر. اطلاعات و امتیازهای این فهرست نمونه‌های تحریریه برای نمایش ایستا هستند. هویت، نشانی، خدمات و اطلاعات تازه مشتریان را جداگانه بررسی کنید."
    },
    {
      question: "پیش از مراجعه باید نوبت بگیرم؟",
      answer: "پیش از حرکت، ساعت کاری، نیاز به رزرو، زمان انتظار، روش پرداخت و شرایط لغو را از خود کسب‌وکار بپرسید."
    }
  ];
}

function renderFaq(items) {
  return items.map((item) =>
    '<details><summary>' + escapeHtml(item.question) + '</summary><p>' +
    escapeHtml(item.answer) + '</p></details>'
  ).join("\n");
}

function renderCard(business, language, category) {
  const content = business[language];
  const cityName = business.city[language];
  const tags = content.tags.slice(0, 2).map((tag) => '<span class="tag">' + escapeHtml(tag) + '</span>').join("");
  return '<article class="business-card">' +
    '<div class="card-art" aria-hidden="true"><span>' + category.icon + '</span><span class="card-art-city">' + escapeHtml(cityName) + '</span></div>' +
    '<div class="card-content"><div class="card-meta"><span class="category-pill">' + escapeHtml(content.category) + '</span><span class="rating"><span aria-hidden="true">★</span> ' + Number(business.rating).toFixed(1) + '</span></div>' +
    '<h3><a href="business.html?id=' + encodeURIComponent(business.id) + '">' + escapeHtml(content.name) + '</a></h3>' +
    '<p class="card-description">' + escapeHtml(content.description) + '</p><p class="card-address"><span aria-hidden="true">⌖</span> ' + escapeHtml(content.address) + '</p>' +
    '<div class="tag-list">' + tags + '</div><a class="card-link" href="business.html?id=' + encodeURIComponent(business.id) + '">' +
    (language === "fa" ? "مشاهده جزئیات" : "View details") + '<span aria-hidden="true"> →</span></a></div></article>';
}

function renderBusinessCards(group, category) {
  return ['fa', 'en'].map((language) =>
    '<div class="business-grid" data-lang-content="' + language + '"' + (language === "fa" ? " hidden" : "") + '>' +
    group.map((business) => renderCard(business, language, category)).join("\n") + '</div>'
  ).join("\n");
}

function renderBrowseLinks(language, availablePages) {
  const lang = language;
  const cityGroups = Object.entries(cityContent).map(([cityEn, city]) => {
    const cityName = lang === "fa" ? city.fa : cityEn;
    const cats = Object.entries(categories).filter(([, category]) => {
      return availablePages.has(city.slug + "-" + category.slug);
    }).map(([, category]) => {
      const slug = city.slug + "-" + category.slug;
      const label = lang === "fa" ? category.fa : category.en;
      return '<a href="' + slug + '.html">' + escapeHtml(label) + '</a>';
    }).join("");
    if (!cats) return "";
    return '<div><h3>' + escapeHtml(cityName) + '</h3><div class="seo-browse-links">' + cats + '</div></div>';
  }).filter(Boolean).join("");
  return '<section class="seo-browse" data-generated-city-category-links><h2>' +
    (lang === "fa" ? "راهنما بر اساس شهر و دسته‌بندی" : "Browse by city and category") +
    '</h2>' + cityGroups + '</section>';
}

function renderRelatedLinks(city, category, availablePages) {
  const sameCity = Object.entries(categories).filter(([, entry]) =>
    entry.key !== category.key && availablePages.has(city.slug + "-" + entry.slug)
  ).map(([, entry]) =>
    '<a href="' + city.slug + "-" + entry.slug + '.html">' +
    escapeHtml(entry.en) + '</a>'
  ).join("");
  const sameCategory = Object.entries(cityContent).filter(([name, entry]) =>
    name !== city.en && availablePages.has(entry.slug + "-" + category.slug)
  ).map(([, entry]) =>
    '<a href="' + entry.slug + "-" + category.slug + '.html">' +
    escapeHtml(entry.en) + '</a>'
  ).join("");
  const sameCityFa = Object.entries(categories).filter(([, entry]) =>
    entry.key !== category.key && availablePages.has(city.slug + "-" + entry.slug)
  ).map(([, entry]) =>
    '<a href="' + city.slug + "-" + entry.slug + '.html">' + escapeHtml(entry.fa) + '</a>'
  ).join("");
  const sameCategoryFa = Object.entries(cityContent).filter(([name, entry]) =>
    name !== city.en && availablePages.has(entry.slug + "-" + category.slug)
  ).map(([, entry]) =>
    '<a href="' + entry.slug + "-" + category.slug + '.html">' + escapeHtml(entry.fa) + '</a>'
  ).join("");
  return '<div class="seo-links" data-lang-content="en">' + sameCity + sameCategory + '</div>' +
    '<div class="seo-links" data-lang-content="fa" hidden>' + sameCityFa + sameCategoryFa + '</div>';
}

function makeStructuredData(slug, city, category, group, faFaq, enFaq) {
  const pageUrl = getPageUrl(slug);
  const cityDirectoryUrl = config.siteUrl.replace(/\/+$/, "") + "/businesses.html?city=" + encodeURIComponent(city.en);
  const itemList = group.map((business, index) => ({
    "@type": "ListItem",
    "position": index + 1,
    "name": business.en.name,
    "url": config.siteUrl.replace(/\/+$/, "") + "/business.html?id=" + encodeURIComponent(business.id)
  }));
  const makeFaqNode = (language, items) => ({
    "@type": "FAQPage",
    "@id": pageUrl + "#faq-" + language,
    "inLanguage": language,
    "mainEntity": items.map((item) => ({
      "@type": "Question",
      "name": item.question,
      "acceptedAnswer": { "@type": "Answer", "text": item.answer }
    }))
  });
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": pageUrl + "#collection",
        "url": pageUrl,
        "name": category.en + " in " + city.en + " — " + config.guideYear + " Guide",
        "description": category.en + " in " + city.en + ": sample listings, indicative price guidance, FAQs, and local tips for " + config.guideYear + ".",
        "inLanguage": ["fa", "en"],
        "mainEntity": { "@id": pageUrl + "#item-list" }
      },
      {
        "@type": "ItemList",
        "@id": pageUrl + "#item-list",
        "itemListOrder": "https://schema.org/ItemListUnordered",
        "numberOfItems": group.length,
        "itemListElement": itemList
      },
      makeFaqNode("fa", faFaq),
      makeFaqNode("en", enFaq),
      {
        "@type": "BreadcrumbList",
        "@id": pageUrl + "#breadcrumb",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": config.siteUrl.replace(/\/+$/, "") + "/index.html" },
          { "@type": "ListItem", "position": 2, "name": city.en, "item": cityDirectoryUrl },
          { "@type": "ListItem", "position": 3, "name": category.en, "item": pageUrl }
        ]
      }
    ]
  };
}

function buildPage(cityEn, categoryEn, group, availablePages) {
  const city = { en: cityEn, ...cityContent[cityEn] };
  const category = categories[categoryEn];
  const slug = city.slug + "-" + category.slug;
  const pageUrl = getPageUrl(slug);
  const titleEn = "Best " + category.en + " in " + city.en + " — " + config.guideYear + " Guide";
  const titleFa = "بهترین " + category.faSingular + " در " + city.fa + " — راهنمای " + persianYear();
  const descriptionEn = "Compare sample " + category.en.toLowerCase() + " in " + city.en +
    " with neighborhood notes, illustrative " + config.guideYear + " price ranges, local tips, and FAQs.";
  const descriptionFa = "راهنمای نمونه " + category.fa + " در " + city.fa +
    " همراه با نکات محله‌ای، بازه تقریبی قیمت " + persianYear() + " و پاسخ پرسش‌های متداول.";
  const introEn = getIntro(city, category, "en");
  const introFa = getIntro(city, category, "fa");
  for (const [language, intro] of [["en", introEn], ["fa", introFa]]) {
    const count = countWords(intro);
    if (count < 120 || count > 180) {
      throw new Error(slug + " " + language + " intro has " + count + " words; expected 120–180.");
    }
  }
  const faFaq = makeFaq(city, category, "fa");
  const enFaq = makeFaq(city, category, "en");
  const breadcrumb = ['en', 'fa'].map((language) => {
    const cityName = language === "fa" ? city.fa : city.en;
    const categoryName = language === "fa" ? category.fa : category.en;
    return '<ol class="seo-links" data-lang-content="' + language + '"' + (language === "fa" ? " hidden" : "") + '>' +
      '<li><a href="index.html">' + (language === "fa" ? "خانه" : "Home") + '</a></li>' +
      '<li><a href="businesses.html?city=' + encodeURIComponent(city.en) + '">' + escapeHtml(cityName) + '</a></li>' +
      '<li aria-current="page">' + escapeHtml(categoryName) + '</li></ol>';
  }).join("");
  const hreflangTags = [
    '<link rel="alternate" hreflang="fa" href="' + escapeHtml(pageUrl + "?lang=fa") + '">',
    '<link rel="alternate" hreflang="en" href="' + escapeHtml(pageUrl + "?lang=en") + '">',
    '<link rel="alternate" hreflang="x-default" href="' + escapeHtml(pageUrl) + '">'
  ].join("\n  ");
  const data = {
    META_DESCRIPTION: escapeHtml(descriptionEn),
    META_TITLE: escapeHtml(titleEn),
    GUIDE_YEAR: String(config.guideYear),
    GUIDE_YEAR_FA: persianYear(),
    SITE_NAME_EN: escapeHtml(config.siteName.en),
    SITE_NAME_FA: escapeHtml(config.siteName.fa),
    CANONICAL_URL: escapeHtml(pageUrl),
    HREFLANG_TAGS: hreflangTags,
    EYEBROW: escapeHtml(city.en.toUpperCase() + " · " + category.en.toUpperCase()),
    H1_EN: escapeHtml(titleEn),
    H1_FA: escapeHtml(titleFa),
    INTRO_EN: escapeHtml(introEn),
    INTRO_FA: escapeHtml(introFa),
    CITY_EN: escapeHtml(city.en),
    CITY_FA: escapeHtml(city.fa),
    CATEGORY_FA: escapeHtml(category.fa),
    BREADCRUMB_HTML: breadcrumb,
    BUSINESS_CARDS: renderBusinessCards(group, category),
    FAQ_EN: renderFaq(enFaq),
    FAQ_FA: renderFaq(faFaq),
    RELATED_LINKS: renderRelatedLinks(city, category, availablePages),
    LANGUAGE_DATA: safeJson({
      en: { title: titleEn, description: descriptionEn },
      fa: { title: titleFa, description: descriptionFa }
    }),
    STRUCTURED_DATA: safeJson(makeStructuredData(slug, city, category, group, faFaq, enFaq))
  };
  return template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, key) => {
    if (!(key in data)) throw new Error("Missing template value: " + key);
    return data[key];
  });
}

function injectBrowseLinks(filePath, anchor, availablePages) {
  const file = path.join(root, filePath);
  let html = fs.readFileSync(file, "utf8");
  const block = '<!-- CITY_CATEGORY_LINKS_START -->\n' +
    '<div data-lang-content="fa">' + renderBrowseLinks("fa", availablePages) + '</div>' +
    '<div data-lang-content="en" hidden>' + renderBrowseLinks("en", availablePages) + '</div>\n<!-- CITY_CATEGORY_LINKS_END -->';
  const markers = /<!-- CITY_CATEGORY_LINKS_START -->[\s\S]*?<!-- CITY_CATEGORY_LINKS_END -->/;
  if (markers.test(html)) {
    html = html.replace(markers, block);
  } else if (html.includes(anchor)) {
    html = html.replace(anchor, block + "\n    " + anchor);
  } else {
    throw new Error("Could not find insertion point in " + filePath);
  }
  return html;
}

function buildSitemap(pageSlugs) {
  const origin = config.siteUrl.replace(/\/+$/, "");
  const staticPaths = [
    "/", "/businesses.html", "/business.html",
    ...businesses.map((business) => "/business.html?id=" + encodeURIComponent(business.id)),
    "/advertise.html", "/about.html", "/contact.html"
  ];
  const uniquePaths = Array.from(new Set(staticPaths));
  const ordinaryEntries = uniquePaths.map((entry) =>
    "  <url><loc>" + escapeXml(origin + entry) + "</loc></url>"
  );
  const generatedEntries = pageSlugs.map((slug) => {
    const url = getPageUrl(slug);
    return [
      "  <url>",
      "    <loc>" + escapeXml(url) + "</loc>",
      '    <xhtml:link rel="alternate" hreflang="fa" href="' + escapeXml(url + "?lang=fa") + '"/>',
      '    <xhtml:link rel="alternate" hreflang="en" href="' + escapeXml(url + "?lang=en") + '"/>',
      '    <xhtml:link rel="alternate" hreflang="x-default" href="' + escapeXml(url) + '"/>',
      "  </url>"
    ].join("\n");
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    ordinaryEntries.concat(generatedEntries).join("\n") + "\n</urlset>\n";
}

function escapeXml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function main() {
  if (!config || typeof config.siteUrl !== "string" || !config.siteUrl.trim()) {
    throw new Error("config.json must define a siteUrl.");
  }
  if (!Number.isInteger(config.guideYear) || config.guideYear < 2000) {
    throw new Error("config.json must define a valid guideYear.");
  }
  if (!Array.isArray(businesses) || businesses.length < 12) {
    throw new Error("Directory data must contain at least 12 businesses.");
  }
  const ids = new Set();
  const groups = new Map();
  const skippedCategories = new Map();
  let skippedForCity = 0;
  let skippedForPriceGuide = 0;
  let eligibleCount = 0;
  for (const business of businesses) {
    if (!business.id || !business.city || !business.city.en || !business.city.fa) {
      throw new Error("Each business must include a valid id and bilingual city.");
    }
    if (ids.has(business.id)) throw new Error("Duplicate business ID: " + business.id);
    ids.add(business.id);
    const cityName = business.city.en;
    const categoryName = business.en && business.en.category;
    if (!cityContent[cityName]) {
      skippedForCity += 1;
      continue;
    }
    if (!categoryName || !categories[categoryName]) {
      const label = categoryName || "(missing category)";
      skippedCategories.set(label, (skippedCategories.get(label) || 0) + 1);
      continue;
    }
    const cityPrices = priceRanges[cityName];
    if (!cityPrices || !cityPrices[categoryName]) {
      skippedForPriceGuide += 1;
      continue;
    }
    if (typeof business.phone !== "string" || !Number.isFinite(Number(business.rating)) ||
        !business.en || !business.fa) {
      throw new Error("Each business must include the bilingual listing schema and a supported category.");
    }
    for (const language of ["fa", "en"]) {
      const content = business[language];
      if (!content.name || !content.category || !content.address || !content.description || !Array.isArray(content.tags)) {
        throw new Error("Business " + business.id + " is missing required " + language + " fields.");
      }
    }
    eligibleCount += 1;
    const key = cityName + "\n" + categoryName;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(business);
  }
  const groupKeys = Array.from(groups.keys());
  const cities = Array.from(new Set(groupKeys.map((key) => key.split("\n")[0])));
  const categoryNames = Array.from(new Set(groupKeys.map((key) => key.split("\n")[1])));
  if (cities.length < 3) throw new Error("Directory data must cover at least three cities.");
  if (categoryNames.length < 4) throw new Error("Directory data must cover at least four categories.");

  const pageSlugs = [];
  for (const city of cities) {
    if (!cityContent[city]) throw new Error("Add city labels and neighborhoods for " + city + " to the generator.");
    for (const category of categoryNames) {
      const group = groups.get(city + "\n" + category);
      if (!group || !group.length) continue;
      const slug = cityContent[city].slug + "-" + categories[category].slug;
      pageSlugs.push(slug);
    }
  }

  const availablePages = new Set(pageSlugs);
  const outputs = new Map();
  for (const city of cities) {
    for (const category of categoryNames) {
      const group = groups.get(city + "\n" + category);
      if (!group || !group.length) continue;
      const slug = cityContent[city].slug + "-" + categories[category].slug;
      outputs.set(slug + ".html", buildPage(city, category, group, availablePages));
    }
  }

  outputs.set("index.html", injectBrowseLinks("index.html", '<section class="cta-band">', availablePages));
  outputs.set("businesses.html", injectBrowseLinks("businesses.html", '<form class="filter-bar" id="directory-filters" role="search">', availablePages));
  outputs.set("sitemap.xml", buildSitemap(pageSlugs));
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
    const html = outputs.has(entry.name)
      ? outputs.get(entry.name)
      : fs.readFileSync(path.join(root, entry.name), "utf8");
    outputs.set(entry.name, applyConfiguredMetadata(entry.name, html));
  }
  const unknownArguments = process.argv.slice(2).filter((argument) => argument !== "--check");
  if (unknownArguments.length) {
    throw new Error("Unsupported option: " + unknownArguments.join(" "));
  }
  if (process.argv.includes("--check")) {
    const stale = Array.from(outputs.entries()).filter(([relativePath, expected]) => {
      const file = path.join(root, relativePath);
      return !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== expected;
    }).map(([relativePath]) => relativePath);
    if (stale.length) {
      throw new Error("Generated files are out of date: " + stale.join(", ") + ". Run node scripts/generate-seo-pages.js.");
    }
    console.log("Verified " + outputs.size + " generated outputs are up to date without writing files.");
    return;
  }

  outputs.forEach((content, relativePath) => {
    fs.writeFileSync(path.join(root, relativePath), content);
  });
  const skippedCategoryList = Array.from(skippedCategories.entries()).sort((a, b) => b[1] - a[1]);
  const skippedTotal = skippedForCity + skippedForPriceGuide +
    skippedCategoryList.reduce((sum, entry) => sum + entry[1], 0);
  console.log("Generated " + pageSlugs.length + " city×category pages from " +
    eligibleCount + " of " + businesses.length + " businesses across " + cities.length + " cities and " +
    categoryNames.length + " categories with guide support.");
  if (skippedTotal) {
    console.log("Skipped " + skippedTotal + " businesses without guide support: " +
      skippedCategoryList.reduce((sum, entry) => sum + entry[1], 0) + " in " +
      skippedCategoryList.length + " unsupported categories (" +
      skippedCategoryList.slice(0, 15).map(([name, count]) => name + ": " + count).join(", ") +
      (skippedCategoryList.length > 15 ? ", …" : "") + "), " +
      skippedForCity + " in cities without guide content, " +
      skippedForPriceGuide + " without a price guide for their city and category.");
  }
  console.log(pageSlugs.map((slug) => slug + ".html").join("\n"));
}

main();
