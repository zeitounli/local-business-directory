#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const TEMPLATE_PATH = path.join(ROOT, "templates", "city-category.html");
const DATA_PATH = path.join(ROOT, "data", "businesses.json");
const SITEMAP_PATH = path.join(ROOT, "sitemap.xml");
const SITE_BASE = "https://zeitounli.github.io/local-business-directory/";
const SEO_YEAR = 2026;
const LANGUAGES = ["en", "fa"];

const CITIES = {
  tehran: {
    en: "Tehran",
    fa: "تهران",
    places: {
      en: "Valiasr Avenue, Saei Park, Haft-e Tir, Karim Khan, and Enghelab",
      fa: "خیابان ولیعصر، پارک ساعی، میدان هفت‌تیر، کریم‌خان و خیابان انقلاب"
    },
    introduction: {
      en: "Tehran spans distinct districts, so a nearby address can matter as much as the service. These sample listings point to Valiasr Avenue, Saei Park, Haft-e Tir, Karim Khan, and Enghelab. Traffic and hours vary by neighborhood; confirm the exact street and availability before setting out. This guide is a starting point, not a complete survey or verified ranking.",
      fa: "تهران محله‌های متفاوت و گسترده‌ای دارد و نزدیک بودن نشانی گاهی به‌اندازه خود خدمت اهمیت پیدا می‌کند. فهرست‌های نمونه به ولیعصر، پارک ساعی، هفت‌تیر، کریم‌خان و انقلاب اشاره دارند. ترافیک و ساعت فعالیت در محله‌ها تغییر می‌کند؛ پیش از حرکت نشانی دقیق و امکان پذیرش را تأیید کنید. این راهنما نقطه شروع است، نه بررسی کامل شهر یا رتبه‌بندی تأییدشده."
    }
  },
  isfahan: {
    en: "Isfahan",
    fa: "اصفهان",
    places: {
      en: "Chaharbagh Abbasi, Naqsh-e Jahan Square, Si-o-se-pol, and Bozorgmehr",
      fa: "چهارباغ عباسی، میدان نقش جهان، سی‌وسه‌پل و خیابان بزرگمهر"
    },
    introduction: {
      en: "Isfahan’s historic center and newer districts each have a different rhythm, so plan the route between them. Sample addresses here refer to Chaharbagh Abbasi, Naqsh-e Jahan Square, Si-o-se-pol, and Bozorgmehr. Check the street address, opening times, and appointment needs before traveling. These entries are sample leads, not a complete city survey, official endorsement, or guarantee of opening.",
      fa: "مرکز تاریخی اصفهان و محله‌های جدیدتر حال‌وهوای متفاوتی دارند؛ مسیر مراجعه را از پیش برنامه‌ریزی کنید. نشانی‌های نمونه به چهارباغ عباسی، میدان نقش جهان، سی‌وسه‌پل و بزرگمهر اشاره دارند. پیش از حرکت نشانی خیابان، ساعت فعالیت و نیاز به نوبت را بررسی کنید. این موارد نمونه‌هایی برای شروع هستند، نه فهرست کامل شهر، تأیید رسمی یا تضمین باز بودن."
    }
  },
  shiraz: {
    en: "Shiraz",
    fa: "شیراز",
    places: {
      en: "Hafezieh, Jahan Nama Garden, Zand Boulevard, Chamran Boulevard, and Afif-Abad",
      fa: "حافظیه، باغ جهان‌نما، بلوار زند، بلوار چمران و عفیف‌آباد"
    },
    introduction: {
      en: "Shiraz has leafy boulevards, historic gardens, and neighborhoods with distinct daily routines. Sample addresses here refer to Hafezieh, Jahan Nama Garden, Zand and Chamran boulevards, and Afif-Abad. Confirm the exact address, opening hours, and availability directly, as schedules can change on busy days and holidays. These entries are a starting shortlist, not a complete inventory or verified recommendation.",
      fa: "شیراز بلوارهای سرسبز، باغ‌های تاریخی و محله‌هایی با رفت‌وآمد روزانه متفاوت دارد. نشانی‌های نمونه به حافظیه، باغ جهان‌نما، بلوارهای زند و چمران و عفیف‌آباد اشاره می‌کنند. نشانی دقیق، ساعت فعالیت و امکان پذیرش را مستقیم بررسی کنید؛ برنامه کاری در روزهای شلوغ و تعطیلات ممکن است تغییر کند. این فهرست نقطه شروع است، نه پوشش کامل شهر یا پیشنهاد تأییدشده."
    }
  }
};

