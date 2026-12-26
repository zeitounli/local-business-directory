#!/usr/bin/env node
/**
 * fix-categories.js
 * یک‌بار اجرا: همه‌ی fa.category فارسی را به انگلیسی تبدیل می‌کند.
 * idempotent — اجرای مکرر بی‌خطر است.
 */
const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "..", "data", "businesses.json");

// نگاشت category فارسی → انگلیسی
const CATEGORY_MAP = {
  "آرایشگاه": "Barbershop",
  "آرایشگاه مردانه": "Barbershop",
  "پیرایش": "Barbershop",
  "کافه": "Café",
  "کافی شاپ": "Café",
  "قهوه‌فروشی": "Coffee Shop",
  "چای‌خانه": "Tea House",
  "رستوران": "Restaurant",
  "آشپزخانه": "Restaurant",
  "فست‌فود": "Fast Food",
  "کبابی": "Kebab House",
  "پیتزا فروشی": "Pizza Shop",
  "ساندویچ فروشی": "Sandwich Shop",
  "قنادی": "Pastry Shop",
  "نانوایی": "Bakery",
  "نان": "Bakery",
  "سوپرمارکت": "Supermarket",
  "خواربار فروشی": "Grocery Store",
  "میوه و سبزی‌فروشی": "Fruits & Vegetables",
  "قصابی": "Butcher",
  "مرغ و ماهی فروشی": "Poultry & Fish",
  "لبنیات فروشی": "Dairy Shop",
  "عطاری": "Herbal Shop",
  "ادویه‌فروشی": "Spice Shop",
  "خشکبار فروشی": "Nuts & Dried Fruits",
  "نوشیدنی فروشی": "Beverage Store",
  "برنج‌فروشی": "Rice Store",
  "آبمیوه و بستنی": "Juice & Ice Cream",
  "پوشاک": "Clothing",
  "کفش فروشی": "Shoe Store",
  "کیف فروشی": "Bag Store",
  "پوشاک ورزشی": "Sportswear",
  "لباس عروس": "Bridal Shop",
  "پارچه فروشی": "Fabric Store",
  "خیاطی": "Tailor",
  "طلا و جواهر": "Jewelry",
  "ساعت فروشی": "Watch Shop",
  "عینک فروشی": "Optical Store",
  "لوازم آرایشی و بهداشتی": "Cosmetics",
  "عطر و ادکلن": "Perfume Shop",
  "لوازم خانگی": "Home Appliances",
  "لوازم آشپزخانه": "Kitchenware",
  "مبلمان و دکوراسیون": "Furniture",
  "فرش و موکت": "Carpet Store",
  "پرده و پارچه": "Curtains",
  "لوازم برقی": "Electronics",
  "موبایل فروشی": "Mobile Shop",
  "کامپیوتر و لپ‌تاپ": "Computer Store",
  "کتاب فروشی": "Bookstore",
  "لوازم‌التحریر": "Stationery",
  "اسباب‌بازی": "Toy Store",
  "گل فروشی": "Flower Shop",
  "هدیه فروشی": "Gift Shop",
  "لوازم ورزشی": "Sports Equipment",
  "دوچرخه فروشی": "Bicycle Shop",
  "سالن زیبایی": "Beauty Salon",
  "خالکوبی": "Tattoo Studio",
  "ماساژ": "Massage",
  "حمام و سونا": "Bathhouse / Spa",
  "خشکشویی": "Dry Cleaner",
  "لباسشویی": "Laundry",
  "تعمیرگاه خودرو": "Auto Repair",
  "تعمیرگاه": "Auto Repair",
  "تعمیرگاه موتورسیکلت": "Motorcycle Repair",
  "لوازم یدکی خودرو": "Auto Parts",
  "لاستیک فروشی": "Tire Shop",
  "تعمیر لوازم خانگی": "Appliance Repair",
  "تعمیر موبایل": "Phone Repair",
  "تعمیر کامپیوتر": "Computer Repair",
  "تعمیر ساعت": "Watch Repair",
  "کلید سازی": "Locksmith",
  "تعمیر کفش": "Shoe Repair",
  "عکاسی": "Photography",
  "چاپ و تبلیغات": "Printing",
  "تایپ و ترجمه": "Typing & Translation",
  "حسابداری": "Accounting",
  "وکالت": "Lawyer",
  "مهندسی و معماری": "Engineering",
  "مشاور املاک": "Real Estate",
  "بیمه": "Insurance",
  "صرافی": "Exchange",
  "خدمات بانکی": "Banking",
  "خدمات پستی": "Postal",
  "نظافت منزل": "Home Cleaning",
  "داروخانه": "Pharmacy",
  "پزشک عمومی": "Doctor",
  "دندانپزشکی": "Dentist",
  "متخصص قلب": "Cardiologist",
  "متخصص اطفال": "Pediatrician",
  "متخصص پوست": "Dermatologist",
  "متخصص زنان": "Gynecologist",
  "متخصص چشم": "Ophthalmologist",
  "فیزیوتراپی": "Physiotherapy",
  "آزمایشگاه": "Laboratory",
  "رادیولوژی": "Radiology",
  "سونوگرافی": "Sonography",
  "کلینیک": "Clinic",
  "بیمارستان": "Hospital",
  "دامپزشکی": "Veterinary",
  "روانشناسی": "Psychology",
  "مشاوره خانواده": "Family Counseling",
  "طب سنتی": "Traditional Medicine",
  "مامایی": "Midwifery",
  "مهدکودک": "Kindergarten",
  "دبستان / دبیرستان": "School",
  "آموزشگاه زبان": "Language School",
  "آموزشگاه رانندگی": "Driving School",
  "آموزشگاه موسیقی": "Music School",
  "آموزشگاه هنر": "Art School",
  "آموزشگاه کامپیوتر": "Computer School",
  "آموزشگاه کنکور": "Test Prep",
  "آموزشگاه فنی‌وحرفه‌ای": "Vocational School",
  "مربی خصوصی": "Private Tutor",
  "مشاوره تحصیلی": "Educational Consulting",
  "باشگاه بدنسازی": "Gym",
  "استخر": "Swimming Pool",
  "باشگاه ورزشی": "Sports Club",
  "زمین فوتبال": "Football Field",
  "سالن ورزشی": "Sports Hall",
  "باشگاه رزمی": "Martial Arts",
  "باشگاه یوگا": "Yoga Studio",
  "باشگاه پیلاتس": "Pilates Studio",
  "شهربازی": "Amusement Park",
  "پارک بازی": "Playground",
  "سینما": "Cinema",
  "تئاتر": "Theater",
  "موزه": "Museum",
  "گالری هنری": "Art Gallery",
  "نمایشگاه خودرو": "Car Dealership",
  "کارواش": "Car Wash",
  "پارکینگ": "Parking",
  "تاکسی سرویس": "Taxi Service",
  "اجاره خودرو": "Car Rental",
  "موتورسیکلت فروشی": "Motorcycle Shop",
  "باربری": "Moving Company",
  "هتل": "Hotel",
  "هتل آپارتمان": "Hotel Apartment",
  "مهمان‌پذیر": "Guest House",
  "مسافرخانه": "Inn",
  "اقامتگاه بوم‌گردی": "Eco-lodge",
  "آژانس مسافرتی": "Travel Agency",
  "تور گردشگری": "Tour Operator",
  "دفتر شرکت": "Company Office",
  "دفتر فنی": "Technical Office",
  "دفتر معماری": "Architecture Office",
  "دفتر مهندسی": "Engineering Office",
  "دفتر حسابداری": "Accounting Office",
  "دفتر وکالت": "Law Office",
  "دفتر بیمه": "Insurance Office",
  "دفتر استخدام": "Employment Agency",
  "چاپخانه": "Printing House",
  "انتشارات": "Publisher",
  "خبرگزاری": "News Agency",
  "کارگاه تولیدی": "Workshop",
  "کارگاه چوب": "Wood Workshop",
  "کارگاه فلز": "Metal Workshop",
  "کارگاه خیاطی": "Sewing Workshop",
  "کارگاه کفش": "Shoe Workshop",
  "کارگاه طلا": "Gold Workshop",
  "کارگاه سفال": "Pottery Workshop",
  "کارگاه شیشه": "Glass Workshop",
  "کارگاه برق": "Electrical Workshop",
  "کارگاه لوله‌کشی": "Plumbing Workshop",
  "کارگاه جوشکاری": "Welding Workshop",
  "کارگاه چاپ": "Printing Workshop",
  "کارگاه قالی‌بافی": "Carpet Weaving",
  "پمپ بنزین": "Gas Station",
  "پمپ گاز": "Gas Station",
  "جایگاه گاز": "Gas Station",
  "جایگاه سوخت": "Gas Station"
};

