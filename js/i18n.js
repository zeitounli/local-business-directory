(function () {
  "use strict";

  const defaultConfig = {
    siteName: { fa: "ویترین محلی", en: "Local Directory" },
    defaultCity: "tehran",
    defaultLang: "fa"
  };

  const translations = {
    en: {
      brand: "Local Directory", skip: "Skip to content", navHome: "Home", navDirectory: "Directory", navAdvertise: "Advertise", navAbout: "About", navContact: "Contact", navLabel: "Main navigation", languageLabel: "Language", langPersian: "Persian", langEnglish: "English",
      heroEyebrow: "YOUR NEIGHBORHOOD, DISCOVERED", heroTitle: "Find the right local business", heroCopy: "Discover trusted shops, cafés, restaurants, and services around Tehran.",
      searchLabel: "Search businesses", searchPlaceholder: "Try “café” or “car repair”", searchButton: "Search", browseAll: "Browse all businesses",
      curatedEyebrow: "HAND-PICKED PLACES", featuredTitle: "Featured businesses", viewDirectory: "View directory", noBusinesses: "No businesses found.",
      ctaTitle: "Do you run a local business?", ctaCopy: "Help your neighbors find you. Get your business listed in our directory.", ctaButton: "List your business",
      footerNote: "A better way to find your neighborhood favorites.", directoryEyebrow: "TEHRAN, IRAN", directoryTitle: "Explore the directory", directoryCopy: "Find a great local business, right around the corner.",
      adminTitle: "Directory data management", adminCopy: "Add a bilingual business listing or import places to review before adding them.",
      adminToken: "Admin access token",
      adminNameFa: "Business name (Persian)", adminNameEn: "Business name (English)", adminCategory: "Category", adminCityFa: "City (Persian)", adminCityEn: "City (English)",
      adminAddressFa: "Address (Persian)", adminAddressEn: "Address (English)", adminDescriptionFa: "Description (Persian)", adminDescriptionEn: "Description (English)",
      adminPhone: "Phone", adminRating: "Rating (0–5)", adminTags: "Tags (comma-separated)", adminAdd: "Add business",
      adminFetchTitle: "Fetch places", adminFetchQuery: "Search query", adminFetchCity: "City", adminFetchGoogle: "Fetch from Google Places",
      adminFetching: "Fetching places…", adminSubmitting: "Submitting business…", adminFetched: "{count} places found. Select one to fill the form, review translations, then submit.",
      adminAdded: "Business added: {id}", adminError: "Request failed: {message}", adminWorkerUrl: "Set the deployed Worker URL in js/admin.js before using this page.",
      adminUsePlace: "Use this place", adminNoPlaces: "No places found.", adminReviewNote: "Review imported details and provide accurate Persian and English text before submitting.",
      categoryLabel: "Category", cityLabel: "City", provinceLabel: "Province", allCategories: "All categories", allCities: "All cities", allProvinces: "All provinces (search)", allProvincesHint: "Pick a province to browse its businesses, or type a search to look across all 31 provinces.", searchingAllProvinces: "Searching across all provinces…", directoryLoading: "Loading businesses…", provinceLoadError: "We couldn’t load these businesses. Please try again in a moment.", noResults: "No matches yet. Try a different search or filter.",
      resultCount: "{count} businesses found", ratingLabel: "Rating", viewDetails: "View details",
      viewSwitchLabel: "View mode", viewList: "List", viewMap: "Map",
      mapBackToList: "Back to list", mapCountOnMap: "{count} on the map", mapNoLocation: "{count} without location",
      mapEmpty: "None of these results have a map location yet.", mapRegionLabel: "Business map",
      mapLoading: "Loading the map…", mapLoadError: "The map couldn't be loaded. Check your connection and try again.",
      mapClusterTitle: "{count} businesses here — tap to zoom in", callBusiness: "Call business", addressLabel: "Address", categoryCaption: "Category",
      backToDirectory: "Back to directory", businessNotFound: "Business not found", businessNotFoundCopy: "This listing may have been removed or the link may be incorrect.",
      advertiseEyebrow: "GROW WITH YOUR COMMUNITY", advertiseTitle: "Put your business on the map", advertiseCopy: "Help nearby customers discover what makes your business special.",
      advertiseBenefitsTitle: "Be easier to find", advertiseBenefitsCopy: "A clear profile gives local customers your business details, location, and a direct way to get in touch.",
      advertiseFormTitle: "Tell us about your business", businessNameLabel: "Business name", emailLabel: "Email address", messageLabel: "Message", sendRequest: "Send inquiry",
      contactFormNote: "Your details are only used to reply to your message.", contactSending: "Sending…", contactSuccess: "Thanks! Your message was sent and saved. We'll reply by email.", contactErrorName: "Please enter your name (2 to 100 characters).", contactErrorEmail: "Please enter a valid email address.", contactErrorMessage: "Please write a message between 2 and 3000 characters.", contactErrorRate: "You've sent several messages in a short time. Please wait a few minutes and try again.", contactErrorUnavailable: "The contact service is not available right now. Please email us directly instead.", contactErrorNetwork: "We couldn't reach the server. Check your connection and try again.", contactErrorGeneric: "Your message couldn't be sent. Please try again in a moment.",
      aboutEyebrow: "LOCAL, BY DESIGN", aboutTitle: "Good neighborhoods are built together", aboutCopy: "We make it easier to find and support the independent businesses that make Tehran feel like home.",
      aboutMissionTitle: "A directory for everyday discoveries", aboutMissionCopy: "From your morning coffee to the trusted mechanic around the corner, local businesses make daily life richer. Tehran Local brings useful business information together in one simple place, in Persian and English.",
      aboutValuesTitle: "Useful, clear, and community-minded", aboutValuesCopy: "Our goal is to help people find nearby services quickly and help independent businesses be seen. Listings are presented with practical details so customers can decide how to connect.",
      exploreDirectory: "Explore the directory", contactEyebrow: "WE'RE HERE TO HELP", contactTitle: "Let's get in touch", contactCopy: "Have a question, correction, or idea? Send us a note.",
      yourNameLabel: "Your name", sendMessage: "Send message", notFoundTitle: "We can't find that page", notFoundCopy: "The page may have moved or the address may be incorrect.", backHome: "Back to home",
      dataLoadError: "We couldn't load the business directory. Please try again later.", directions: "Get directions", tagsLabel: "What they offer", shareBusiness: "Local business profile",
      categoryAutoParts: "Auto Parts", categoryAutoRepair: "Auto Repair", categoryBakery: "Bakery", categoryBanking: "Banking", categoryBarbershop: "Barbershop", categoryBookstore: "Bookstore", categoryButcher: "Butcher", categoryCafe: "Café", categoryCarDealership: "Car Dealership", categoryCinema: "Cinema", categoryClothing: "Clothing", categoryCosmetics: "Cosmetics", categoryDentist: "Dentist", categoryDoctor: "Doctor", categoryDryCleaner: "Dry Cleaner", categoryElectronics: "Electronics", categoryFlowerShop: "Flower Shop", categoryFruitsVegetables: "Fruits & Vegetables", categoryFurniture: "Furniture", categoryGasStation: "Gas Station", categoryGroceryStore: "Grocery Store", categoryGym: "Gym", categoryHospital: "Hospital", categoryHotel: "Hotel", categoryJewelry: "Jewelry", categoryLaundry: "Laundry", categoryMobileShop: "Mobile Shop", categoryOpticalStore: "Optical Store", categoryPharmacy: "Pharmacy", categoryPhotography: "Photography", categoryPrinting: "Printing", categoryRealEstate: "Real Estate", categoryRestaurant: "Restaurant", categorySchool: "School", categoryShoeStore: "Shoe Store", categorySportsEquipment: "Sports Equipment", categoryStationery: "Stationery", categorySupermarket: "Supermarket", categorySwimmingPool: "Swimming Pool", categoryTailor: "Tailor", categoryTireShop: "Tire Shop", categoryToyStore: "Toy Store", categoryTravelAgency: "Travel Agency", categoryVeterinary: "Veterinary"
    },
    fa: {
      brand: "تهران محلی", skip: "رفتن به محتوای اصلی", navHome: "خانه", navDirectory: "فهرست کسب‌وکارها", navAdvertise: "ثبت کسب‌وکار", navAbout: "درباره ما", navContact: "تماس با ما", navLabel: "پیمایش اصلی", languageLabel: "زبان", langPersian: "فارسی", langEnglish: "انگلیسی",
      heroEyebrow: "محله‌تان را بهتر بشناسید", heroTitle: "کسب‌وکار محلی موردنظرتان را پیدا کنید", heroCopy: "فروشگاه‌ها، کافه‌ها، رستوران‌ها و خدمات معتبر تهران را پیدا کنید.",
      searchLabel: "جست‌وجوی کسب‌وکارها", searchPlaceholder: "مثلاً «کافه» یا «تعمیر خودرو»", searchButton: "جست‌وجو", browseAll: "مشاهده همه کسب‌وکارها",
      curatedEyebrow: "پیشنهادهای منتخب", featuredTitle: "کسب‌وکارهای ویژه", viewDirectory: "مشاهده فهرست", noBusinesses: "کسب‌وکاری پیدا نشد.",
      ctaTitle: "صاحب یک کسب‌وکار محلی هستید؟", ctaCopy: "به همسایه‌ها کمک کنید شما را پیدا کنند. کسب‌وکارتان را در فهرست ما ثبت کنید.", ctaButton: "ثبت کسب‌وکار",
      footerNote: "راهی بهتر برای پیدا کردن کسب‌وکارهای محبوب محله.", directoryEyebrow: "تهران، ایران", directoryTitle: "در فهرست جست‌وجو کنید", directoryCopy: "کسب‌وکار محلی مناسبتان را همین نزدیکی پیدا کنید.",
      adminTitle: "مدیریت اطلاعات فهرست", adminCopy: "کسب‌وکاری دوزبانه ثبت کنید یا مکان‌ها را برای بازبینی دریافت کنید.",
      adminToken: "رمز دسترسی مدیر",
      adminNameFa: "نام کسب‌وکار (فارسی)", adminNameEn: "نام کسب‌وکار (انگلیسی)", adminCategory: "دسته‌بندی", adminCityFa: "شهر (فارسی)", adminCityEn: "شهر (انگلیسی)",
      adminAddressFa: "نشانی (فارسی)", adminAddressEn: "نشانی (انگلیسی)", adminDescriptionFa: "توضیحات (فارسی)", adminDescriptionEn: "توضیحات (انگلیسی)",
      adminPhone: "تلفن", adminRating: "امتیاز (۰ تا ۵)", adminTags: "برچسب‌ها (با ویرگول جدا کنید)", adminAdd: "افزودن کسب‌وکار",
      adminFetchTitle: "دریافت مکان‌ها", adminFetchQuery: "عبارت جست‌وجو", adminFetchCity: "شهر", adminFetchGoogle: "دریافت از Google Places",
      adminFetching: "در حال دریافت مکان‌ها…", adminSubmitting: "در حال ثبت کسب‌وکار…", adminFetched: "{count} مکان پیدا شد. یکی را برای تکمیل فرم انتخاب کنید، ترجمه‌ها را بازبینی و سپس ثبت کنید.",
      adminAdded: "کسب‌وکار ثبت شد: {id}", adminError: "درخواست ناموفق بود: {message}", adminWorkerUrl: "پیش از استفاده، نشانی Worker مستقرشده را در js/admin.js تنظیم کنید.",
      adminUsePlace: "استفاده از این مکان", adminNoPlaces: "مکانی پیدا نشد.", adminReviewNote: "اطلاعات واردشده را بازبینی و پیش از ثبت، متن دقیق فارسی و انگلیسی را وارد کنید.",
      categoryLabel: "دسته‌بندی", cityLabel: "شهر", provinceLabel: "استان", allCategories: "همه دسته‌بندی‌ها", allCities: "همه شهرها", allProvinces: "همهٔ استان‌ها (جست‌وجو)", allProvincesHint: "یک استان را برای مرور کسب‌وکارهایش انتخاب کنید، یا برای جست‌وجو در هر ۳۱ استان عبارت‌تان را بنویسید.", searchingAllProvinces: "در حال جست‌وجو در همهٔ استان‌ها…", directoryLoading: "در حال بارگذاری کسب‌وکارها…", provinceLoadError: "بارگذاری این کسب‌وکارها ممکن نشد. کمی بعد دوباره تلاش کنید.", noResults: "موردی پیدا نشد. عبارت یا فیلتر دیگری را امتحان کنید.",
      resultCount: "{count} کسب‌وکار پیدا شد", ratingLabel: "امتیاز", viewDetails: "مشاهده جزئیات",
      viewSwitchLabel: "نحوه نمایش", viewList: "فهرست", viewMap: "نقشه",
      mapBackToList: "بازگشت به فهرست", mapCountOnMap: "{count} روی نقشه", mapNoLocation: "{count} بدون موقعیت",
      mapEmpty: "برای این نتیجه‌ها هنوز موقعیت روی نقشه ثبت نشده است.", mapRegionLabel: "نقشه کسب‌وکارها",
      mapLoading: "در حال بارگذاری نقشه…", mapLoadError: "نقشه بارگذاری نشد. اتصال اینترنت را بررسی کنید و دوباره امتحان کنید.",
      mapClusterTitle: "{count} کسب‌وکار این‌جا — برای بزرگ‌نمایی بزنید", callBusiness: "تماس با کسب‌وکار", addressLabel: "نشانی", categoryCaption: "دسته‌بندی",
      backToDirectory: "بازگشت به فهرست", businessNotFound: "کسب‌وکار پیدا نشد", businessNotFoundCopy: "ممکن است این آگهی حذف شده باشد یا نشانی پیوند اشتباه باشد.",
      advertiseEyebrow: "همراه با جامعه محلی رشد کنید", advertiseTitle: "کسب‌وکارتان را به دیگران معرفی کنید", advertiseCopy: "به مشتریان نزدیک کمک کنید با ویژگی‌های کسب‌وکار شما آشنا شوند.",
      advertiseBenefitsTitle: "راحت‌تر پیدا شوید", advertiseBenefitsCopy: "یک صفحه کامل، اطلاعات کسب‌وکار، موقعیت و راه ارتباطی مستقیم را در اختیار مشتریان محلی می‌گذارد.",
      advertiseFormTitle: "درباره کسب‌وکارتان بگویید", businessNameLabel: "نام کسب‌وکار", emailLabel: "نشانی ایمیل", messageLabel: "پیام", sendRequest: "ارسال درخواست",
      contactFormNote: "اطلاعات شما فقط برای پاسخ به همین پیام استفاده می‌شود.", contactSending: "در حال ارسال…", contactSuccess: "سپاسگزاریم! پیام شما ارسال و ذخیره شد؛ به‌زودی با ایمیل پاسخ می‌دهیم.", contactErrorName: "لطفاً نام خود را وارد کنید (۲ تا ۱۰۰ نویسه).", contactErrorEmail: "لطفاً یک نشانی ایمیل معتبر وارد کنید.", contactErrorMessage: "لطفاً پیامی بین ۲ تا ۳۰۰۰ نویسه بنویسید.", contactErrorRate: "در زمان کوتاهی چند پیام فرستاده‌اید. لطفاً چند دقیقه صبر کنید و دوباره تلاش کنید.", contactErrorUnavailable: "سرویس تماس اکنون در دسترس نیست. لطفاً مستقیم برای ما ایمیل بفرستید.", contactErrorNetwork: "به سرور متصل نشدیم. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.", contactErrorGeneric: "پیام شما ارسال نشد. لطفاً لحظه‌ای بعد دوباره تلاش کنید.",
      aboutEyebrow: "محلی، برای همه", aboutTitle: "محله‌های خوب را با هم می‌سازیم", aboutCopy: "پیدا کردن و حمایت از کسب‌وکارهای مستقلی را که تهران را خانه ما می‌کنند، آسان‌تر می‌کنیم.",
      aboutMissionTitle: "فهرستی برای کشف‌های روزمره", aboutMissionCopy: "از قهوه صبحگاهی تا تعمیرکار قابل‌اعتماد محله، کسب‌وکارهای محلی زندگی روزانه را دلپذیرتر می‌کنند. تهران محلی اطلاعات کاربردی کسب‌وکارها را به فارسی و انگلیسی در یک جا گرد هم می‌آورد.",
      aboutValuesTitle: "کاربردی، شفاف و همراه جامعه", aboutValuesCopy: "هدف ما کمک به پیدا کردن سریع خدمات نزدیک و معرفی کسب‌وکارهای مستقل است. اطلاعات کاربردی هر کسب‌وکار کمک می‌کند مشتریان راه ارتباطی مناسب را انتخاب کنند.",
      exploreDirectory: "مشاهده فهرست کسب‌وکارها", contactEyebrow: "برای کمک در کنار شما هستیم", contactTitle: "با ما در ارتباط باشید", contactCopy: "پرسش، اصلاح یا پیشنهادی دارید؟ برایمان پیام بفرستید.",
      yourNameLabel: "نام شما", sendMessage: "ارسال پیام", notFoundTitle: "این صفحه پیدا نشد", notFoundCopy: "ممکن است صفحه جابه‌جا شده باشد یا نشانی آن اشتباه باشد.", backHome: "بازگشت به خانه",
      dataLoadError: "بارگیری فهرست کسب‌وکارها ممکن نشد. لطفاً بعداً دوباره تلاش کنید.", directions: "مسیریابی", tagsLabel: "خدمات و ویژگی‌ها", shareBusiness: "صفحه کسب‌وکار محلی",
      categoryAutoParts: "لوازم یدکی خودرو", categoryAutoRepair: "تعمیرگاه خودرو", categoryBakery: "نانوایی", categoryBanking: "خدمات بانکی", categoryBarbershop: "آرایشگاه", categoryBookstore: "کتاب‌فروشی", categoryButcher: "قصابی", categoryCafe: "کافه", categoryCarDealership: "نمایشگاه خودرو", categoryCinema: "سینما", categoryClothing: "پوشاک", categoryCosmetics: "آرایشی‌بهداشتی", categoryDentist: "دندان‌پزشک", categoryDoctor: "پزشک", categoryDryCleaner: "خشک‌شویی", categoryElectronics: "لوازم برقی", categoryFlowerShop: "گل‌فروشی", categoryFruitsVegetables: "میوه و سبزی‌فروشی", categoryFurniture: "مبلمان", categoryGasStation: "پمپ بنزین", categoryGroceryStore: "خواربارفروشی", categoryGym: "باشگاه بدنسازی", categoryHospital: "بیمارستان", categoryHotel: "هتل", categoryJewelry: "طلافروشی", categoryLaundry: "لباس‌شویی", categoryMobileShop: "فروشگاه موبایل", categoryOpticalStore: "عینک‌فروشی", categoryPharmacy: "داروخانه", categoryPhotography: "آتلیه عکاسی", categoryPrinting: "چاپخانه", categoryRealEstate: "مشاور املاک", categoryRestaurant: "رستوران", categorySchool: "مدرسه", categoryShoeStore: "فروشگاه کفش", categorySportsEquipment: "لوازم ورزشی", categoryStationery: "لوازم‌التحریر", categorySupermarket: "سوپرمارکت", categorySwimmingPool: "استخر", categoryTailor: "خیاطی", categoryTireShop: "لاستیک‌فروشی", categoryToyStore: "اسباب‌بازی‌فروشی", categoryTravelAgency: "آژانس مسافرتی", categoryVeterinary: "دامپزشکی"
    }
  };

  // Self-service business management page (manage.html).
  const manageTranslations = {
    en: {
      manageTitle: "Manage your business", manageIntro: "From this page you can edit your business details or remove the listing from the directory.",
      manageLoading: "Checking your management link…", manageInvalidLink: "This management link isn't valid. Open the complete link exactly as you received it.",
      manageIncompleteLink: "The link doesn't include a business id. Open the business page and use the “Request an edit or removal” link.",
      manageNetworkError: "Couldn't reach the server. Check your connection and try again.", manageLoadError: "We couldn't load this business.",
      manageOwnerBadge: "Management link verified", manageRequestBadge: "Request an edit or removal",
      manageSummaryId: "ID", manageSummaryCity: "City / Province", manageSummaryCategory: "Category", manageViewPage: "View the public business page",
      manageEditTitle: "Edit details", manageEditHint: "You can change the name, address, description, category, phone, postal code, location and tags. To move a listing to another city, please contact us.",
      manageNameFa: "Business name (Persian)", manageNameEn: "Business name (English)", manageAddressFa: "Address (Persian)", manageAddressEn: "Address (English)",
      manageDescriptionFa: "Description (Persian)", manageDescriptionEn: "Description (English)", managePhone: "Phone", managePostal: "10-digit postal code",
      manageLat: "Latitude (lat)", manageLng: "Longitude (lng)", manageTags: "Tags (comma-separated)", manageSave: "Save changes", manageSaving: "Saving…",
      manageSaved: "Your changes were saved and published.", manageUnchanged: "Nothing had changed, so nothing was saved.", manageViewUpdated: "View the business page",
      manageDangerTitle: "Delete this business", manageDangerCopy: "Deleting removes the business from the city list, search and map. An admin can restore it from the log, but your management link will stop working.",
      manageDeleteConfirmLabel: "Type DELETE to confirm", manageDeleteButton: "Delete this business", manageDeleting: "Deleting…", manageDeletedTitle: "This business has been deleted", manageDeletedNote: "It may take a few minutes to disappear from the city lists and search.",
      manageBackHome: "Back to the home page",
      manageRequestTitle: "Request an edit or removal", manageRequestCopy: "This listing has no management link because its details came from OpenStreetMap. To edit or remove it, enter your email and we'll send you a 6-digit code. Once you enter the code, the change is applied directly and the site admin is notified.",
      manageVerifyTitle: "Verify with email", manageEmailLabel: "Email address", manageSendCode: "Send verification code", manageSendingCode: "Sending code…",
      manageCodeSent: "We sent a verification code to {email}. It stays valid for 15 minutes.", manageCodeLabel: "6-digit verification code", manageNoteLabel: "Note for the admin (optional)", manageEmailRequired: "Enter your email and the verification code first.", manageRequestSubmit: "Apply changes with the code", manageRequestDeleteButton: "Submit removal request", manageRequestWorking: "Submitting…",
      manageRequestDone: "Your changes were applied and the admin was notified.", manageRequestDeleteDone: "Your removal was applied and the admin was notified.", manageErrorPrefix: "Not saved: ", manageTimeoutError: "The server didn't respond in time. Check your connection and reload the page.", manageClaimLink: "Are you the owner? Edit or remove this listing"
    },
    fa: {
      manageTitle: "مدیریت کسب‌وکار", manageIntro: "از این صفحه می‌توانید اطلاعات کسب‌وکارتان را ویرایش کنید یا آن را از فهرست حذف کنید.",
      manageLoading: "در حال بررسی لینک مدیریت…", manageInvalidLink: "این لینک مدیریت معتبر نیست. لینک را کامل و همان‌طور که دریافت کرده‌اید باز کنید.",
      manageIncompleteLink: "شناسهٔ کسب‌وکار در لینک نیست. از صفحهٔ کسب‌وکار روی «درخواست ویرایش یا حذف» بزنید.",
      manageNetworkError: "ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.", manageLoadError: "بارگذاری اطلاعات این کسب‌وکار ممکن نشد.",
      manageOwnerBadge: "لینک مدیریت معتبر است", manageRequestBadge: "درخواست ویرایش یا حذف",
      manageSummaryId: "شناسه", manageSummaryCity: "شهر / استان", manageSummaryCategory: "دسته‌بندی", manageViewPage: "مشاهدهٔ صفحهٔ عمومی کسب‌وکار",
      manageEditTitle: "ویرایش اطلاعات", manageEditHint: "نام، آدرس، توضیحات، دسته‌بندی، تلفن، کد پستی، مختصات و تگ‌ها را می‌توانید تغییر دهید. برای جابه‌جایی به شهر دیگر با ما تماس بگیرید.",
      manageNameFa: "نام کسب‌وکار (فارسی)", manageNameEn: "نام کسب‌وکار (English)", manageAddressFa: "آدرس (فارسی)", manageAddressEn: "آدرس (English)",
      manageDescriptionFa: "توضیحات (فارسی)", manageDescriptionEn: "توضیحات (English)", managePhone: "شماره تماس", managePostal: "کد پستی ۱۰ رقمی",
      manageLat: "عرض جغرافیایی (lat)", manageLng: "طول جغرافیایی (lng)", manageTags: "تگ‌ها (با کاما جدا کنید)", manageSave: "ذخیرهٔ تغییرات", manageSaving: "در حال ذخیره…",
      manageSaved: "تغییرات ذخیره و منتشر شد.", manageUnchanged: "چیزی تغییر نکرده بود؛ تغییری ذخیره نشد.", manageViewUpdated: "مشاهدهٔ صفحهٔ کسب‌وکار",
      manageDangerTitle: "حذف کسب‌وکار", manageDangerCopy: "با حذف، این کسب‌وکار از فهرست شهر، جست‌وجو و نقشه برداشته می‌شود. مدیر می‌تواند آن را از لاگ بازگرداند، اما لینک مدیریت شما دیگر کار نمی‌کند.",
      manageDeleteConfirmLabel: "برای تأیید، کلمهٔ DELETE را بنویسید", manageDeleteButton: "حذف قطعی کسب‌وکار", manageDeleting: "در حال حذف…", manageDeletedTitle: "این کسب‌وکار حذف شد", manageDeletedNote: "ممکن است چند دقیقه طول بکشد تا از فهرست شهرها و جست‌وجو هم پاک شود.",
      manageBackHome: "بازگشت به صفحهٔ اصلی",
      manageRequestTitle: "درخواست ویرایش یا حذف", manageRequestCopy: "این کسب‌وکار لینک مدیریت ندارد چون اطلاعاتش از نقشهٔ OpenStreetMap آمده است. برای ویرایش یا حذف، ایمیل خود را وارد کنید تا کد تأیید ۶ رقمی برایتان ایمیل شود. با وارد کردن کد، تغییر مستقیم اعمال می‌شود و به مدیر سایت هم اطلاع داده می‌شود.",
      manageVerifyTitle: "تأیید با ایمیل", manageEmailLabel: "نشانی ایمیل", manageSendCode: "ارسال کد تأیید", manageSendingCode: "در حال ارسال کد…",
      manageCodeSent: "کد تأیید به {email} فرستاده شد. تا ۱۵ دقیقه معتبر است.", manageCodeLabel: "کد تأیید ۶ رقمی", manageNoteLabel: "توضیح برای مدیر (اختیاری)", manageEmailRequired: "برای ادامه، ایمیل و کد تأیید را وارد کنید.", manageRequestSubmit: "ثبت تغییرات با کد تأیید", manageRequestDeleteButton: "ثبت درخواست حذف", manageRequestWorking: "در حال ثبت…",
      manageRequestDone: "تغییرات شما اعمال شد و به مدیر اطلاع داده شد.", manageRequestDeleteDone: "درخواست حذف شما اعمال شد و به مدیر اطلاع داده شد.", manageErrorPrefix: "ذخیره نشد: ", manageTimeoutError: "سرور به‌موقع پاسخ نداد. اتصال اینترنت را بررسی کنید و صفحه را دوباره باز کنید.", manageClaimLink: "صاحب این کسب‌وکار هستید؟ ویرایش یا حذف آن"
    }
  };
  Object.assign(translations.en, manageTranslations.en);
  Object.assign(translations.fa, manageTranslations.fa);

  function getSavedLanguage() {
    const requested = new URLSearchParams(window.location.search).get("lang");
    if (requested === "fa" || requested === "en") return requested;
    try {
      const saved = localStorage.getItem("tehran-local-language");
      return saved === "fa" || saved === "en" ? saved : defaultConfig.defaultLang;
    } catch (error) {
      return defaultConfig.defaultLang;
    }
  }

  let current = getSavedLanguage();

  function translate(key) {
    if (key === "brand") {
      const config = window.CONFIG || defaultConfig;
      return config.siteName && config.siteName[current] || config.siteName && config.siteName.en || translations.en.brand;
    }
    return (translations[current] && translations[current][key]) || translations.en[key] || key;
  }

  function apply() {
    document.documentElement.lang = current;
    document.documentElement.dir = current === "fa" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach(function (element) {
      element.textContent = translate(element.dataset.i18n);
    });
    document.querySelectorAll("[data-lang-content]").forEach(function (element) {
      element.hidden = element.dataset.langContent !== current;
    });
    const config = window.CONFIG || defaultConfig;
    document.querySelectorAll("[data-config-email]").forEach(function (element) {
      element.textContent = config.contactEmail || "";
      element.href = "mailto:" + (config.contactEmail || "");
    });
    document.querySelectorAll("[data-config-phone]").forEach(function (element) {
      element.textContent = config.contactPhone || "";
      element.href = "tel:" + String(config.contactPhone || "").replace(/[^\d+]/g, "");
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach(function (element) {
      element.setAttribute("placeholder", translate(element.dataset.i18nPlaceholder));
    });
    document.querySelectorAll("[data-i18n-aria-label]").forEach(function (element) {
      element.setAttribute("aria-label", translate(element.dataset.i18nAriaLabel));
    });
    document.querySelectorAll("[data-lang-switch]").forEach(function (button) {
      const selected = button.dataset.langSwitch === current;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("selected", selected);
    });
  }

  function set(language) {
    if (language !== "fa" && language !== "en") return;
    current = language;
    try {
      localStorage.setItem("tehran-local-language", current);
    } catch (error) {
      // Language switching still works for this page when storage is unavailable.
    }
    const params = new URLSearchParams(window.location.search);
    params.set("lang", current);
    window.history.replaceState(null, "", window.location.pathname + "?" + params.toString() + window.location.hash);
    apply();
    window.dispatchEvent(new CustomEvent("languagechange", { detail: { language: current } }));
  }

  document.addEventListener("click", function (event) {
    const button = event.target.closest("[data-lang-switch]");
    if (button) set(button.dataset.langSwitch);
  });

  window.I18N = { apply: apply, set: set, t: translate, getLanguage: function () { return current; } };
  apply();

  fetch("config.json")
    .then(function (response) {
      if (!response.ok) throw new Error("Configuration request failed with status " + response.status);
      return response.json();
    })
    .then(function (config) {
      window.CONFIG = config;
      let saved;
      try {
        saved = localStorage.getItem("tehran-local-language");
      } catch (error) {
        saved = null;
      }
      const requested = new URLSearchParams(window.location.search).get("lang");
      if (requested !== "fa" && requested !== "en" && !saved && (config.defaultLang === "fa" || config.defaultLang === "en")) {
        current = config.defaultLang;
      }
      apply();
      document.querySelectorAll("[data-i18n]").forEach(function (element) {
        if (element.dataset.i18n === "brand") element.textContent = translate("brand");
      });
      const socialSiteName = document.querySelector('meta[property="og:site_name"]');
      if (socialSiteName && config.siteName) {
        socialSiteName.content = config.siteName[current] || config.siteName.en;
      }
      if (window.SEO) window.SEO.setCanonical();
      window.dispatchEvent(new CustomEvent("languagechange", { detail: { language: current } }));
    })
    .catch(function (error) {
      window.CONFIG = defaultConfig;
      console.error("Unable to load site configuration:", error);
    });
})();