const CATEGORIES = {
  cafe: {
    slugs: ["cafe", "cafes"],
    en: "cafe",
    enPlural: "cafes",
    fa: "کافه",
    faPlural: "کافه‌ها",
    service: {
      en: "Cafes suit different occasions, from a quick takeaway to breakfast or a longer conversation. Compare listing tags with your needs, then check the current menu, seating, and opening hours. Ask whether extras such as alternative milk or table service cost more, since options vary by venue.",
      fa: "کافه‌ها برای موقعیت‌های متفاوتی مناسب‌اند؛ از قهوه بیرون‌بر تا صبحانه یا گفت‌وگویی طولانی. برچسب‌های هر فهرست را با نیاز خود بسنجید و منوی روز، فضای نشستن و ساعت فعالیت را بررسی کنید. درباره هزینه افزودنی‌ها یا سرویس میز بپرسید، چون گزینه‌ها و قیمت‌ها در هر مجموعه متفاوت‌اند."
    },
    priceAnswer: {
      en: "Cafe prices depend on the drink, size, beans, food, and any add-ons. Check the venue’s current menu and ask whether service or extras cost more; compare the same order across cafes instead of relying on an outdated average.",
      fa: "هزینه کافه به نوع و اندازه نوشیدنی، دانه قهوه، خوراک و افزودنی‌ها بستگی دارد. منوی روز را بررسی کنید و درباره هزینه سرویس یا موارد اضافه بپرسید؛ سفارش مشابه را مقایسه کنید و به میانگین قدیمی اتکا نکنید."
    }
  },
  barbershop: {
    slugs: ["barber", "barbershop", "salon"],
    slug: "barbershops",
    en: "barbershop",
    enPlural: "barbershops",
    fa: "آرایشگاه",
    faPlural: "آرایشگاه‌ها",
    service: {
      en: "Barbershops vary in haircuts, beard grooming, and styling, so check the exact services before booking. A brief consultation can clarify the style and time needed. Ask for the current price, whether an appointment is recommended, and if the cost changes by stylist or service.",
      fa: "خدمات آرایشگاه‌ها از کوتاهی تا اصلاح ریش و حالت‌دهی متفاوت است؛ خدمت دقیق را پیش از نوبت بررسی کنید. گفت‌وگوی کوتاه مدل دلخواه و زمان را روشن می‌کند. قیمت روز، نیاز به نوبت و تفاوت هزینه بر اساس آرایشگر یا نوع خدمت را بپرسید."
    },
    priceAnswer: {
      en: "Barbershop prices vary by haircut, beard service, stylist, and any additional styling. Ask for the price of the exact service before booking and confirm whether consultation or wash-and-style options are included.",
      fa: "هزینه آرایشگاه بر اساس کوتاهی، اصلاح ریش، آرایشگر و خدمات تکمیلی تغییر می‌کند. پیش از نوبت قیمت خدمت دقیق را بپرسید و روشن کنید که مشاوره، شست‌وشو یا حالت‌دهی در آن لحاظ شده است یا نه."
    }
  },
  auto: {
    slugs: ["auto", "auto-repair", "mechanic"],
    en: "auto repair",
    enPlural: "auto repair shops",
    fa: "مکانیکی",
    faPlural: "تعمیرگاه‌های خودرو",
    service: {
      en: "Repair shops vary in the vehicles and work they handle, from routine maintenance to diagnostics. Describe the issue and ask about experience with your vehicle. Request an estimate that separates inspection, labor, and parts before approving repairs; availability and repair time affect cost. Confirm workshop hours directly.",
      fa: "تعمیرگاه‌ها در نوع خودرو و خدمات، از سرویس دوره‌ای تا عیب‌یابی، تفاوت دارند. مشکل را شرح دهید و درباره تجربه تعمیرکار با خودروی خود بپرسید. پیش از تأیید تعمیر، برآورد جداگانه بررسی، اجرت و قطعات بخواهید؛ موجودی و زمان کار بر هزینه اثر می‌گذارد. ساعت را مستقیم تأیید کنید."
    },
    priceAnswer: {
      en: "There is no single useful average for auto repair: the fault, vehicle, parts, and labor all affect the bill. Request a written, itemized estimate for inspection, labor, and parts before authorizing work.",
      fa: "برای تعمیر خودرو یک میانگین ثابت و قابل اتکا وجود ندارد؛ نوع ایراد، خودرو، قطعه و اجرت در هزینه اثر دارند. پیش از تأیید کار، برآورد کتبی و جداگانه بررسی، اجرت و قطعات بخواهید."
    }
  },
  restaurant: {
    slugs: ["restaurant", "restaurants"],
    en: "restaurant",
    enPlural: "restaurants",
    fa: "رستوران",
    faPlural: "رستوران‌ها",
    service: {
      en: "Menus, portion sizes, and dining arrangements change, so check today’s menu with the venue. If you have dietary needs, ask about ingredients and preparation instead of relying on a category label. Compare current menu prices and any delivery, service, or reservation terms before ordering or traveling.",
      fa: "منو، اندازه پرس و شرایط پذیرایی تغییر می‌کند؛ منوی روز را از مجموعه بپرسید. اگر محدودیت غذایی دارید، درباره ترکیبات و روش آماده‌سازی سؤال کنید و تنها به عنوان دسته‌بندی اکتفا نکنید. قیمت روز و شرایط ارسال، سرویس یا رزرو را پیش از سفارش یا حرکت مقایسه کنید."
    },
    priceAnswer: {
      en: "Restaurant totals depend on the dishes, portion sizes, and service or delivery fees. Review the current menu for the items you plan to order and ask about any extra charges before booking or placing an order.",
      fa: "هزینه رستوران به غذا، اندازه پرس و هزینه سرویس یا ارسال بستگی دارد. منوی روز را برای سفارش موردنظر بررسی کنید و پیش از رزرو یا سفارش درباره هزینه‌های اضافه بپرسید."
    }
  }
};