function normalizeCategory(cat) {
  if (typeof cat !== "string") return cat;
  const trimmed = cat.trim();
  return CATEGORY_MAP[trimmed] || trimmed;
}

const PROVINCES_DIR = path.join(__dirname, "..", "data", "provinces");

function fixFile(file) {
  if (!fs.existsSync(file)) {
    console.error(`❌ File not found: ${file}`);
    return null;
  }

  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    console.error(`❌ Invalid JSON: ${err.message}`);
    return null;
  }

  if (!Array.isArray(data)) {
    console.error(`❌ Root must be a JSON array: ${file}`);
    return null;
  }

  let fixedFa = 0;
  let fixedEn = 0;

  data.forEach((business) => {
    if (!business || typeof business !== "object") return;

    if (business.fa && typeof business.fa === "object" && business.fa.category) {
      const before = business.fa.category;
      const after = normalizeCategory(before);
      if (after !== before) {
        business.fa.category = after;
        fixedFa++;
      }
    }

    if (business.en && typeof business.en === "object" && business.en.category) {
      const before = business.en.category;
      const after = normalizeCategory(before);
      if (after !== before) {
        business.en.category = after;
        fixedEn++;
      }
    }
  });

  if (fixedFa || fixedEn) {
    fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8");
  }

  return { total: data.length, fixedFa, fixedEn, changed: fixedFa + fixedEn > 0 };
}

function main() {
  const files = [DATA_FILE];
  if (fs.existsSync(PROVINCES_DIR)) {
    fs.readdirSync(PROVINCES_DIR)
      .filter((name) => /^IR-\d\d\.json$/.test(name))
      .sort()
      .forEach((name) => files.push(path.join(PROVINCES_DIR, name)));
  }

  let grandTotal = 0;
  let grandFa = 0;
  let grandEn = 0;
  let failed = false;

  files.forEach((file) => {
    const result = fixFile(file);
    if (!result) {
      failed = true;
      return;
    }
    grandTotal += result.total;
    grandFa += result.fixedFa;
    grandEn += result.fixedEn;
    if (result.changed) {
      console.log(`${path.relative(path.join(__dirname, ".."), file)}: fa ${result.fixedFa}, en ${result.fixedEn}`);
    }
  });

  console.log(`✅ Done. Files: ${files.length}, total records: ${grandTotal}`);
  console.log(`   fa.category fixed: ${grandFa}`);
  console.log(`   en.category fixed: ${grandEn}`);
  if (failed) process.exit(1);
}

main();
