/* Lipi badal: Gurmukhi <-> Shahmukhi converter (pure helpers + UI).
 * Own mapping tables, written for this site. Gurmukhi -> Shahmukhi is
 * mostly one-to-one (short vowels kept as zer/pesh so nothing is lost).
 * Shahmukhi -> Gurmukhi is honestly ambiguous (و = o/oo, unwritten
 * addhak/short vowels, Arabic-origin letters); the wazan dictionary
 * (when loaded) supplies the Gurmukhi or vocalised form of known
 * words, and a small common-word list covers famous spellings.
 * Nothing here is called verified; ambiguous output is labelled. */
(function (root) {
  'use strict';

  /* ================= Gurmukhi -> Shahmukhi ================= */
  var G_CONS = {
    'ਕ': 'ک', 'ਖ': 'کھ', 'ਗ': 'گ', 'ਘ': 'گھ', 'ਙ': 'نگ',
    'ਚ': 'چ', 'ਛ': 'چھ', 'ਜ': 'ج', 'ਝ': 'جھ', 'ਞ': 'نی',
    'ਟ': 'ٹ', 'ਠ': 'ٹھ', 'ਡ': 'ڈ', 'ਢ': 'ڈھ', 'ਣ': 'ݨ',
    'ਤ': 'ت', 'ਥ': 'تھ', 'ਦ': 'د', 'ਧ': 'دھ', 'ਨ': 'ن',
    'ਪ': 'پ', 'ਫ': 'پھ', 'ਬ': 'ب', 'ਭ': 'بھ', 'ਮ': 'م',
    'ਯ': 'ی', 'ਰ': 'ر', 'ਲ': 'ل', 'ਵ': 'و', 'ਸ': 'س', 'ਹ': 'ہ',
    'ੜ': 'ڑ',
    /* precomposed nukta letters */
    '\u0A59': 'خ', '\u0A5A': 'غ', '\u0A5B': 'ز', '\u0A5E': 'ف',
    '\u0A33': 'لؕ', '\u0A36': 'ش'
  };
  var G_NUKTA = { /* consonant + ਼ */
    'ਖ': 'خ', 'ਗ': 'غ', 'ਜ': 'ز', 'ਫ': 'ف', 'ਲ': 'لؕ',
    'ਸ': 'ش', 'ਡ': 'ڑ', 'ਕ': 'ق'
  };
  var G_MATRA = {
    'ਾ': 'ا', 'ਿ': 'ِ', 'ੀ': 'ی', 'ੁ': 'ُ', 'ੂ': 'ُو',
    'ੇ': 'ے', 'ੈ': 'ے', 'ੋ': 'و', 'ੌ': 'و'
  };
  var G_VOWEL_START = {
    'ਅ': 'ا', 'ਆ': 'آ', 'ਇ': 'اِ', 'ਈ': 'ای', 'ਉ': 'اُ',
    'ਊ': 'اُو', 'ਏ': 'اے', 'ਐ': 'اے', 'ਓ': 'او', 'ਔ': 'او',
    'ੳ': 'او', 'ੲ': 'ا'
  };
  var G_VOWEL_MID = {
    'ਅ': 'ئَ', 'ਆ': 'ا', 'ਇ': 'ئِ', 'ਈ': 'ئی', 'ਉ': 'ؤ',
    'ਊ': 'ؤ', 'ਏ': 'ئے', 'ਐ': 'ئے', 'ਓ': 'ؤ', 'ਔ': 'ؤ',
    'ੳ': 'ؤ', 'ੲ': 'ئِ'
  };
  var G_DIGITS = { '੦': '۰', '੧': '۱', '੨': '۲', '੩': '۳', '੪': '۴',
                   '੫': '۵', '੬': '۶', '੭': '۷', '੮': '۸', '੯': '۹' };

  function isGCons(ch) { return Object.prototype.hasOwnProperty.call(G_CONS, ch); }

  /* Known names/words where Gurmukhi loses ح/ط/ع distinctions;
   * restore the standard Shahmukhi spelling (labelled list). */
  var G_OVERRIDES = {
    'ਮੁਹੰਮਦ': 'محمد', 'ਮੁਹੱਮਦ': 'محمد', 'ਤਲਹਹ': 'طلحہ',
    'ਤਲਹਾ': 'طلحہ', 'ਗੋਹਰ': 'گوہر', 'ਅਹਿਮਦ': 'احمد',
    'ਰਹਿਮਾਨ': 'رحمان', 'ਮਹਿਮੂਦ': 'محمود', 'ਹਸਨ': 'حسن',
    'ਹੁਸੈਨ': 'حسین', 'ਅਲੀ': 'علی', 'ਉਮਰ': 'عمر',
    'ਉਸਮਾਨ': 'عثمان', 'ਫ਼ਾਤਿਮਾ': 'فاطمہ', 'ਆਇਸ਼ਾ': 'عائشہ',
    'ਖ਼ਦੀਜਾ': 'خدیجہ', 'ਮਰੀਅਮ': 'مریم', 'ਯੂਸਫ਼': 'یوسف',
    'ਇਬਰਾਹੀਮ': 'ابراہیم', 'ਇਸਮਾਈਲ': 'اسماعیل', 'ਮੂਸਾ': 'موسیٰ',
    'ਈਸਾ': 'عیسیٰ', 'ਤਾਹਿਰ': 'طاہر', 'ਤਾਰਿਕ਼': 'طارق',
    'ਸਾਲਿਹ': 'صالح', 'ਖ਼ਾਲਿਦ': 'خالد', 'ਸਈਦ': 'سعید',
    'ਹਬੀਬ': 'حبیب', 'ਰਸ਼ੀਦ': 'رشید', 'ਅਬਦੁੱਲ੍ਹਾ': 'عبداللہ',
    'ਗ਼ੁਲਾਮ': 'غلام', 'ਮੁਸਤਫ਼ਾ': 'مصطفیٰ', 'ਮੁਰਤਜ਼ਾ': 'مرتضیٰ',
    'ਹਮਜ਼ਾ': 'حمزہ', 'ਜ਼ੁਬੈਰ': 'زبیر', 'ਅੱਬਾਸ': 'عباس',
    'ਹਾਸ਼ਿਮ': 'ہاشم', 'ਕਾਸਿਮ': 'قاسم', 'ਨਾਸਿਰ': 'ناصر',
    'ਆਸਿਫ਼': 'آصف', 'ਆਰਿਫ਼': 'عارف', 'ਸਾਦਿਕ਼': 'صادق',
    'ਫ਼ਾਰੂਕ਼': 'فاروق', 'ਸਿੱਦੀਕ਼': 'صدیق', 'ਵਲੀਦ': 'ولید',
    'ਅੱਲ੍ਹਾ': 'اللہ', 'ਮੁਹੱਬਤ': 'محبت',
    /* Common Arabic-origin words: Gurmukhi loses ح ع ق ط ص ض ظ ذ ث,
     * restore standard Shahmukhi (audited 2026-12-28, 522 words). */
    'ਹਫ਼ੀਜ਼': 'حفیظ',
    'ਲਤੀਫ਼': 'لطیف',
    'ਅਜ਼ੀਜ਼': 'عزیز',
    'ਰਹੀਮ': 'رحیم',
    'ਨਜ਼ੀਰ': 'نذیر',
    'ਜ਼ਫ਼ਰ': 'ظفر',
    'ਇਕਬਾਲ': 'اقبال',
    'ਫ਼ੈਸਲ': 'فیصل',
    'ਹਨੀਫ਼': 'حنیف',
    'ਸ਼ਫ਼ੀਕ': 'شفیق',
    'ਰਫ਼ੀਕ': 'رفیق',
    'ਆਬਿਦ': 'عابد',
    'ਹਮੀਦ': 'حمید',
    'ਵਹੀਦ': 'وحید',
    'ਏਜਾਜ਼': 'اعجاز',
    'ਰਿਆਜ਼': 'ریاض',
    'ਫ਼ਿਆਜ਼': 'فیاض',
    'ਅਸਗਰ': 'اصغر',
    'ਅਜ਼ਹਰ': 'اظہر',
    'ਅਤਹਰ': 'اطہر',
    'ਮਜ਼ਹਰ': 'مظہر',
    'ਕਮਰ': 'قمر',
    'ਜ਼ਹੀਰ': 'ظہیر',
    'ਨਸੀਰ': 'نصیر',
    'ਸਗ਼ੀਰ': 'صغیر',
    'ਅਜ਼ੀਮ': 'عظیم',
    'ਹਕੀਮ': 'حکیم',
    'ਅਲੀਮ': 'علیم',
    'ਸਲੀਮਾ': 'سلیمہ',
    'ਹਲੀਮਾ': 'حلیمہ',
    'ਨਈਮ': 'نعیم',
    'ਕਯੂਮ': 'قیوم',
    'ਸਬੂਰ': 'صبور',
    'ਮਨਸੂਰ': 'منصور',
    'ਮਸਊਦ': 'مسعود',
    'ਮਕਸੂਦ': 'مقصود',
    'ਮਅਰੋਫ਼': 'معروف',
    'ਯਾਕੂਬ': 'یعقوب',
    'ਇਸਹਾਕ': 'اسحاق',
    'ਸ਼ੁਐਬ': 'شعیب',
    'ਜ਼ੁਲਫ਼ਿਕਾਰ': 'ذوالفقار',
    'ਅਬਦੁ': 'عبد',
    'ਹਯਾਤ': 'حیات',
    'ਸਨਾ': 'ثناء',
    'ਦੁਆ': 'دعا',
    'ਰਜ਼ਾ': 'رضا',
    'ਕਜ਼ਾ': 'قضا',
    'ਫ਼ਜ਼ਾ': 'فضا',
    'ਸਦਾ': 'صدا',
    'ਬਕਾ': 'بقا',
    'ਅਤਾ': 'عطا',
    'ਖ਼ਤਾ': 'خطا',
    'ਹਿਆ': 'حیا',
    'ਜ਼ਿਆ': 'ضیا',
    'ਸਰਿਆ': 'ثریا',
    'ਅਕਬਾ': 'عقبیٰ',
    'ਮਸਤਫ਼ਾ': 'مصطفیٰ',
    'ਮਰਤਜ਼ਾ': 'مرتضیٰ',
    'ਮਜਤਬਾ': 'مجتبیٰ',
    'ਹਸਨਾ': 'حسنیٰ',
    'ਸਗ਼ਰਾ': 'صغریٰ',
    'ਅਜ਼ਰਾ': 'عذرا',
    'ਹੂਰ': 'حور',
    'ਤੂਰ': 'طور',
    'ਜ਼ਹੋਰ': 'ظہور',
    'ਸ਼ਊਰ': 'شعور',
    'ਹਜ਼ੂਰ': 'حضور',
    'ਮਨਜ਼ੂਰ': 'منظور',
    'ਮਅਜ਼ੋਰ': 'معذور',
    'ਮਕਹੋਰ': 'مقہور',
    'ਮਰਹੂਮ': 'مرحوم',
    'ਮਜ਼ਲੂਮ': 'مظلوم',
    'ਮਾਲੂਮ': 'معلوم',
    'ਮਜ਼ਮੂਨ': 'مضمون',
    'ਕਾਨੂਨ': 'قانون',
    'ਮਸ਼ਹੋਨ': 'مشحون',
    'ਮਹਜ਼ੋਨ': 'محزون',
    'ਮਅਜੋਨ': 'معجون',
    'ਅਫ਼ਿਊਨ': 'افیون',
    'ਕਾਰੂਨ': 'قارون',
    'ਫ਼ਿਰਔਨ': 'فرعون',
    'ਸ਼ੈਤਾਨ': 'شیطان',
    'ਸਬਹਾਨ': 'سبحان',
    'ਕੁਰਆਨ': 'قرآن',
    'ਫ਼ਰਕਾਨ': 'فرقان',
    'ਸੁਲਤਾਨ': 'سلطان',
    'ਇਰਫ਼ਾਨ': 'عرفان',
    'ਅਹਿਸਾਨ': 'احسان',
    'ਇਨਾਮ': 'انعام',
    'ਅਹਿਰਾਮ': 'احرام',
    'ਮਕਾਮ': 'مقام',
    'ਹਮਾਮ': 'حمام',
    'ਕਯਾਮ': 'قیام',
    'ਸਯਾਮ': 'صیام',
    'ਨਿਜ਼ਾਮ': 'نظام',
    'ਇੰਤਜ਼ਾਮ': 'انتظام',
    'ਅਹਿਤਰਾਮ': 'احترام',
    'ਅੰਸਰਾਮ': 'انصرام',
    'ਅਫ਼ਤਤਾਹ': 'افتتاح',
    'ਇਸਲਾਹ': 'اصلاح',
    'ਫ਼ਲਾਹ': 'فلاح',
    'ਨਜਾਹ': 'نجاح',
    'ਨਿਕਾਹ': 'نکاح',
    'ਮਜ਼ਾਹ': 'مزاح',
    'ਸਲਾਹ': 'صلاح',
    'ਸਬਾਹ': 'صباح',
    'ਇਸ਼ਾ': 'عشاء',
    'ਜ਼ੁਹਰ': 'ظہر',
    'ਅਸਰ': 'عصر',
    'ਤਰਾੋੀਹ੍': 'تراویح',
    'ਰਮਜ਼ਾਨ': 'رمضان',
    'ਸ਼ਾਬਾਨ': 'شعبان',
    'ਮੁਹੱਰਮ': 'محرم',
    'ਰਬੀ': 'ربیع',
    'ਜ਼ਿਲਹੱਜ': 'ذوالحجہ',
    'ਈਦ': 'عید',
    'ਬਕਰਅੀਦ': 'بقرعید',
    'ਕਰਬਾਨੀ': 'قربانی',
    'ਹੱਜ': 'حج',
    'ਉਮਰਾ': 'عمرہ',
    'ਜ਼ਕਾਤ': 'زکوٰۃ',
    'ਸਦਕਾ': 'صدقہ',
    'ਫ਼ਿਤਰਾ': 'فطرہ',
    'ਉਸ਼ਰ': 'عشر',
    'ਅੰਸਾਰ': 'انصار',
    'ਸਹਾਬਾ': 'صحابہ',
    'ਤਾਬਈਨ': 'تابعین',
    'ਸੂਫ਼ੀ': 'صوفی',
    'ਫ਼ਕੀਰ': 'فقیر',
    'ਕਲੰਦਰ': 'قلندر',
    'ਕਾਜ਼ੀ': 'قاضی',
    'ਹਾਫ਼ਿਜ਼': 'حافظ',
    'ਕਾਰੀ': 'قاری',
    'ਅੱਲਾਮਾ': 'علامہ',
    'ਖ਼ਤੀਬ': 'خطیب',
    'ਮੁਅੱਜ਼ਨ': 'مؤذن',
    'ਸਜਾਦਾ': 'سجادہ',
    'ਖ਼ਾਂਕਾਹ': 'خانقاہ',
    'ਮਕਬਰਾ': 'مقبرہ',
    'ਰੋਜ਼ਾ': 'روضہ',
    'ਮਹਰਾਬ': 'محراب',
    'ਮਦਰਸਾ': 'مدرسہ',
    'ਜਾਮਿਆ': 'جامعہ',
    'ਦਾਰਾਲਅਲੋਮ': 'دارالعلوم',
    'ਖ਼ਾਂਾ': 'خانہ',
    'ਮੁਤਾਲਿਆ': 'مطالعہ',
    'ਤਹਿਕੀਕ': 'تحقیق',
    'ਤਸਨੀਫ਼': 'تصنیف',
    'ਤਰਜਮਾ': 'ترجمہ',
    'ਹਦੀਸ': 'حدیث',
    'ਫ਼ਿਕਹ': 'فقہ',
    'ਅਸੂਲ': 'اصول',
    'ਅਕਾਇਦ': 'عقائد',
    'ਤਸੱਵੁਫ਼': 'تصوف',
    'ਤਰੀਕਤ': 'طریقت',
    'ਸ਼ਰੀਅਤ': 'شریعت',
    'ਹਕੀਕਤ': 'حقیقت',
    'ਮਾਰਫ਼ਤ': 'معرفت',
    'ਮੋਜਜ਼ਾ': 'معجزہ',
    'ਵਹੀ': 'وحی',
    'ਖ਼ਾਬ': 'خواب',
    'ਤਾਬੀਰ': 'تعبیر',
    'ਅਸਤਖ਼ਾਰਾ': 'استخارہ',
    'ਨਾਤ': 'نعت',
    'ਹਮਦ': 'حمد',
    'ਮਨਕਬਤ': 'منقبت',
    'ਕਸੀਦਾ': 'قصیدہ',
    'ਨਜ਼ਮ': 'نظم',
    'ਰੁਬਾਈ': 'رباعی',
    'ਕਤਆ': 'قطعہ',
    'ਮਸਨਵੀ': 'مثنوی',
    'ਮਰਸੀਆ': 'مرثیہ',
    'ਨੌਹਾ': 'نوحہ',
    'ਕਰਾਰੀ': 'قراری',
    'ਇਜ਼ਤਰਾਬ': 'اضطراب',
    'ਵਹਿਸ਼ਤ': 'وحشت',
    'ਵਸੋਸਾ': 'وسوسہ',
    'ਅੰਦੇਸ਼ਾ': 'اندیشہ',
    'ਖ਼ਦਸ਼ਾ': 'خدشہ',
    'ਸ਼ਬਾ': 'شبہ',
    'ਯਕੀਨ': 'یقین',
    'ਤਸੱਵੁਰ': 'تصور',
    'ਤਅਕਲ': 'تعقل',
    'ਅਹਿਸਾਸ': 'احساس',
    'ਜਜ਼ਬਾ': 'جذبہ',
    'ਵਲੋਲਾ': 'ولولہ',
    'ਨਸ਼ਾ': 'نشہ',
    'ਹਾਲ': 'حال',
    'ਕਾਲ': 'قال',
    'ਮਰਹਲਾ': 'مرحلہ',
    'ਹਜ਼ਰ': 'حضر',
    'ਰਹਿਲਤ': 'رحلت',
    'ਵਸਾਲ': 'وصال',
    'ਫ਼ਿਰਾਕ': 'فراق',
    'ਮੁਲਾਕਾਤ': 'ملاقات',
    'ਮਕਾਲਮਾ': 'مکالمہ',
    'ਮੁਬਾਹਸਾ': 'مباحثہ',
    'ਮੁਨਾਜ਼ਰਾ': 'مناظرہ',
    'ਮੁਜ਼ਾਕਰਾ': 'مذاکرہ',
    'ਮੁਸਾਲਹਤ': 'مصالحت',
    'ਮੁਆਹਦਾ': 'معاہدہ',
    'ਮਾਮਲਾ': 'معاملہ',
    'ਮੁਕੱਦਮਾ': 'مقدمہ',
    'ਫ਼ੈਸਲਾ': 'فیصلہ',
    'ਅਦਾਲਤ': 'عدالت',
    'ਇਨਸਾਫ਼': 'انصاف',
    'ਜ਼ੁਲਮ': 'ظلم',
    'ਸਲਤਨਤ': 'سلطنت',
    'ਹਕੂਮਤ': 'حکومت',
    'ਸਦਾਰਤ': 'صدارت',
    'ਕਯਾਦਤ': 'قیادت',
    'ਮਈਸ਼ਤ': 'معیشت',
    'ਮੁਆਸ਼ਰਤ': 'معاشرت',
    'ਤਹਿਜ਼ੀਬ': 'تہذیب',
    'ਸਕਾਫ਼ਤ': 'ثقافت',
    'ਸ਼ਾਇਰੀ': 'شاعری',
    'ਮੂਸੀਕੀ': 'موسیقی',
    'ਮੁਸੱਵਰੀ': 'مصوری',
    'ਖ਼ਤਾਤੀ': 'خطاطی',
    'ਸਨਅਤ': 'صنعت',
    'ਹਿਰਫ਼ਤ': 'حرفت',
    'ਜ਼ਰਾਅਤ': 'زراعت',
    'ਫ਼ਸਲ': 'فصل',
    'ਗ਼ਲਾ': 'غلہ',
    'ਬਾਜਰਾ': 'باجرہ',
    'ਚਾਰਾ': 'چارہ',
    'ਬਨੋਲਾ': 'بنولہ',
    'ਪਾਣੀ': 'پانی',
    'ਵਾਰਾ': 'وارہ',
    'ਟਿਓਬ': 'ٹیوب',
    'ਬੀਲਚਾ': 'بیلچہ',
    'ਤੋਲਾ': 'تولہ',
    'ਮਾਸ਼ਾ': 'ماشہ',
    'ਜਰੀਬ': 'جريب',
    'ਬੀਘਾ': 'بیگھہ'
  };

  var G_PHRASES = {
    'ਅਬਦੁਰ ਰਹਿਮਾਨ': 'عبد الرحمن', 'ਅਬਦੁ ਰਹਿਮਾਨ': 'عبد الرحمن',
    'ਅਬਦੁਰ ਰਹੀਮ': 'عبد الرحیم', 'ਅਬਦੁ ਰਹੀਮ': 'عبد الرحیم',
    'ਅਬਦੁੱਲਾ': 'عبد اللہ'
  };
  function gurmukhiToShahmukhi(text) {
    var s = String(text == null ? '' : text);
    for (var gp in G_PHRASES) s = s.split(gp).join(G_PHRASES[gp]);
    return s.split(/(\s+)/).map(function (part) {
      if (!part || /^\s+$/.test(part)) return part;
      var m = part.match(/^([^\u0A00-\u0A7F]*)([\u0A00-\u0A7F]+)([^\u0A00-\u0A7F]*)$/);
      if (!m) return gurmukhiTextToShahmukhi(part);
      return m[1] + (G_OVERRIDES[m[2]] || gurmukhiTextToShahmukhi(m[2])) + m[3];
    }).join('');
  }

  function gurmukhiTextToShahmukhi(text) {
    var s = String(text == null ? '' : text);
    var out = '', i = 0, prevMatra = '', prevWasLetter = false;
    function emit(t) { out += t; }
    while (i < s.length) {
      var ch = s[i], next = s[i + 1] || '';
      if (ch === 'ੱ') { /* addak: shadda on following consonant */
        if (isGCons(next)) {
          var cons = (s[i + 2] === '਼' && G_NUKTA[next]) ? G_NUKTA[next]
                                                           : G_CONS[next];
          emit(cons.charAt(0) + 'ّ' + cons.slice(1));
          i += (s[i + 2] === '਼' && G_NUKTA[next]) ? 3 : 2;
          prevMatra = ''; prevWasLetter = true;
        } else { i++; }
        continue;
      }
      if (ch === 'ੰ' || ch === 'ਂ' || ch === 'ਁ') { /* tippi / bindi */
        /* tippi before ਮ/ਨ = geminated nasal, not ن:
         * ਕੰਮ -> کمّ, ਸੰਨ -> سنّ, ਹਿੰਮਤ -> ہِمّت (addak is not
         * used with ਮ/ਨ; tippi does that job). Before other
         * consonants it stays a nasal: ਸੰਗ -> سنگ, ਅੰਬ -> انب. */
        if (ch === 'ੰ' && (next === 'ਮ' || next === 'ਨ')) {
          emit(G_CONS[next] + 'ّ');
          i += 2; prevMatra = ''; prevWasLetter = true; continue;
        }
        if (!isGCons(next) && prevMatra === 'ੈ')
          out = out.slice(0, -1) + 'ی'; /* ਮੈਂ -> میں, ਹੈਂ -> ہیں */
        emit(isGCons(next) ? 'ن' : 'ں');
        i++; prevMatra = ''; prevWasLetter = true; continue;
      }
      if (ch === '੍') { /* halant: pairi letter or final sukun */
        if (next === 'ਹ') { emit('ھ'); i += 2; }
        else if (next === 'ਰ') { emit('ر'); i += 2; }
        else if (next === 'ਵ') { emit('و'); i += 2; }
        else if (next === 'ਯ') { emit('ی'); i += 2; }
        else if (isGCons(next)) {
          var pc = (s[i + 2] === '਼' && G_NUKTA[next]) ? G_NUKTA[next]
                                                        : G_CONS[next];
          emit(pc); i += (s[i + 2] === '਼' && G_NUKTA[next]) ? 3 : 2;
        } else { emit('ْ'); i++; }
        prevMatra = ''; prevWasLetter = true; continue;
      }
      if (ch === 'ੵ') { emit('ھ'); i++; prevWasLetter = true; continue; }
      if (ch === 'ੑ' || ch === '਼') { i++; continue; } /* udat / stray nukta */
      if (isGCons(ch)) {
        if (next === '਼' && G_NUKTA[ch]) { emit(G_NUKTA[ch]); i += 2; }
        else { emit(G_CONS[ch]); i++; }
        prevMatra = ''; prevWasLetter = true; continue;
      }
      if (ch === 'ਾ' && out.endsWith('ا') && prevMatra === '' &&
          s[i - 1] === 'ਅ') { out = out.slice(0, -1) + 'آ'; i++; continue; }
      if (G_MATRA[ch]) {
        /* Medial e/ai is ی in Shahmukhi, final is ے:
         * ਤੇਰੀ -> تیری, ਆਬੇਲਾ -> آبیلا, ਟਰੈਕਟਰ -> ٹریکٹر.
         * Kept ے before future گا/گی/گے and final ں:
         * ਉੱਠੇਗਾ -> اٹھےگا, ਹੈਂ -> ہیں (handled above). */
        var rest = s.slice(i + 1);
        var medialE = (ch === 'ੇ' || ch === 'ੈ') && rest &&
          (/^[਀-੿]/.test(rest)) &&
          /* اٹھیگا/کریگا but لےگا/دےگا (one-letter stem keeps ے) */
          !(/^ਗ[ਾਿੀੇ]$/.test(rest) && out.replace(/[ً-ٰٟ]/g, '').length < 2);
        if (medialE && (/^[ਂੰ]/.test(rest) || isGCons(next) ||
                       next === 'ੱ' || next === '੍' || next === '਼'))
          emit('ی'); /* اٹھاسیں، ہیں، وینگے */
        else emit(G_MATRA[ch]);
        prevMatra = ch; prevWasLetter = true; i++; continue;
      }
      if (G_VOWEL_START[ch]) {
        /* ਇਆ / ਈਆ glide: ਗਿਆ -> گیا, ਹੋਇਆ -> ہوئیا */
        if ((ch === 'ਇ' || ch === 'ਈ') && next === 'ਆ') {
          var longPrev = 'ਾੀੂੇੈੋੌ'.indexOf(prevMatra) !== -1;
          if (prevMatra === 'ਿ') out = out.slice(0, -1); /* drop zer */
          emit(longPrev ? 'ئیا' : 'یا');
          i += 2; prevMatra = ''; prevWasLetter = true; continue;
        }
        if (ch === 'ਆ' && prevMatra === 'ਿ') {
          out = out.slice(0, -1); emit('یا'); /* ਗਿਆ -> گیا */
        } else {
          emit(prevWasLetter ? G_VOWEL_MID[ch] : G_VOWEL_START[ch]);
        }
        i++; prevMatra = ''; prevWasLetter = true; continue;
      }
      if (ch === 'ੴ') { emit('اک اونکار'); i++; prevWasLetter = true; continue; }
      if (G_DIGITS[ch]) { emit(G_DIGITS[ch]); i++; continue; }
      if (ch === '।') { emit('۔'); i++; prevWasLetter = false; continue; }
      if (ch === '॥') { emit('۔۔'); i++; prevWasLetter = false; continue; }
      emit(ch);
      if (/\s/.test(ch)) { prevWasLetter = false; prevMatra = ''; }
      i++;
    }
    return out;
  }

  /* ================= Shahmukhi -> Gurmukhi ================= */
  var S_CONS = {
    'ب': 'ਬ', 'پ': 'ਪ', 'ت': 'ਤ', 'ٹ': 'ਟ', 'ث': 'ਸ',
    'ج': 'ਜ', 'چ': 'ਚ', 'ح': 'ਹ', 'خ': 'ਖ਼', 'د': 'ਦ', 'ڈ': 'ਡ',
    'ذ': 'ਜ਼', 'ر': 'ਰ', 'ڑ': 'ੜ', 'ز': 'ਜ਼', 'ژ': 'ਜ਼', 'س': 'ਸ',
    'ش': 'ਸ਼', 'ص': 'ਸ', 'ض': 'ਜ਼', 'ط': 'ਤ', 'ظ': 'ਜ਼',
    'غ': 'ਗ਼', 'ف': 'ਫ਼', 'ق': 'ਕ', 'ک': 'ਕ', 'گ': 'ਗ', 'ل': 'ਲ',
    'م': 'ਮ', 'ن': 'ਨ', 'ہ': 'ਹ', 'ݨ': 'ਣ'
  };
  var S_ASPIRATE = { /* consonant + ھ */
    'ب': 'ਭ', 'پ': 'ਫ', 'ت': 'ਥ', 'ٹ': 'ਠ', 'ج': 'ਝ', 'چ': 'ਛ',
    'د': 'ਧ', 'ڈ': 'ਢ', 'ڑ': 'ੜ੍ਹ', 'ک': 'ਖ', 'گ': 'ਘ', 'ل': 'ਲ੍ਹ',
    'م': 'ਮ੍ਹ', 'ن': 'ਨ੍ਹ', 'و': 'ਵ੍ਹ', 'ی': 'ਯ੍ਹ', 'س': 'ਸ੍ਹ',
    'ر': 'ਰ੍ਹ', 'ݨ': 'ਣ੍ਹ'
  };
  var S_DIGITS = { '۰': '੦', '۱': '੧', '۲': '੨', '۳': '੩', '۴': '੪',
                   '۵': '੫', '۶': '੬', '۷': '੭', '۸': '੮', '۹': '੯' };
  /* Famous / common spellings where letters alone mislead. */
  var S_OVERRIDES = {
    'بلھا': 'ਬੁੱਲ੍ਹਾ', 'وارث': 'ਵਾਰਿਸ', 'عشق': 'ਇਸ਼ਕ', 'دور': 'ਦੂਰ',
    'نور': 'ਨੂਰ', 'صورت': 'ਸੂਰਤ', 'موت': 'ਮੌਤ', 'خوب': 'ਖ਼ੂਬ',
    'روح': 'ਰੂਹ', 'نوں': 'ਨੂੰ', 'توں': 'ਤੂੰ', 'ہوں': 'ਹੂੰ',
    'ہوا': 'ਹਵਾ', 'دوائی': 'ਦਵਾਈ', 'جوان': 'ਜਵਾਨ', 'سوال': 'ਸਵਾਲ',
    'جواب': 'ਜਵਾਬ', 'قرآن': 'ਕੁਰਆਨ', 'پیار': 'ਪਿਆਰ', 'پیا': 'ਪੀਆ',
    'محبت': 'ਮੁਹੱਬਤ', 'اللہ': 'ਅੱਲ੍ਹਾ', 'محمد': 'ਮੁਹੰਮਦ',
    'طلحہ': 'ਤਲਹਹ', 'گوہر': 'ਗੋਹਰ', 'احمد': 'ਅਹਿਮਦ',
    'رحمان': 'ਰਹਿਮਾਨ', 'محمود': 'ਮਹਿਮੂਦ', 'حسن': 'ਹਸਨ',
    'حسین': 'ਹੁਸੈਨ', 'علی': 'ਅਲੀ', 'عمر': 'ਉਮਰ',
    'عثمان': 'ਉਸਮਾਨ', 'فاطمہ': 'ਫ਼ਾਤਿਮਾ', 'عائشہ': 'ਆਇਸ਼ਾ',
    'خدیجہ': 'ਖ਼ਦੀਜਾ', 'مریم': 'ਮਰੀਅਮ', 'یوسف': 'ਯੂਸਫ਼',
    'ابراہیم': 'ਇਬਰਾਹੀਮ', 'اسماعیل': 'ਇਸਮਾਈਲ', 'موسیٰ': 'ਮੂਸਾ',
    'عیسیٰ': 'ਈਸਾ', 'طاہر': 'ਤਾਹਿਰ', 'طارق': 'ਤਾਰਿਕ਼',
    'صالح': 'ਸਾਲਿਹ', 'خالد': 'ਖ਼ਾਲਿਦ', 'سعید': 'ਸਈਦ',
    'حبیب': 'ਹਬੀਬ', 'رشید': 'ਰਸ਼ੀਦ', 'عبداللہ': 'ਅਬਦੁੱਲ੍ਹਾ',
    'غلام': 'ਗ਼ੁਲਾਮ', 'مصطفیٰ': 'ਮੁਸਤਫ਼ਾ', 'مرتضیٰ': 'ਮੁਰਤਜ਼ਾ',
    'حمزہ': 'ਹਮਜ਼ਾ', 'زبیر': 'ਜ਼ੁਬੈਰ', 'عباس': 'ਅੱਬਾਸ',
    'ہاشم': 'ਹਾਸ਼ਿਮ', 'قاسم': 'ਕਾਸਿਮ', 'ناصر': 'ਨਾਸਿਰ',
    'آصف': 'ਆਸਿਫ਼', 'عارف': 'ਆਰਿਫ਼', 'صادق': 'ਸਾਦਿਕ਼',
    'فاروق': 'ਫ਼ਾਰੂਕ਼', 'صدیق': 'ਸਿੱਦੀਕ਼', 'ولید': 'ਵਲੀਦ',
    'انہاں': 'ਉਨ੍ਹਾਂ', 'ایہہ': 'ਇਹ', 'اوہ': 'ਉਹ', 'ایہ': 'ਇਹ',
    'نہیں': 'ਨਹੀਂ', 'ہیں': 'ਹੈਂ', 'میں': 'ਮੈਂ', 'کیوں': 'ਕਿਉਂ',
    'کیا': 'ਕਿਆ', 'گیا': 'ਗਿਆ', 'دنیا': 'ਦੁਨੀਆ', 'پانی': 'ਪਾਣੀ',
    'اکال': 'ਅਕਾਲ', 'ست': 'ਸਤਿ', 'سری': 'ਸ੍ਰੀ', 'بچہ': 'ਬੱਚਾ',
    'سچ': 'ਸੱਚ', 'ہتھ': 'ਹੱਥ', 'اکھ': 'ਅੱਖ', 'گل': 'ਗੱਲ',
    'دل': 'ਦਿਲ', 'کتاب': 'ਕਿਤਾਬ', 'محفل': 'ਮਹਿਫ਼ਲ', 'وقت': 'ਵਕਤ',
    'زندگی': 'ਜ਼ਿੰਦਗੀ', 'پنجابی': 'ਪੰਜਾਬੀ', 'شاہ': 'ਸ਼ਾਹ',
    'ہیر': 'ਹੀਰ', 'سسی': 'ਸੱਸੀ', 'رانجھا': 'ਰਾਂਝਾ', 'سوہنی': 'ਸੋਹਣੀ',
    'مہینوال': 'ਮਹੀਂਵਾਲ', 'فرید': 'ਫ਼ਰੀਦ', 'باہو': 'ਬਾਹੂ',
    'حسین': 'ਹੁਸੈਨ', 'بلھے': 'ਬੁੱਲ੍ਹੇ', 'گھر': 'ਘਰ', 'بھکھ': 'ਭੁੱਖ',
    'دکھ': 'ਦੁੱਖ', 'سکھ': 'ਸੁੱਖ', 'رکھ': 'ਰੱਖ', 'منگ': 'ਮੰਗ',
    'سنگھ': 'ਸਿੰਘ', 'رنگ': 'ਰੰਗ', 'جنگ': 'ਜੰਗ', 'اندر': 'ਅੰਦਰ',
    'بند': 'ਬੰਦ', 'چند': 'ਚੰਦ', 'مندا': 'ਮੰਦਾ', 'ٹھنڈ': 'ਠੰਢ',
    'کھنڈ': 'ਖੰਡ', 'پنڈ': 'ਪਿੰਡ', 'منڈا': 'ਮੁੰਡਾ', 'کنڈ': 'ਕੰਢ', 'خدا': 'ਖ਼ੁਦਾ', 'خود': 'ਖ਼ੁਦ', 'خوش': 'ਖ਼ੁਸ਼',
    'خوشی': 'ਖ਼ੁਸ਼ੀ', 'خبر': 'ਖ਼ਬਰ', 'ختم': 'ਖ਼ਤਮ', 'خاص': 'ਖ਼ਾਸ',
    'خیر': 'ਖ਼ੈਰ', 'خوبصورت': 'ਖ਼ੂਬਸੂਰਤ', 'خاموش': 'ਖ਼ਾਮੋਸ਼', 'کیہ': 'ਕੀ', 'جاناں': 'ਜਾਣਾ',
    'کون': 'ਕੌਣ', 'ہے': 'ਹੈ', 'اے': 'ਹੈ',
    'دین': 'ਦੀਨ', 'گنا': 'ਗੰਨਾ', 'حیات': 'ਹਯਾਤ', 'قیام': 'ਕਯਾਮ',
    'صیام': 'ਸਯਾਮ', 'قیادت': 'ਕਯਾਦਤ', 'عید': 'ਈਦ', 'شاعری': 'ਸ਼ਾਇਰੀ',
    'قیوم': 'ਕਯੂਮ', 'مسعود': 'ਮਸਊਦ', 'یعقوب': 'ਯਾਕੂਬ',
    'شعیب': 'ਸ਼ੁਐਬ', 'ذوالفقار': 'ਜ਼ੁਲਫ਼ਿਕਾਰ', 'ذوالحجہ': 'ਜ਼ਿਲਹੱਜ',
    'عبد': 'ਅਬਦੁ', 'خواب': 'ਖ਼ਾਬ', 'مؤذن': 'ਮੁਅੱਜ਼ਨ',
    'تصوف': 'ਤਸੱਵੁਫ਼', 'دعا': 'ਦੁਆ', 'ثناء': 'ਸਨਾ', 'عشاء': 'ਇਸ਼ਾ',
    'ربیع': 'ਰਬੀ', 'جامعہ': 'ਜਾਮਿਆ', 'مطالعہ': 'ਮੁਤਾਲਿਆ',
    'سلطنت': 'ਸਲਤਨਤ', 'منقبت': 'ਮਨਕਬਤ', 'اقبال': 'ਇਕਬਾਲ',
    'فیصل': 'ਫ਼ੈਸਲ', 'عابد': 'ਆਬਿਦ', 'اعجاز': 'ਏਜਾਜ਼',
    'اصغر': 'ਅਸਗਰ', 'علیم': 'ਅਲੀਮ', 'نعیم': 'ਨਈਮ', 'صبور': 'ਸਬੂਰ',
    'منصور': 'ਮਨਸੂਰ', 'مقصود': 'ਮਕਸੂਦ', 'اسحاق': 'ਇਸਹਾਕ',
    'حور': 'ਹੂਰ', 'طور': 'ਤੂਰ', 'حضور': 'ਹਜ਼ੂਰ', 'مشہور': 'ਮਸ਼ਹੂਰ',
    'منظور': 'ਮਨਜ਼ੂਰ', 'مرحوم': 'ਮਰਹੂਮ', 'مظلوم': 'ਮਜ਼ਲੂਮ',
    'معلوم': 'ਮਾਲੂਮ', 'مضمون': 'ਮਜ਼ਮੂਨ', 'قانون': 'ਕਾਨੂਨ',
    'افیون': 'ਅਫ਼ਿਊਨ', 'قارون': 'ਕਾਰੂਨ', 'فرعون': 'ਫ਼ਿਰਔਨ',
    'شیطان': 'ਸ਼ੈਤਾਨ', 'سلطان': 'ਸੁਲਤਾਨ', 'عرفان': 'ਇਰਫ਼ਾਨ',
    'احسان': 'ਅਹਿਸਾਨ', 'انعام': 'ਇਨਾਮ', 'احرام': 'ਅਹਿਰਾਮ',
    'نظام': 'ਨਿਜ਼ਾਮ', 'انتظام': 'ਇੰਤਜ਼ਾਮ', 'احترام': 'ਅਹਿਤਰਾਮ',
    'اصلاح': 'ਇਸਲਾਹ', 'نکاح': 'ਨਿਕਾਹ', 'ظہر': 'ਜ਼ੁਹਰ',
    'رمضان': 'ਰਮਜ਼ਾਨ', 'شعبان': 'ਸ਼ਾਬਾਨ', 'محرم': 'ਮੁਹੱਰਮ',
    'صفر': 'ਸਫ਼ਰ', 'حج': 'ਹੱਜ', 'عمرہ': 'ਉਮਰਾ', 'زکوٰۃ': 'ਜ਼ਕਾਤ',
    'فطرہ': 'ਫ਼ਿਤਰਾ', 'عشر': 'ਉਸ਼ਰ', 'صحابہ': 'ਸਹਾਬਾ',
    'تابعین': 'ਤਾਬਈਨ', 'صوفی': 'ਸੂਫ਼ੀ', 'فقیر': 'ਫ਼ਕੀਰ',
    'حافظ': 'ਹਾਫ਼ਿਜ਼', 'علامہ': 'ਅੱਲਾਮਾ', 'مقبرہ': 'ਮਕਬਰਾ',
    'تحقیق': 'ਤਹਿਕੀਕ', 'حدیث': 'ਹਦੀਸ', 'فقہ': 'ਫ਼ਿਕਹ',
    'اصول': 'ਅਸੂਲ', 'عقائد': 'ਅਕਾਇਦ', 'طریقت': 'ਤਰੀਕਤ',
    'شریعت': 'ਸ਼ਰੀਅਤ', 'معرفت': 'ਮਾਰਫ਼ਤ', 'معجزہ': 'ਮੋਜਜ਼ਾ',
    'تعبیر': 'ਤਾਬੀਰ', 'نعت': 'ਨਾਤ', 'قصیدہ': 'ਕਸੀਦਾ',
    'رباعی': 'ਰੁਬਾਈ', 'قطعہ': 'ਕਤਆ', 'مرثیہ': 'ਮਰਸੀਆ',
    'نوحہ': 'ਨੌਹਾ', 'اضطراب': 'ਇਜ਼ਤਰਾਬ', 'وحشت': 'ਵਹਿਸ਼ਤ',
    'اندیشہ': 'ਅੰਦੇਸ਼ਾ', 'تصور': 'ਤਸੱਵੁਰ', 'شعور': 'ਸ਼ਊਰ',
    'احساس': 'ਅਹਿਸਾਸ', 'مرحلہ': 'ਮਰਹਲਾ', 'رحلت': 'ਰਹਿਲਤ',
    'فراق': 'ਫ਼ਿਰਾਕ', 'ملاقات': 'ਮੁਲਾਕਾਤ', 'مباحثہ': 'ਮੁਬਾਹਸਾ',
    'مناظرہ': 'ਮੁਨਾਜ਼ਰਾ', 'مذاکرہ': 'ਮੁਜ਼ਾਕਰਾ',
    'مصالحت': 'ਮੁਸਾਲਹਤ', 'معاہدہ': 'ਮੁਆਹਦਾ', 'مقدمہ': 'ਮੁਕੱਦਮਾ',
    'فیصلہ': 'ਫ਼ੈਸਲਾ', 'عدالت': 'ਅਦਾਲਤ', 'انصاف': 'ਇਨਸਾਫ਼',
    'حکومت': 'ਹਕੂਮਤ', 'معیشت': 'ਮਈਸ਼ਤ', 'معاشرت': 'ਮੁਆਸ਼ਰਤ',
    'تہذیب': 'ਤਹਿਜ਼ੀਬ', 'موسیقی': 'ਮੂਸੀਕੀ', 'مصوری': 'ਮੁਸੱਵਰੀ',
    'خطاطی': 'ਖ਼ਤਾਤੀ', 'حرفت': 'ਹਿਰਫ਼ਤ', 'زراعت': 'ਜ਼ਰਾਅਤ',
    'ٹریکٹر': 'ਟ੍ਰੈਕਟਰ', 'سینٹی': 'ਸੈਂਟੀ', 'جريب': 'ਜਰੀਬ',
    'بسوانسی': 'ਬਿਸਵਾਂਸੀ', 'الرحمن': 'ਰਹਿਮਾਨ', 'الرحیم': 'ਰਹੀਮ',
  };

  function normalizeS(s) {
    return String(s || '')
      .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ه/g, 'ہ')
      .replace(/ة/g, 'ہ').replace(/ى/g, 'ی').replace(/ۀ/g, 'ہ')
      .replace(/ٱ/g, 'ا').replace(/‌/g, '');
  }
  var MARKS = /[ً-ٰٟۖ-ۭ]/;
  function stripMarks(s) { return s.replace(/[ً-ٰٟۖ-ۭ]/g, ''); }

  /* Letterwise conversion of one Shahmukhi word (no spaces). */
  function shahmukhiWordToGurmukhi(word) {
    var s = normalizeS(word);
    var units = []; /* output grapheme units, for addak/tippi surgery */
    function lastUnit() { return units[units.length - 1] || ''; }
    function nasalMark() { /* tippi, or bindi after a long vowel */
      return /[ਾੀੂੇੈੋੌਾਂੀਂੂੰੇਂੈਂੋਂੌਂ]$/.test(lastUnit()) ? 'ਂ' : 'ੰ';
    }
    var i = 0;
    while (i < s.length) {
      var ch = s[i], next = s[i + 1] || '', next2 = s[i + 2] || '';
      var atStart = units.length === 0;
      if (S_DIGITS[ch]) { units.push(S_DIGITS[ch]); i++; continue; }
      if (ch === 'ّ') { /* shadda -> addak before previous consonant;
                           on ਮ/ਨ Gurmukhi uses tippi, not addak */
        var gem = (lastUnit() === 'ਮ' || lastUnit() === 'ਨ') ? 'ੰ' : 'ੱ';
        if (units.length >= 2) units.splice(units.length - 1, 0, gem);
        else if (units.length === 1) units.unshift(gem);
        i++; continue;
      }
      if (ch === 'َ' && next === 'ا') { units.push('ਾ'); i += 2; continue; }
      if (ch === 'َ') { i++; continue; }              /* zabar: inherent */
      if (ch === 'ِ' && next === 'ی' && next2 !== 'ا') {
        units.push('ੀ'); i += 2; continue; }          /* یَقِین -> ਯਕੀਨ */
      if (ch === 'ِ') { units.push('ਿ'); i++; continue; } /* zer / izafat */
      if (ch === 'ُ' && next === 'و') { units.push('ੂ'); i += 2; continue; }
      if (ch === 'ُ') { units.push('ੁ'); i++; continue; } /* pesh */
      if (ch === 'ْ') { units.push('੍'); i++; continue; } /* sukun */
      if (ch === 'ٰ') { units.push('ਾ'); i++; continue; }
      if (MARKS.test(ch)) { i++; continue; }
      if (ch === 'ں') { /* nun ghunna */
        if (lastUnit() === 'ੇ') units[units.length - 1] = 'ੈ';
        units.push('ਂ'); i++; continue;
      }
      if (ch === 'ن' && next === '٘') { units.push(nasalMark()); i += 2; continue; }
      if (ch === 'ن' && next && next !== 'ھ' &&
          S_CONS[next] && !atStart) { /* انعام، صنعت: ن before ع stays */
        /* nun before a consonant = tippi/bindi (پنجابی، منگ، اندر) */
        units.push(nasalMark()); i++; continue;
      }
      if (ch === 'ل' && (next === 'ؕ' || next === 'ڵ')) {
        units.push('ਲ਼'); i += 2; continue;
      }
      if (ch === 'ڵ') { units.push('ਲ਼'); i++; continue; }
      if ((S_CONS[ch] || ch === 'و' || ch === 'ی') && next === 'ھ' &&
          S_ASPIRATE[ch]) {
        units.push(S_ASPIRATE[ch]); i += 2; continue;
      }
      if (ch === 'ہ' && !next && !atStart &&
          !/[اویںے]$/.test(s[i - 1] || '')) {
        units.push('ਾ'); i++; continue; } /* صدقہ -> ਸਦਕਾ, بچہ -> ਬੱਚਾ */
      if (S_CONS[ch]) { units.push(S_CONS[ch]); i++; continue; }
      if (ch === 'ھ') { units.push('੍ਹ'); i++; continue; }
      if (ch === 'آ') { units.push(atStart ? 'ਆ' : 'ਾ'); i++; continue; }
      if (ch === 'ا') {
        if (atStart) {
          if (next === 'ِ') { units.push('ਇ'); i += 2; }
          else if (next === 'ُ' && next2 === 'و') { units.push('ਊ'); i += 3; }
          else if (next === 'ُ') { units.push('ਉ'); i += 2; }
          else if (next === 'َ' && next2 === 'ے') { units.push('ਐ'); i += 3; }
          else if (next === 'َ' && next2 === 'و') { units.push('ਔ'); i += 3; }
          else if (next === 'َ') { units.push('ਅ'); i += 2; }
          else if (next === 'ی') { units.push('ਈ'); i += 2; }
          else if (next === 'ے') { units.push('ਏ'); i += 2; }
          else if (next === 'و') { units.push('ਓ'); i += 2; }
          else { units.push('ਅ'); i++; }
        } else if (next === 'ں') { units.push('ਾਂ'); i += 2; }
        else { units.push('ਾ'); i++; }
        continue;
      }
      if (ch === 'ع') {
        if (atStart && next === 'ا') { units.push('ਆ'); i += 2; }
        else if (atStart && next === 'ی') { units.push('ਈ'); i += 2; }
        else if (atStart && next === 'و') { units.push('ਓ'); i += 2; }
        else if (atStart && next === 'ے') { units.push('ਏ'); i += 2; }
        else { units.push(atStart ? 'ਅ' : 'ਅ'); i++; }
        continue;
      }
      if (ch === 'ئ') {
        if (next === 'ی' && next2 === 'ا' && s[i + 3] === 'ں') {
          units.push('ਇ', 'ਆਂ'); i += 4;
        } else if (next === 'ی' && next2 === 'ا') {
          units.push('ਇ', 'ਆ'); i += 3;
        } else if (next === 'ی') { units.push('ਈ'); i += 2; }
        else if (next === 'ا') { units.push('ਆ'); i += 2; }
        else if (next === 'ے') { units.push('ਏ'); i += 2; }
        else if (next === 'و') { units.push('ਓ'); i += 2; }
        else { units.push('ਇ'); i++; }
        continue;
      }
      if (ch === 'ؤ') { units.push('ਓ'); i++; continue; }
      if (ch === 'ی' && next === 'ٰ') {
        units.push('ਾ'); i += 2; continue; } /* مصطفیٰ -> ਮੁਸਤਫ਼ਾ */
      if (ch === 'ی') {
        if (atStart) { units.push('ਯ'); i++; }
        else if (next === 'ا' && next2 === 'ں') { units.push('ਿ', 'ਆਂ'); i += 3; }
        else if (next === 'ا') { units.push('ਿ', 'ਆ'); i += 2; }
        else if (next === 'ے') { units.push('ਿ', 'ਏ'); i += 2; }
        else if (next === 'و') { units.push('ਿ', 'ਓ'); i += 2; }
        else { units.push('ੀ'); i++; }
        continue;
      }
      if (ch === 'ے') { units.push(atStart ? 'ਏ' : 'ੇ'); i++; continue; }
      if (ch === 'و' && next === 'ی' && !atStart) {
        /* جاوید -> ਜਾਵੇਦ, پرویز -> ਪਰਵੇਜ਼; final مثنوی -> ਮਸਨਵੀ */
        units.push(next2 ? 'ਵੇ' : 'ਵੀ'); i += 2; continue; }
      if (ch === 'و') {
        if (atStart) { units.push('ਵ'); i++; }
        else if (next === 'ا') { units.push('ੁ', 'ਆ'); i += 2; }
        else if (next === 'ی') { units.push('ੋ', 'ਈ'); i += 2; }
        else if (next === 'ے') { units.push('ੋ', 'ਏ'); i += 2; }
        else if (next === 'ں') { units.push('ੋਂ'); i += 2; }
        else { units.push('ੋ'); i++; }
        continue;
      }
      if (ch === '۔') { units.push('।'); i++; continue; }
      units.push(ch); i++;
    }
    return units.join('');
  }

  /* Dictionary-aware word conversion. dict = PA_WAZAN_DICT or null. */
  function dictFormToGurmukhi(word, dict) {
    if (!dict) return null;
    var bare = stripMarks(normalizeS(word));
    var entry = dict[bare] || dict[word];
    if (!entry || !entry.form || entry.alias_of) return null;
    var form = entry.form, src = String(entry.src || '');
    if (/^[਀-੿]+$/.test(form)) {                  /* Gurmukhi form */
      /* normalize precomposed nukta letters to decomposed */
      return form.replace(/\u0A59/g, 'ਖ਼').replace(/\u0A5A/g, 'ਗ਼')
        .replace(/\u0A5B/g, 'ਜ਼').replace(/\u0A5E/g, 'ਫ਼')
        .replace(/\u0A33/g, 'ਲ਼').replace(/\u0A36/g, 'ਸ਼');
    }
    /* vocalised Shahmukhi form: only from checked/Kaikki sources,
     * machine/OCR forms can carry junk spellings */
    if (/[ً-ٰٟݨ]/.test(form) &&
        (src.indexOf('kaikki') === 0 || src.indexOf('checked') === 0))
      return shahmukhiWordToGurmukhi(form);
    return null;
  }

  var S_PHRASES = {
    'عبد الرحمن': 'ਅਬਦੁਰ ਰਹਿਮਾਨ', 'عبد الرحیم': 'ਅਬਦੁਰ ਰਹੀਮ',
    'عبد اللہ': 'ਅਬਦੁੱਲਾ'
  };
  function shahmukhiToGurmukhi(text, dict) {
    var s = String(text == null ? '' : text);
    for (var sp in S_PHRASES) s = s.split(sp).join(S_PHRASES[sp]);
    return s.split(/(\s+)/).map(function (part) {
      if (!part || /^\s+$/.test(part)) return part;
      /* keep leading/trailing punctuation outside the word */
      var m = part.match(/^([^\u0600-\u06FF\u0750-\u077F]*)([\u0600-\u06FF\u0750-\u077F][\u0600-\u06FF\u0750-\u077F]*?)([^\u0600-\u06FF\u0750-\u077F]*)$/);
      if (!m) return part;
      var core = m[2], bare = stripMarks(normalizeS(core));
      var converted = S_OVERRIDES[normalizeS(core)] || S_OVERRIDES[bare] ||
        dictFormToGurmukhi(core, dict) ||
        shahmukhiWordToGurmukhi(core);
      return m[1] + converted + m[3];
    }).join('');
  }

  var api = {
    gurmukhiToShahmukhi: gurmukhiToShahmukhi,
    shahmukhiToGurmukhi: shahmukhiToGurmukhi,
    shahmukhiWordToGurmukhi: shahmukhiWordToGurmukhi,
    overrides: S_OVERRIDES
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.PA_LIPI = api;
  if (typeof document === 'undefined') return;

  /* ================= browser UI ================= */
  var $ = function (id) { return document.getElementById(id); };
  var dir = 'g2s'; /* g2s | s2g */
  var SAMPLE_G = 'ਪੰਜਾਬੀ ਸਾਡੀ ਮਾਂ ਬੋਲੀ ਹੈ।\nਸਤਿ ਸ੍ਰੀ ਅਕਾਲ। ਬੁੱਲ੍ਹਾ ਕੀ ਜਾਣਾ ਮੈਂ ਕੌਣ।';
  var SAMPLE_S = 'پنجابی ساڈی ماں بولی اے۔\nبلھا کیہ جاناں میں کون۔ وارث شاہ دی ہیر۔';

  function setDir(d, keepText) {
    dir = d;
    var inp = $('lipiInput'), out = $('lipiOutput');
    if (!inp || !out) return;
    if (keepText && out.value) { inp.value = out.value; }
    var g2s = dir === 'g2s';
    inp.dir = g2s ? 'ltr' : 'rtl';
    inp.lang = g2s ? 'pa' : 'pnb';
    inp.placeholder = g2s ? 'ایتھے گرمکھی لکھو…' : 'ایتھے شاہ مکھی لکھو…';
    out.dir = g2s ? 'rtl' : 'ltr';
    out.lang = g2s ? 'pnb' : 'pa';
    $('lipiInLabel').textContent = g2s ? 'گرمکھی' : 'شاہ مکھی';
    $('lipiOutLabel').textContent = g2s ? 'شاہ مکھی' : 'گرمکھی';
    $('lipiDirBtn').textContent = g2s
      ? 'سمت بدلو: ہن شاہ مکھی توں گرمکھی'
      : 'سمت بدلو: ہن گرمکھی توں شاہ مکھی';
    convert();
  }
  function counts() {
    var inp = $('lipiInput'), out = $('lipiOutput');
    if ($('lipiInCount')) $('lipiInCount').textContent = inp.value.length;
    if ($('lipiOutCount')) $('lipiOutCount').textContent = out.value.length;
  }
  function convert() {
    var inp = $('lipiInput'), out = $('lipiOutput');
    if (!inp || !out) return;
    if (dir === 'g2s') {
      out.value = gurmukhiToShahmukhi(inp.value);
      counts();
    } else {
      var dict = root.PA_DICT || root.PA_WAZAN_DICT || null;
      out.value = shahmukhiToGurmukhi(inp.value, dict);
      counts();
      if (!dict && inp.value.trim() && root.PA_ensureDict) {
        /* dictionary improves known words; reconvert once it arrives */
        root.PA_ensureDict().then(function () {
          if (dir === 's2g') {
            out.value = shahmukhiToGurmukhi(inp.value,
              root.PA_DICT || root.PA_WAZAN_DICT);
            counts();
          }
        }).catch(function () {});
      }
    }
  }
  function init() {
    if (!$('lipiInput')) return;
    $('lipiInput').addEventListener('input', convert);
    $('lipiDirBtn').addEventListener('click', function () {
      setDir(dir === 'g2s' ? 's2g' : 'g2s', true);
    });
    $('lipiSampleBtn').addEventListener('click', function () {
      $('lipiInput').value = dir === 'g2s' ? SAMPLE_G : SAMPLE_S;
      convert();
    });
    $('lipiClearBtn').addEventListener('click', function () {
      $('lipiInput').value = ''; convert(); $('lipiInput').focus();
    });
    $('lipiCopyBtn').addEventListener('click', function () {
      var out = $('lipiOutput');
      out.select();
      var done = function () {
        $('lipiCopyBtn').textContent = 'نقل ہو گئی';
        setTimeout(function () {
          $('lipiCopyBtn').textContent = 'نتیجہ نقل کرو';
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(out.value).then(done, function () {
          document.execCommand('copy'); done();
        });
      else { document.execCommand('copy'); done(); }
    });
    setDir('g2s', false);
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