const COMBINATION_NOTES = {
  "tehran-cafe": {
    en: "For this Tehran cafe shortlist, compare the Valiasr and Karim Khan addresses by the route you already travel; the listing tags distinguish coffee, breakfast, and light-bite options.",
    fa: "در این فهرست کافه‌های تهران، نشانی‌های ولیعصر و کریم‌خان را با مسیر روزانه خود بسنجید؛ برچسب‌ها گزینه‌های قهوه، صبحانه و خوراک سبک را از هم جدا می‌کنند."
  },
  "tehran-barbershop": {
    en: "This Tehran barbershop selection includes addresses around Yousef Abad and Haft-e Tir. Check each listing for haircut or grooming details and call to confirm a suitable time.",
    fa: "این انتخاب آرایشگاه‌های تهران نشانی‌هایی در محدوده یوسف‌آباد و هفت‌تیر دارد. جزئیات کوتاهی یا اصلاح را در هر فهرست ببینید و برای هماهنگی زمان تماس بگیرید."
  },
  "tehran-auto": {
    en: "The Tehran auto listings point to Shariati and Motahari. Share your car model and symptoms when asking about availability, and compare written estimates before approving repairs.",
    fa: "نشانی تعمیرگاه‌های این صفحه در تهران به محدوده شریعتی و مطهری می‌رسد. هنگام پرس‌وجو مدل خودرو و نشانه‌های مشکل را بگویید و پیش از تعمیر، برآورد کتبی را مقایسه کنید."
  },
  "tehran-restaurant": {
    en: "The Tehran restaurant examples cover Keshavarz Boulevard and Enghelab Street. Check the daily menu and opening hours before choosing between a sit-down meal and a quick lunch.",
    fa: "نمونه‌های رستوران تهران در این صفحه به بلوار کشاورز و خیابان انقلاب اشاره دارند. پیش از انتخاب غذای حضوری یا ناهار سریع، منوی روز و ساعت فعالیت را بررسی کنید."
  },
  "isfahan-cafe": {
    en: "The Isfahan cafe address places one sample close to the Chaharbagh walking route. Compare the listed drink and seating details, then confirm whether the venue is busy at your planned time.",
    fa: "یکی از نشانی‌های نمونه کافه در اصفهان نزدیک مسیر پیاده‌روی چهارباغ است. جزئیات نوشیدنی و فضای نشستن را مقایسه کنید و شلوغی مجموعه را برای ساعت موردنظر بپرسید."
  },
  "isfahan-barbershop": {
    en: "This Isfahan barbershop entry is near Amadgah and Naqsh-e Jahan Square. Ask which services are available that day and whether you should reserve before visiting.",
    fa: "فهرست نمونه آرایشگاه اصفهان در این صفحه نزدیک آمادگاه و میدان نقش جهان است. خدمات قابل ارائه در همان روز و نیاز به رزرو پیش از مراجعه را بپرسید."
  },
  "isfahan-auto": {
    en: "The Isfahan repair listing is near Bozorgmehr Street and bridge. Explain the fault before traveling and request a parts-and-labor estimate so you can plan the repair with fewer surprises.",
    fa: "نشانی تعمیرگاه نمونه اصفهان نزدیک خیابان و پل بزرگمهر است. پیش از حرکت ایراد خودرو را توضیح دهید و برآورد جداگانه قطعات و اجرت بخواهید تا تعمیر را بهتر برنامه‌ریزی کنید."
  },
  "isfahan-restaurant": {
    en: "The Isfahan restaurant example is on the east side of Naqsh-e Jahan Square. Verify the current menu and any seating or reservation arrangements before planning a meal around a visit.",
    fa: "نمونه رستوران اصفهان در ضلع شرقی میدان نقش جهان قرار دارد. پیش از برنامه‌ریزی غذا در کنار بازدید، منوی فعلی و شرایط نشستن یا رزرو را بررسی کنید."
  },
  "shiraz-cafe": {
    en: "The Shiraz cafe example is near Hafezieh and Jahan Nama Garden. Its listed coffee, tea, and pastry tags can help narrow the choice; confirm the menu and hours before your walk.",
    fa: "نمونه کافه شیراز نزدیک حافظیه و باغ جهان‌نماست. برچسب‌های قهوه، چای و شیرینی برای محدودکردن انتخاب کمک می‌کنند؛ پیش از پیاده‌روی منو و ساعت را تأیید کنید."
  },
  "shiraz-barbershop": {
    en: "This Shiraz barbershop example is near Zand Boulevard and Arg of Karim Khan. Ask about the exact service and current price, and check whether walk-ins are accepted.",
    fa: "نمونه آرایشگاه شیراز در محدوده بلوار زند و ارگ کریم‌خان است. درباره خدمت دقیق و قیمت روز بپرسید و بررسی کنید که مراجعه بدون نوبت پذیرفته می‌شود یا نه."
  },
  "shiraz-auto": {
    en: "The Shiraz auto-service example is near Chamran Boulevard and Ali Ibn Hamzeh Bridge. Contact the shop with your vehicle details and ask about labor, parts, and inspection fees separately.",
    fa: "نمونه خدمات خودرو در شیراز نزدیک بلوار چمران و پل علی‌بن‌حمزه است. مشخصات خودرو را تلفنی بگویید و هزینه اجرت، قطعه و بررسی اولیه را جداگانه بپرسید."
  },
  "shiraz-restaurant": {
    en: "The Shiraz restaurant sample points to Afif-Abad and its garden. Call to confirm the day’s Iranian dishes, current prices, and whether a table booking is useful at your chosen time.",
    fa: "نمونه رستوران شیراز به محدوده عفیف‌آباد و باغ آن اشاره دارد. برای آگاهی از غذاهای ایرانی روز، قیمت فعلی و نیاز به رزرو در ساعت انتخابی تماس بگیرید."
  }
};

