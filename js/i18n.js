(function () {
  "use strict";

  const translations = {
    fa: {
      siteName: "ویترین محلی",
      skipLink: "رفتن به محتوای اصلی",
      navHome: "خانه",
      navBusinesses: "مشاغل",
      navAbout: "درباره ما",
      navAdvertise: "ثبت کسب‌وکار",
      navContact: "تماس",
      navLabel: "ناوبری اصلی",
      languageLabel: "زبان",
      footerTagline: "کسب‌وکارهای خوب محله‌ات را پیدا کن.",
      footerExplore: "کاوش",
      footerCompany: "ویترین محلی",
      footerLegal: "© ۲۰۲۶ ویترین محلی. همه حقوق محفوظ است.",
      footerDisclaimer: "نمونه‌های این نسخه نمایشی برای نمایش امکانات سایت هستند.",
      homeEyebrow: "محله‌ات را بهتر بشناس",
      homeTitle: "کسب‌وکارهای خوب،<br>همین نزدیکی‌ها هستند.",
      homeIntro: "از کافه دنج تا تعمیرکار قابل‌اعتماد؛ انتخاب‌های محلی را پیدا کن و مستقیم با آن‌ها در ارتباط باش.",
      searchLabel: "جست‌وجوی کسب‌وکار",
      searchPlaceholder: "نام، دسته‌بندی یا محله…",
      cityLabel: "شهر",
      cityPlaceholder: "مثلاً تهران",
      searchButton: "جست‌وجو",
      featuredEyebrow: "انتخاب‌های محلی",
      featuredTitle: "پیشنهادهای این هفته",
      viewAll: "دیدن همه مشاغل",
      howEyebrow: "ساده و نزدیک",
      howTitle: "محلی پیدا کن، محلی حمایت کن.",
      howSearchTitle: "جست‌وجوی آسان",
      howSearchText: "با نام، دسته‌بندی یا شهر، انتخاب مناسب را پیدا کن.",
      howChooseTitle: "با خیال راحت انتخاب کن",
      howChooseText: "اطلاعات کاربردی و راه ارتباط مستقیم را یک‌جا ببین.",
      howConnectTitle: "مستقیم در ارتباط باش",
      howConnectText: "برای پرسیدن سؤال یا هماهنگی، با کسب‌وکار تماس بگیر.",
      ctaTitle: "صاحب یک کسب‌وکار محلی هستی؟",
      ctaText: "به جمع ویترین محلی بپیوند تا مشتری‌های اطرافت راحت‌تر پیدایت کنند.",
      ctaButton: "معرفی کسب‌وکار",
      directoryEyebrow: "راهنمای محلی",
      directoryTitle: "کسب‌وکارهای محله را پیدا کن",
      directoryIntro: "جست‌وجو و فیلتر کن تا گزینه مناسب را پیدا کنی.",
      filterLabel: "دسته‌بندی",
      allCategories: "همه دسته‌ها",
      categoryCafe: "کافه",
      categorySalon: "آرایشگاه",
      categoryAuto: "مکانیکی",
      categoryRestaurant: "رستوران",
      filterCityLabel: "شهر",
      filterSearchLabel: "جست‌وجو",
      filterSearchPlaceholder: "نام یا محله…",
      resultCount: "{count} کسب‌وکار",
      emptyTitle: "موردی پیدا نشد",
      emptyText: "عبارت یا فیلترها را تغییر بده و دوباره جست‌وجو کن.",
      detailsLink: "مشاهده جزئیات",
      ratingLabel: "از ۵",
      ratingAccessible: "امتیاز {rating} از ۵",
      detailBack: "بازگشت به فهرست",
      detailCategoryLabel: "دسته‌بندی",
      detailAddressLabel: "نشانی",
      detailPhoneLabel: "تلفن",
      callButton: "تماس با کسب‌وکار",
      detailTagsLabel: "ویژگی‌ها",
      detailMissingTitle: "کسب‌وکار پیدا نشد",
      detailMissingText: "این صفحه در فهرست ما موجود نیست یا پیوند آن نادرست است.",
      aboutEyebrow: "داستان ما",
      aboutTitle: "برای محله‌هایی که به هم اهمیت می‌دهند.",
      aboutIntro: "ویترین محلی راهی ساده برای پیدا کردن کسب‌وکارهای اطراف و حمایت از آدم‌های پشت آن‌هاست.",
      aboutMissionTitle: "محلی بودن، ارزشمند است",
      aboutMissionText: "کسب‌وکارهای کوچک به محله‌ها هویت می‌دهند. ما می‌خواهیم دیده‌شدن و پیدا کردن آن‌ها برای همه آسان‌تر شود.",
      aboutValuesTitle: "شفاف و کاربردی",
      aboutValuesText: "اطلاعات روشن، تجربه ساده و ارتباط مستقیم؛ بدون واسطه و بدون پیچیدگی.",
      aboutNoteTitle: "یک نسخه نمایشی",
      aboutNoteText: "فهرست فعلی نمونه است و برای نمایش نسخه نمایشی ساخته شده. اطلاعات واقعی را پیش از انتشار جایگزین کنید.",
      advertiseEyebrow: "برای صاحبان کسب‌وکار",
      advertiseTitle: "کسب‌وکارت را به همسایه‌ها معرفی کن.",
      advertiseIntro: "اطلاعاتت را بفرست تا درباره معرفی کسب‌وکارت در ویترین محلی با تو هماهنگ کنیم.",
      formName: "نام و نام خانوادگی",
      formBusiness: "نام کسب‌وکار",
      formEmail: "ایمیل",
      formPhone: "شماره تماس",
      formCategory: "دسته‌بندی کسب‌وکار",
      formCategoryPlaceholder: "یک گزینه انتخاب کن",
      formCity: "شهر",
      formMessage: "چند خط درباره کسب‌وکارت",
      formContactMessage: "پیام",
      formSubmit: "ارسال درخواست",
      formPrivacy: "با ارسال فرم، درخواست ایمیل در برنامه ایمیل شما باز می‌شود؛ اطلاعاتی در این سایت ذخیره نمی‌شود.",
      mailClientNotice: "درخواست در برنامه ایمیل شما آماده شده است. برای ارسال، ایمیل را تأیید کنید.",
      contactEyebrow: "در تماس باشیم",
      contactTitle: "سؤالی داری؟",
      contactIntro: "برای پیشنهاد، اصلاح اطلاعات یا همکاری، پیامت را برای ما بفرست.",
      contactEmailLabel: "ایمیل",
      contactResponseTitle: "همیشه خوشحال می‌شویم بشنویم",
      contactResponseText: "ما یک پروژه استاتیک هستیم؛ پیام‌ها از طریق برنامه ایمیل شما ارسال می‌شوند.",
      formSubject: "موضوع",
      formSubjectPlaceholder: "موضوع پیامت",
      formMessagePlaceholder: "پیامت را اینجا بنویس…",
      notFoundEyebrow: "صفحه پیدا نشد",
      notFoundTitle: "اینجا چیزی نیست!",
      notFoundText: "ممکن است پیوند اشتباه باشد یا صفحه جابه‌جا شده باشد.",
      notFoundButton: "رفتن به صفحه اصلی",
      businessCountLabel: "انتخاب محلی",
      sampleBadge: "نمونه نمایشی",
      heroCardLabel: "پیشنهاد محلی",
      heroCardName: "کافه روشن",
      heroCityLine: "تهران ·",
      heroSideName: "رستوران داستان",
      heroSideSubtitle: "همین نزدیکی",
      heroStamp: "محلی",
      heroStampLove: "دوستی",
      metaHomeTitle: "ویترین محلی | کسب‌وکارهای خوب محله‌ات را پیدا کن",
      metaHomeDescription: "کافه، رستوران، آرایشگاه و مکانیکی‌های محلی را در ویترین محلی پیدا کن؛ جست‌وجوی آسان و ارتباط مستقیم.",
      metaBusinessesTitle: "فهرست کسب‌وکارهای محلی | ویترین محلی",
      metaBusinessesDescription: "کسب‌وکارهای اطرافت را بر اساس دسته‌بندی و شهر جست‌وجو کن.",
      metaBusinessTitle: "جزئیات کسب‌وکار | ویترین محلی",
      metaBusinessDescription: "نشانی، اطلاعات تماس و جزئیات کسب‌وکارهای محلی را در ویترین محلی ببین.",
      metaAdvertiseTitle: "ثبت کسب‌وکار در ویترین محلی",
      metaAdvertiseDescription: "درخواست معرفی کسب‌وکار محلی خود را در ویترین محلی ثبت کنید.",
      metaAboutTitle: "درباره ویترین محلی",
      metaAboutDescription: "با مأموریت ویترین محلی برای پیوند دادن مردم و کسب‌وکارهای محله آشنا شوید.",
      metaContactTitle: "تماس با ویترین محلی",
      metaContactDescription: "برای پیشنهاد و همکاری با ویترین محلی در تماس باشید.",
      meta404Title: "صفحه پیدا نشد | ویترین محلی",
      meta404Description: "صفحه موردنظر پیدا نشد. به صفحه اصلی ویترین محلی برگردید."
    },
    en: {
      siteName: "Local Showcase",
      skipLink: "Skip to main content",
      navHome: "Home",
      navBusinesses: "Businesses",
      navAbout: "About",
      navAdvertise: "List your business",
      navContact: "Contact",
      navLabel: "Main navigation",
      languageLabel: "Language",
      footerTagline: "Find the good businesses around your neighborhood.",
      footerExplore: "Explore",
      footerCompany: "Local Showcase",
      footerLegal: "© 2026 Local Showcase. All rights reserved.",
      footerDisclaimer: "Listings in this demo are sample content for illustrating the site.",
      homeEyebrow: "Get to know your neighborhood",
      homeTitle: "Good local businesses,<br>right around the corner.",
      homeIntro: "From a cozy cafe to a trusted mechanic, discover nearby favorites and connect with them directly.",
      searchLabel: "Search businesses",
      searchPlaceholder: "Name, category, or neighborhood…",
      cityLabel: "City",
      cityPlaceholder: "For example, Tehran",
      searchButton: "Search",
      featuredEyebrow: "Local favorites",
      featuredTitle: "Featured this week",
      viewAll: "Explore all businesses",
      howEyebrow: "Simple and nearby",
      howTitle: "Find local. Support local.",
      howSearchTitle: "Search with ease",
      howSearchText: "Find the right place by name, category, or city.",
      howChooseTitle: "Choose with confidence",
      howChooseText: "See useful details and direct contact information in one place.",
      howConnectTitle: "Connect directly",
      howConnectText: "Call a business to ask a question or make arrangements.",
      ctaTitle: "Run a local business?",
      ctaText: "Join Local Showcase and help nearby customers find you.",
      ctaButton: "List your business",
      directoryEyebrow: "Neighborhood guide",
      directoryTitle: "Find businesses near you",
      directoryIntro: "Search and filter to find the right local place.",
      filterLabel: "Category",
      allCategories: "All categories",
      categoryCafe: "Cafe",
      categorySalon: "Hair salon",
      categoryAuto: "Auto repair",
      categoryRestaurant: "Restaurant",
      filterCityLabel: "City",
      filterSearchLabel: "Search",
      filterSearchPlaceholder: "Name or neighborhood…",
      resultCount: "{count} businesses",
      emptyTitle: "No matches found",
      emptyText: "Try changing your search or filters, then search again.",
      detailsLink: "View details",
      ratingLabel: "out of 5",
      ratingAccessible: "Rated {rating} out of 5",
      detailBack: "Back to all businesses",
      detailCategoryLabel: "Category",
      detailAddressLabel: "Address",
      detailPhoneLabel: "Phone",
      callButton: "Call this business",
      detailTagsLabel: "Highlights",
      detailMissingTitle: "Business not found",
      detailMissingText: "This listing is not in our directory, or the link may be incorrect.",
      aboutEyebrow: "Our story",
      aboutTitle: "For neighborhoods that care about each other.",
      aboutIntro: "Local Showcase makes it easier to discover nearby businesses and support the people behind them.",
      aboutMissionTitle: "Local matters",
      aboutMissionText: "Small businesses give neighborhoods their character. We want to make them easier for everyone to find and discover.",
      aboutValuesTitle: "Clear and useful",
      aboutValuesText: "Helpful details, a simple experience, and direct connections—without the middleman or the fuss.",
      aboutNoteTitle: "A demo project",
      aboutNoteText: "The current listings are examples created for this demo. Replace them with verified information before publishing.",
      advertiseEyebrow: "For business owners",
      advertiseTitle: "Put your business on the neighborhood map.",
      advertiseIntro: "Share your details and we’ll get in touch about featuring your business on Local Showcase.",
      formName: "Full name",
      formBusiness: "Business name",
      formEmail: "Email",
      formPhone: "Phone number",
      formCategory: "Business category",
      formCategoryPlaceholder: "Choose a category",
      formCity: "City",
      formMessage: "Tell us a little about your business",
      formContactMessage: "Message",
      formSubmit: "Send inquiry",
      formPrivacy: "Submitting opens an email draft in your email app; this website does not store your information.",
      mailClientNotice: "Your inquiry is ready in your email app. Review and send the email to complete it.",
      contactEyebrow: "Let's talk",
      contactTitle: "Have a question?",
      contactIntro: "Send us a note with feedback, listing updates, or collaboration ideas.",
      contactEmailLabel: "Email",
      contactResponseTitle: "We’d love to hear from you",
      contactResponseText: "This is a static project; messages are sent through your email app.",
      formSubject: "Subject",
      formSubjectPlaceholder: "What is your message about?",
      formMessagePlaceholder: "Write your message here…",
      notFoundEyebrow: "Page not found",
      notFoundTitle: "Nothing to see here!",
      notFoundText: "The link may be broken, or the page may have moved.",
      notFoundButton: "Go to homepage",
      businessCountLabel: "Local picks",
      sampleBadge: "Demo listing",
      heroCardLabel: "LOCAL FAVORITE",
      heroCardName: "Roshan Cafe",
      heroCityLine: "Tehran ·",
      heroSideName: "Dastan Kitchen",
      heroSideSubtitle: "Just around the corner",
      heroStamp: "LOCAL",
      heroStampLove: "LOVE",
      metaHomeTitle: "Local Showcase | Find great businesses near you",
      metaHomeDescription: "Discover local cafes, restaurants, salons, and auto repair shops. Search easily and connect directly with neighborhood businesses.",
      metaBusinessesTitle: "Local Business Directory | Local Showcase",
      metaBusinessesDescription: "Search nearby businesses by category and city.",
      metaBusinessTitle: "Business details | Local Showcase",
      metaBusinessDescription: "Find addresses, contact information, and details for local businesses.",
      metaAdvertiseTitle: "List your business | Local Showcase",
      metaAdvertiseDescription: "Submit your local business for a feature on Local Showcase.",
      metaAboutTitle: "About Local Showcase",
      metaAboutDescription: "Learn about Local Showcase and our mission to connect people with neighborhood businesses.",
      metaContactTitle: "Contact Local Showcase",
      metaContactDescription: "Get in touch with Local Showcase with your feedback and collaboration ideas.",
      meta404Title: "Page not found | Local Showcase",
      meta404Description: "We couldn't find that page. Return to the Local Showcase homepage."
    }
  };

  const validLanguages = ["fa", "en"];

  function currentLanguage() {
    const stored = localStorage.getItem("local-showcase-language");
    if (validLanguages.includes(stored)) return stored;
    const requested = new URLSearchParams(window.location.search).get("lang");
    if (validLanguages.includes(requested)) return requested;
    return "fa";
  }

  let language = currentLanguage();

  function translate(key, values) {
    const template = translations[language][key] || translations.en[key] || key;
    return String(template).replace(/\{(\w+)\}/g, (_, name) =>
      Object.prototype.hasOwnProperty.call(values || {}, name) ? values[name] : `{${name}}`
    );
  }

  function apply(nextLanguage) {
    if (nextLanguage && validLanguages.includes(nextLanguage)) language = nextLanguage;
    document.documentElement.lang = language;
    document.documentElement.dir = language === "fa" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      const text = translate(element.dataset.i18n);
      if (element.dataset.i18nHtml === "true") element.innerHTML = text;
      else element.textContent = text;
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
      element.placeholder = translate(element.dataset.i18nPlaceholder);
    });
    document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      element.setAttribute("aria-label", translate(element.dataset.i18nAriaLabel));
    });
    document.querySelectorAll("[data-i18n-title]").forEach((element) => {
      element.title = translate(element.dataset.i18nTitle);
    });
    document.querySelectorAll("[data-language]").forEach((button) => {
      const active = button.dataset.language === language;
      button.setAttribute("aria-pressed", String(active));
    });
    document.dispatchEvent(new CustomEvent("languagechange", { detail: { language } }));
  }

  function setLanguage(nextLanguage) {
    if (!validLanguages.includes(nextLanguage)) return;
    language = nextLanguage;
    localStorage.setItem("local-showcase-language", language);
    apply();
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-language]");
    if (button) setLanguage(button.dataset.language);
  });

  window.I18N = {
    apply,
    setLanguage,
    t: translate,
    getLanguage: () => language
  };

  apply();
})();