const TEXT = {
  en: {
    siteName: "Local Showcase", skip: "Skip to main content", navLabel: "Main navigation",
    home: "Home", businesses: "Businesses", about: "About", contact: "Contact",
    advertise: "List your business", language: "Language", breadcrumb: "Breadcrumb",
    eyebrow: "Neighborhood guide", sampleNote: "Demo listings: names, ratings, contact details, and addresses are illustrative. Verify details with each business.",
    listEyebrow: "Local directory", listTitle: "Businesses in this guide",
    faqEyebrow: "Helpful answers", faqTitle: "Frequently asked questions",
    relatedEyebrow: "Explore nearby", relatedTitle: "Related local guides",
    ctaEyebrow: "For local owners", ctaTitle: "Run a business in this neighborhood?",
    ctaText: "Share your business details and help nearby customers discover you.",
    ctaButton: "List your business", tagline: "Find the good businesses around your neighborhood.",
    footerExplore: "Explore", legal: "© 2026 Local Showcase. All rights reserved.",
    empty: "There are no directory listings for this combination yet.",
    listing: (count) => `${count} ${count === 1 ? "listing" : "listings"}`,
    questions: (city, category, plural) => [
      [`How do I choose a good ${category} in ${city}?`, "Compare the services and tags shown on each listing, check whether its address and hours suit your plans, and contact the business with any specific questions. The directory is a starting point; it does not independently rank or verify these sample listings."],
      [`What is the average price for ${category} services in ${city}?`, ""],
      [`Which neighborhoods have ${plural} in ${city}?`, (addresses) => `The example listings are located at ${addresses.join("; ")}. Check each full street address to compare distance and route, and confirm the location directly before visiting.`],
      [`Do I need to book or call ahead before visiting ${plural} in ${city}?`, "Availability varies by business and time of day. Call the listed number to ask whether walk-ins are welcome, whether a reservation is needed, and how long the service or wait may take."],
      [`Are these among the best ${plural} in ${city}?`, "These are illustrative directory entries included to demonstrate the site, not a verified best-of list. Check current information and independent customer feedback before making a decision."]
    ],
    meta: (category, city) => `Explore ${category} in ${city} for ${SEO_YEAR}. Compare local listings, addresses, ratings, and services, then contact each business to confirm current hours and prices.`,
    intro: (cityText, categoryText, comboText) => `${cityText} ${categoryText} ${comboText} Prices and availability are not fixed: request a current quote, confirm what is included, and compare equivalent services before deciding. Ratings and contact details shown here are demonstration data, so verify them directly with each provider.`
  },
  fa: {
    siteName: "ویترین محلی", skip: "رفتن به محتوای اصلی", navLabel: "ناوبری اصلی",
    home: "خانه", businesses: "مشاغل", about: "درباره ما", contact: "تماس",
    advertise: "ثبت کسب‌وکار", language: "زبان", breadcrumb: "مسیر صفحه",
    eyebrow: "راهنمای محلی", sampleNote: "فهرست نمایشی است؛ نام‌ها، امتیازها، راه‌های تماس و نشانی‌ها نمونه هستند. اطلاعات را از هر کسب‌وکار تأیید کنید.",
    listEyebrow: "فهرست محلی", listTitle: "کسب‌وکارهای این راهنما",
    faqEyebrow: "پاسخ‌های کاربردی", faqTitle: "پرسش‌های پرتکرار",
    relatedEyebrow: "محله‌های دیگر", relatedTitle: "راهنماهای محلی مرتبط",
    ctaEyebrow: "ویژه صاحبان کسب‌وکار", ctaTitle: "در این محله کسب‌وکار دارید؟",
    ctaText: "اطلاعات کسب‌وکارتان را بفرستید تا مشتری‌های اطراف راحت‌تر پیدایتان کنند.",
    ctaButton: "ثبت کسب‌وکار", tagline: "کسب‌وکارهای خوب محله‌ات را پیدا کن.",
    footerExplore: "کاوش", legal: "© ۲۰۲۶ ویترین محلی. همه حقوق محفوظ است.",
    empty: "هنوز فهرستی برای این ترکیب در راهنمای محلی ثبت نشده است.",
    listing: (count) => `${count} فهرست`,
    questions: (city, category, plural) => [
      [`چطور یک ${category} خوب در ${city} انتخاب کنم؟`, "خدمات و برچسب‌های هر فهرست را مقایسه کنید و ببینید نشانی و ساعت فعالیت با برنامه شما سازگار است یا نه. درباره جزئیات موردنیاز مستقیم سؤال کنید. این فهرست نقطه شروع جست‌وجو است و رتبه‌بندی یا تأیید مستقل کسب‌وکارها محسوب نمی‌شود."],
      [`هزینه معمول خدمات ${category} در ${city} چقدر است؟`, ""],
      [`در کدام محله‌های ${city} می‌توان ${plural} پیدا کرد؟`, (addresses) => `نشانی‌های نمونه این صفحه عبارت‌اند از: ${addresses.join("؛ ")}. برای سنجش فاصله و مسیر، نشانی کامل هر فهرست را بررسی کنید و پیش از مراجعه محل را مستقیم تأیید کنید.`],
      [`پیش از مراجعه به ${plural} در ${city} باید تماس بگیرم یا نوبت بگیرم؟`, "زمان پذیرش به کسب‌وکار و ساعت مراجعه بستگی دارد. با شماره درج‌شده تماس بگیرید و درباره مراجعه بدون نوبت، رزرو و زمان انتظار سؤال کنید."],
      [`آیا این‌ها از ${plural} برتر در ${city} هستند؟`, "این موارد نمونه‌هایی برای نمایش سایت هستند، نه فهرست بهترین‌ها با بررسی مستقل. پیش از تصمیم، اطلاعات فعلی و نظرهای مشتریان در منابع مستقل را بررسی کنید."]
    ],
    meta: (category, city) => `راهنمای ${SEO_YEAR} برای ${category} در ${city}؛ فهرست نمونه‌ها، نشانی، امتیاز و خدمات را ببینید و ساعت و قیمت روز را مستقیم تأیید کنید.`,
    intro: (cityText, categoryText, comboText) => `${cityText} ${categoryText} ${comboText} هزینه و زمان پذیرش ثابت نیست؛ پیش از تصمیم قیمت روز را بپرسید، موارد داخل هزینه را روشن کنید و خدمات هم‌سطح را مقایسه کنید. امتیازها و اطلاعات تماس این صفحه نمایشی هستند و باید مستقیم از هر مجموعه تأیید شوند.`
  }
};

function fail(message) {
  console.error(`SEO page generation failed: ${message}`);
  process.exit(1);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function escapeJsonForHtml(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function normalize(value) {
  return String(value).trim().toLocaleLowerCase();
}

function getCategoryId(business) {
  const value = normalize(business.en.category);
  return Object.keys(CATEGORIES).find((id) =>
    CATEGORIES[id].slugs.includes(value) ||
    normalize(CATEGORIES[id].en) === value ||
    normalize(CATEGORIES[id].enPlural) === value ||
    CATEGORIES[id].fa === business.fa.category ||
    CATEGORIES[id].faPlural === business.fa.category
  );
}

function getCityId(business) {
  return Object.keys(CITIES).find((id) =>
    normalize(CITIES[id].en) === normalize(business.city.en) ||
    CITIES[id].fa === business.city.fa
  );
}

function wordCount(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function pageSlug(cityId, categoryId, language) {
  const base = `${cityId}-${CATEGORIES[categoryId].slug || CATEGORIES[categoryId].slugs[1]}.html`;
  return language === "fa" ? base.replace(/\.html$/, "-fa.html") : base;
}

function absoluteUrl(file) {
  return new URL(file, SITE_BASE).href;
}

function cardMarkup(business, language) {
  const categoryId = getCategoryId(business);
  const categoryClass = categoryId === "barbershop" ? "salon" : categoryId;
  const info = business[language];
  const detail = `business.html?id=${encodeURIComponent(business.id)}`;
  const tags = info.tags.map((tag) => `<li>${escapeHtml(tag)}</li>`).join("");
  const ratingLabel = language === "fa" ? `امتیاز ${business.rating.toFixed(1)} از ۵` : `Rated ${business.rating.toFixed(1)} out of 5`;
  const detailsLabel = language === "fa" ? "مشاهده جزئیات" : "View details";
  const sampleLabel = language === "fa" ? "نمونه نمایشی" : "Demo listing";
  const art = categoryClass === "cafe" ? "☕" : categoryClass === "salon" ? "✂" : categoryClass === "auto" ? "⚙" : "♨";
  return `<article class="business-card">
    <div class="card-art card-art--${categoryClass}" aria-hidden="true"><span class="card-art__symbol">${art}</span><span class="sample-badge">${sampleLabel}</span></div>
    <div class="business-card__body">
      <div class="business-card__topline"><span class="business-card__category">${escapeHtml(info.category)}</span><span class="rating" aria-label="${ratingLabel}"><span aria-hidden="true">★</span> ${business.rating.toFixed(1)}</span></div>
      <h3><a href="${detail}">${escapeHtml(info.name)}</a></h3>
      <p class="business-card__address">${escapeHtml(info.address)}</p>
      <p class="business-card__description">${escapeHtml(info.description)}</p>
      <ul class="tag-list programmatic-tags">${tags}</ul>
      <a class="text-link" href="${detail}">${detailsLabel}<span aria-hidden="true"> →</span></a>
    </div>
  </article>`;
}

function faqMarkup(entries) {
  return entries.map(([question, answer]) =>
    `<details class="faq-item"><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`
  ).join("\n");
}

function introFor(cityId, categoryId, language) {
  const locale = TEXT[language];
  const city = CITIES[cityId];
  const category = CATEGORIES[categoryId];
  const combination = COMBINATION_NOTES[`${cityId}-${categoryId}`];
  const intro = locale.intro(city.introduction[language], category.service[language], combination[language]);
  const count = wordCount(intro);
  if (count < 120 || count > 180) {
    fail(`${language} introduction for ${cityId}-${categoryId} has ${count} whitespace-separated words; expected 120–180`);
  }
  return intro;
}

function faqData(cityId, categoryId, language, businesses) {
  const city = CITIES[cityId];
  const category = CATEGORIES[categoryId];
  const cityName = city[language];
  const categoryName = language === "fa" ? category.fa : category.en;
  const pluralName = language === "fa" ? category.faPlural : category.enPlural;
  const addresses = businesses.map((business) => business[language].address);
  return TEXT[language].questions(cityName, categoryName, pluralName).map(([question, answer], index) => [
    question,
    index === 1
      ? category.priceAnswer[language]
      : typeof answer === "function" ? answer(addresses) : answer
  ]);
}

function relatedMarkup(cityId, categoryId, language, combinations) {
  const links = combinations.filter(([otherCity, otherCategory]) =>
    otherCity !== cityId && otherCategory === categoryId ||
    otherCity === cityId && otherCategory !== categoryId
  );
  const labels = language === "fa"
    ? (otherCity, otherCategory) => `${CATEGORIES[otherCategory].faPlural} در ${CITIES[otherCity].fa}`
    : (otherCity, otherCategory) => `${CATEGORIES[otherCategory].enPlural} in ${CITIES[otherCity].en}`;
  return links.map(([otherCity, otherCategory]) =>
    `<a class="related-card" href="${pageSlug(otherCity, otherCategory, language)}"><span>${escapeHtml(labels(otherCity, otherCategory))}</span><span aria-hidden="true">→</span></a>`
  ).join("\n");
}

function structuredDataFor({ cityId, categoryId, language, pageUrl, title, description, businesses, faqs }) {
  const city = CITIES[cityId];
  const category = CATEGORIES[categoryId];
  const faqEntity = {
    "@type": "FAQPage",
    "@id": `${pageUrl}#faq`,
    mainEntity: faqs.map(([question, answer]) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer }
    }))
  };
  const breadcrumb = {
    "@type": "BreadcrumbList",
    "@id": `${pageUrl}#breadcrumb`,
    itemListElement: [
      { "@type": "ListItem", position: 1, name: language === "fa" ? "خانه" : "Home", item: SITE_BASE },
      { "@type": "ListItem", position: 2, name: city[language], item: `${SITE_BASE}businesses.html?city=${encodeURIComponent(city[language])}` },
      { "@type": "ListItem", position: 3, name: language === "fa" ? category.faPlural : category.enPlural, item: pageUrl }
    ]
  };
  const itemList = {
    "@type": "ItemList",
    "@id": `${pageUrl}#businesses`,
    numberOfItems: businesses.length,
    itemListElement: businesses.map((business, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "LocalBusiness",
        "@id": absoluteUrl(`business.html?id=${encodeURIComponent(business.id)}`),
        name: business[language].name,
        url: absoluteUrl(`business.html?id=${encodeURIComponent(business.id)}`),
        telephone: business.phone,
        address: {
          "@type": "PostalAddress",
          streetAddress: business[language].address,
          addressLocality: city[language],
          addressCountry: "IR"
        },
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: business.rating,
          bestRating: 5,
          ratingCount: 1
        }
      }
    }))
  };
  const collectionPage = {
    "@type": "CollectionPage",
    "@id": `${pageUrl}#page`,
    url: pageUrl,
    name: title,
    description,
    inLanguage: language === "fa" ? "fa-IR" : "en",
    breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
    mainEntity: { "@id": `${pageUrl}#businesses` }
  };
  return {
    "@context": "https://schema.org",
    "@graph": [collectionPage, itemList, faqEntity, breadcrumb]
  };
}

function renderPage(template, context) {
  const placeholders = Object.keys(context);
  const rendered = template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (marker, name) => {
    if (!Object.prototype.hasOwnProperty.call(context, name)) fail(`template placeholder ${marker} was not provided`);
    return context[name];
  });
  const unresolved = rendered.match(/\{\{[A-Z0-9_]+\}\}/);
  if (unresolved) fail(`unresolved template placeholder ${unresolved[0]}`);
  for (const key of placeholders) {
    if (rendered.includes(`{{${key}}}`)) fail(`unresolved template placeholder {{${key}}}`);
  }
  return rendered;
}

function discoveryMarkup(language, combinations) {
  const locale = TEXT[language];
  const items = combinations.map(([cityId, categoryId]) => {
    const label = language === "fa"
      ? `${CATEGORIES[categoryId].faPlural} در ${CITIES[cityId].fa}`
      : `${CATEGORIES[categoryId].enPlural} in ${CITIES[cityId].en}`;
    return `<a class="seo-discovery-link" href="${pageSlug(cityId, categoryId, language)}">${escapeHtml(label)}<span aria-hidden="true"> →</span></a>`;
  }).join("\n");
  return `<section class="seo-discovery seo-discovery--${language}" aria-labelledby="seo-discovery-${language}">
    <div class="container"><h2 id="seo-discovery-${language}">${language === "fa" ? "راهنماهای محلی شهرها و دسته‌بندی‌ها" : "Explore city and category guides"}</h2>
      <p>${language === "fa" ? "کسب‌وکارها را در شهرهای مختلف و دسته‌های پرکاربرد پیدا کنید." : "Browse local businesses by city and popular category."}</p>
      <nav class="seo-discovery-links" aria-label="${locale.relatedTitle}">${items}</nav>
    </div>
  </section>`;
}

function updateDiscoverySection(file, combinations) {
  const filepath = path.join(ROOT, file);
  const original = fs.readFileSync(filepath, "utf8");
  const start = "<!-- SEO-PAGES:START -->";
  const end = "<!-- SEO-PAGES:END -->";
  const content = `${start}\n${discoveryMarkup("fa", combinations)}\n${discoveryMarkup("en", combinations)}\n${end}`;
  let updated;
  const startAt = original.indexOf(start);
  const endAt = original.indexOf(end);
  if (startAt >= 0 && endAt >= startAt) {
    updated = `${original.slice(0, startAt)}${content}${original.slice(endAt + end.length)}`;
  } else {
    const mainClose = original.lastIndexOf("</main>");
    if (mainClose < 0) fail(`could not find </main> in ${file}`);
    updated = `${original.slice(0, mainClose)}${content}\n  ${original.slice(mainClose)}`;
  }
  fs.writeFileSync(filepath, updated);
}

function writeSitemap(combinations, businesses) {
  const fixedPages = [
    ["", "weekly", "1.0"],
    ["businesses.html", "weekly", "0.9"],
    ["about.html", "monthly", "0.5"],
    ["advertise.html", "monthly", "0.7"],
    ["contact.html", "yearly", "0.4"]
  ];
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
  ];
  for (const [file, changefreq, priority] of fixedPages) {
    lines.push(`  <url><loc>${escapeHtml(absoluteUrl(file))}</loc><changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`);
  }
  for (const business of businesses) {
    const file = `business.html?id=${encodeURIComponent(business.id)}`;
    lines.push(`  <url><loc>${escapeHtml(absoluteUrl(file))}</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>`);
  }
  for (const [cityId, categoryId] of combinations) {
    const enFile = pageSlug(cityId, categoryId, "en");
    const faFile = pageSlug(cityId, categoryId, "fa");
    for (const language of LANGUAGES) {
      const file = language === "fa" ? faFile : enFile;
      lines.push(`  <url><loc>${escapeHtml(absoluteUrl(file))}</loc><changefreq>weekly</changefreq><priority>0.8</priority><xhtml:link rel="alternate" hreflang="en" href="${escapeHtml(absoluteUrl(enFile))}"/><xhtml:link rel="alternate" hreflang="fa" href="${escapeHtml(absoluteUrl(faFile))}"/><xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(absoluteUrl(enFile))}"/></url>`);
    }
  }
  lines.push("</urlset>", "");
  fs.writeFileSync(SITEMAP_PATH, lines.join("\n"));
}

function removeStaleGeneratedPages(combinations) {
  const expected = new Set(combinations.flatMap(([cityId, categoryId]) =>
    LANGUAGES.map((language) => pageSlug(cityId, categoryId, language))
  ));
  const cityPattern = Object.keys(CITIES).join("|");
  const categoryPattern = [...new Set(Object.values(CATEGORIES).map((category) =>
    category.slug || category.slugs[1]
  ))].map((slug) => slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const generatedFilename = new RegExp(`^(?:${cityPattern})-(?:${categoryPattern})(?:-fa)?\\.html$`);
  const generatedMarker = "<!-- Generated by scripts/generate-seo-pages.js;";
  for (const filename of fs.readdirSync(ROOT)) {
    if (!generatedFilename.test(filename) || expected.has(filename)) continue;
    const filepath = path.join(ROOT, filename);
    if (fs.readFileSync(filepath, "utf8").startsWith(generatedMarker)) fs.unlinkSync(filepath);
  }
}

function main() {
  const businesses = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const template = fs.readFileSync(TEMPLATE_PATH, "utf8");
  const combinationsMap = new Map();
  const ids = new Set();
  for (const business of businesses) {
    if (!business.id || ids.has(business.id)) fail(`missing or duplicate business id: ${business.id}`);
    ids.add(business.id);
    if (!business.city?.fa || !business.city?.en || !business.fa || !business.en) {
      fail(`${business.id} is missing bilingual city/business data`);
    }
    const cityId = getCityId(business);
    const categoryId = getCategoryId(business);
    if (!cityId) fail(`${business.id} has an unsupported city: ${business.city.en}`);
    if (!categoryId) fail(`${business.id} has an unsupported category: ${business.en.category}`);
    const key = `${cityId}:${categoryId}`;
    if (!combinationsMap.has(key)) combinationsMap.set(key, { cityId, categoryId, businesses: [] });
    combinationsMap.get(key).businesses.push(business);
  }

  const combinations = [...combinationsMap.values()]
    .map(({ cityId, categoryId }) => [cityId, categoryId])
    .sort(([cityA, categoryA], [cityB, categoryB]) => cityA.localeCompare(cityB) || categoryA.localeCompare(categoryB));
  if (!combinations.length) fail("no city/category combinations found");
  removeStaleGeneratedPages(combinations);

  const generated = [];
  for (const [cityId, categoryId] of combinations) {
    const selected = combinationsMap.get(`${cityId}:${categoryId}`).businesses;
    for (const language of LANGUAGES) {
      const locale = TEXT[language];
      const city = CITIES[cityId];
      const category = CATEGORIES[categoryId];
      const filename = pageSlug(cityId, categoryId, language);
      const canonical = absoluteUrl(filename);
      const categoryTitle = category[language === "fa" ? "faPlural" : "enPlural"];
      const titleCaseCategory = categoryTitle.charAt(0).toLocaleUpperCase() + categoryTitle.slice(1);
      const title = language === "fa"
        ? `بهترین ${category.faPlural} در ${city.fa} — راهنمای ${SEO_YEAR} | ویترین محلی`
        : `Best ${titleCaseCategory} in ${city.en} — ${SEO_YEAR} Local Guide | Local Showcase`;
      const description = locale.meta(language === "fa" ? category.faPlural : category.enPlural, city[language]);
      const faqs = faqData(cityId, categoryId, language, selected);
      const intro = introFor(cityId, categoryId, language);
      const context = {
        LANG: language,
        DIR: language === "fa" ? "rtl" : "ltr",
        META_DESCRIPTION: escapeHtml(description),
        TITLE: escapeHtml(title),
        CANONICAL: escapeHtml(canonical),
        OG_LOCALE: language === "fa" ? "fa_IR" : "en_US",
        EN_URL: escapeHtml(absoluteUrl(pageSlug(cityId, categoryId, "en"))),
        FA_URL: escapeHtml(absoluteUrl(pageSlug(cityId, categoryId, "fa"))),
        EN_LINK: pageSlug(cityId, categoryId, "en"),
        FA_LINK: pageSlug(cityId, categoryId, "fa"),
        FA_CURRENT: language === "fa" ? ' aria-current="page"' : "",
        EN_CURRENT: language === "en" ? ' aria-current="page"' : "",
        STRUCTURED_DATA: escapeJsonForHtml(structuredDataFor({
          cityId, categoryId, language, pageUrl: canonical, title, description, businesses: selected, faqs
        })),
        SITE_NAME: locale.siteName,
        BRAND_GLYPH: language === "fa" ? "و" : "L",
        SKIP_LINK: locale.skip,
        NAV_LABEL: locale.navLabel,
        NAV_HOME: locale.home,
        NAV_BUSINESSES: locale.businesses,
        NAV_ABOUT: locale.about,
        NAV_CONTACT: locale.contact,
        NAV_ADVERTISE: locale.advertise,
        LANGUAGE_LABEL: locale.language,
        BREADCRUMB_LABEL: locale.breadcrumb,
        BREADCRUMB_HOME: locale.home,
        CITY: escapeHtml(city[language]),
        CATEGORY_PLURAL: escapeHtml(language === "fa" ? category.faPlural : category.enPlural),
        EYEBROW: locale.eyebrow,
        H1: escapeHtml(title.replace(language === "fa" ? " | ویترین محلی" : " | Local Showcase", "")),
        INTRO: escapeHtml(intro),
        SAMPLE_NOTE: locale.sampleNote,
        LIST_EYEBROW: locale.listEyebrow,
        LIST_TITLE: locale.listTitle,
        BUSINESS_COUNT: locale.listing(selected.length),
        BUSINESS_CARDS: selected.map((business) => cardMarkup(business, language)).join("\n"),
        FAQ_EYEBROW: locale.faqEyebrow,
        FAQ_TITLE: locale.faqTitle,
        FAQ_ITEMS: faqMarkup(faqs),
        RELATED_EYEBROW: locale.relatedEyebrow,
        RELATED_TITLE: locale.relatedTitle,
        RELATED_LINKS: relatedMarkup(cityId, categoryId, language, combinations),
        CTA_EYEBROW: locale.ctaEyebrow,
        CTA_TITLE: locale.ctaTitle,
        CTA_TEXT: locale.ctaText,
        CTA_BUTTON: locale.ctaButton,
        FOOTER_TAGLINE: locale.tagline,
        FOOTER_EXPLORE: locale.footerExplore,
        FOOTER_LEGAL: locale.legal
      };
      fs.writeFileSync(path.join(ROOT, filename), renderPage(template, context));
      generated.push(filename);
    }
  }

  updateDiscoverySection("index.html", combinations);
  updateDiscoverySection("businesses.html", combinations);
  writeSitemap(combinations, businesses);
  console.log(`Generated ${generated.length} bilingual city/category pages for ${combinations.length} combinations and updated sitemap.xml.`);
  for (const filename of generated) console.log(`  ${filename}`);
}

main();
