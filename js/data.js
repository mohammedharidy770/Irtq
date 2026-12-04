/**
 * data.js — بيانات القرآن الكريم (١١٤ سورة · ٦٠٤ صفحات · ٣٠ جزءًا) والتفسير والأذكار والألقاب والشارات
 * مقرأة ارتقِ
 */

let quranCache = null;
let tafsirCache = null;
let adhkarCache = null;
let quranMetaCache = null;
let quranIndexCache = null;
let quranMetaPromise = null;
let quranIndexPromise = null;
let adhkarPromise = null;
const surahBundleCache = new Map();
const surahBundleInFlight = new Map();

export const TASMEE3_TARGET = 33;

// أيام التسميع الرسمية: السبت (6)، الاثنين (1)، الأربعاء (3)
export const OFFICIAL_TASMEE3_DAYS = [
  { dayIndex: 6, name: 'السبت', short: 'السبت' },
  { dayIndex: 1, name: 'الاثنين', short: 'الاثنين' },
  { dayIndex: 3, name: 'الأربعاء', short: 'الأربعاء' }
];

export const AUDIO_PROVIDERS = {
  luhaidan_surah: {
    id: 'luhaidan_surah',
    mode: 'surah',
    reciterName: 'الشيخ محمد اللحيدان',
    shortName: 'الشيخ محمد اللحيدان',
    name: 'الشيخ محمد اللحيدان',
    buildUrl: (item) => {
      const s = String(item?.surahNumber || item?.number || 1).padStart(3, '0');
      return `https://cdn.mp3quran.net/audio/muhammad-luhaidan/r1/${s}.mp3`;
    },
    buildFallbackUrls: (item) => {
      const s = String(item?.surahNumber || item?.number || 1).padStart(3, '0');
      return [
        `https://cdn.mp3quran.net/audio/muhammad-luhaidan/r1/${s}.mp3`,
        `https://server8.mp3quran.net/lhdan/${s}.mp3`
      ];
    }
  },
  islamic_network: {
    id: 'islamic_network',
    mode: 'ayah',
    reciterName: 'الشيخ محمود خليل الحصري',
    shortName: 'الشيخ محمود خليل الحصري',
    name: 'الشيخ محمود خليل الحصري',
    buildUrl: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return `https://everyayah.com/data/Husary_128kbps/${s}${a}.mp3`;
    },
    buildFallbackUrls: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      const list = [
        `https://everyayah.com/data/Husary_128kbps/${s}${a}.mp3`,
        `https://mirrors.quranicaudio.com/everyayah/Husary_128kbps/${s}${a}.mp3`
      ];
      if (ayah?.globalNumber) {
        list.push(`https://cdn.islamic.network/quran/audio/128/ar.husary/${ayah.globalNumber}.mp3`);
      }
      return list;
    }
  },
  minshawi_ayah: {
    id: 'minshawi_ayah',
    mode: 'ayah',
    reciterName: 'الشيخ محمد صديق المنشاوي',
    shortName: 'الشيخ محمد صديق المنشاوي',
    name: 'الشيخ محمد صديق المنشاوي',
    buildUrl: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return `https://everyayah.com/data/Minshawy_Murattal_128kbps/${s}${a}.mp3`;
    },
    buildFallbackUrls: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      const list = [
        `https://everyayah.com/data/Minshawy_Murattal_128kbps/${s}${a}.mp3`,
        `https://mirrors.quranicaudio.com/everyayah/Minshawy_Murattal_128kbps/${s}${a}.mp3`,
        `https://verses.quran.com/Minshawi/Murattal/mp3/${s}${a}.mp3`
      ];
      if (ayah?.globalNumber) {
        list.push(`https://cdn.islamic.network/quran/audio/128/ar.minshawi/${ayah.globalNumber}.mp3`);
      }
      return list;
    }
  },
  abdulbasit_ayah: {
    id: 'abdulbasit_ayah',
    mode: 'ayah',
    reciterName: 'الشيخ عبد الباسط عبد الصمد',
    shortName: 'الشيخ عبد الباسط عبد الصمد',
    name: 'الشيخ عبد الباسط عبد الصمد',
    buildUrl: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return `https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/${s}${a}.mp3`;
    },
    buildFallbackUrls: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return [
        `https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/${s}${a}.mp3`,
        `https://mirrors.quranicaudio.com/everyayah/Abdul_Basit_Murattal_192kbps/${s}${a}.mp3`,
        `https://verses.quran.com/AbdulBaset/Murattal/mp3/${s}${a}.mp3`
      ];
    }
  },
  alafasy_ayah: {
    id: 'alafasy_ayah',
    mode: 'ayah',
    reciterName: 'الشيخ مشاري راشد العفاسي',
    shortName: 'الشيخ مشاري راشد العفاسي',
    name: 'الشيخ مشاري راشد العفاسي',
    buildUrl: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return `https://everyayah.com/data/Alafasy_128kbps/${s}${a}.mp3`;
    },
    buildFallbackUrls: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      const list = [
        `https://everyayah.com/data/Alafasy_128kbps/${s}${a}.mp3`,
        `https://mirrors.quranicaudio.com/everyayah/Alafasy_128kbps/${s}${a}.mp3`,
        `https://verses.quran.com/Alafasy/mp3/${s}${a}.mp3`
      ];
      if (ayah?.globalNumber) {
        list.push(`https://cdn.islamic.network/quran/audio/128/ar.alafasy/${ayah.globalNumber}.mp3`);
      }
      return list;
    }
  },
  muaiqly_ayah: {
    id: 'muaiqly_ayah',
    mode: 'ayah',
    reciterName: 'الشيخ ماهر المعيقلي',
    shortName: 'الشيخ ماهر المعيقلي',
    name: 'الشيخ ماهر المعيقلي',
    buildUrl: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return `https://everyayah.com/data/MaherAlMuaiqly128kbps/${s}${a}.mp3`;
    },
    buildFallbackUrls: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      const list = [`https://everyayah.com/data/MaherAlMuaiqly128kbps/${s}${a}.mp3`];
      if (ayah?.globalNumber) {
        list.push(`https://cdn.islamic.network/quran/audio/128/ar.mahermuaiqly/${ayah.globalNumber}.mp3`);
      }
      return list;
    }
  },
  ghamadi_ayah: {
    id: 'ghamadi_ayah',
    mode: 'ayah',
    reciterName: 'الشيخ سعد الغامدي',
    shortName: 'الشيخ سعد الغامدي',
    name: 'الشيخ سعد الغامدي',
    buildUrl: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return `https://everyayah.com/data/Ghamadi_40kbps/${s}${a}.mp3`;
    },
    buildFallbackUrls: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return [
        `https://everyayah.com/data/Ghamadi_40kbps/${s}${a}.mp3`,
        `https://mirrors.quranicaudio.com/everyayah/Ghamadi_40kbps/${s}${a}.mp3`
      ];
    }
  },
  everyayah: {
    id: 'everyayah',
    mode: 'ayah',
    hiddenInQuickSelect: true,
    reciterName: 'الشيخ محمود خليل الحصري',
    shortName: 'الشيخ محمود خليل الحصري',
    name: 'الشيخ محمود خليل الحصري',
    buildUrl: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return `https://everyayah.com/data/Husary_128kbps/${s}${a}.mp3`;
    },
    buildFallbackUrls: (ayah) => {
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return [
        `https://everyayah.com/data/Husary_128kbps/${s}${a}.mp3`,
        `https://mirrors.quranicaudio.com/everyayah/Husary_128kbps/${s}${a}.mp3`
      ];
    }
  },
  custom: {
    id: 'custom',
    mode: 'ayah',
    reciterName: 'قارئ مخصص',
    shortName: 'مصدر مخصص',
    name: 'مصدر مخصص',
    buildUrl: (ayah, customBaseUrl) => {
      const base = (customBaseUrl || '').trim().replace(/\/+$/, '');
      if (!base) {
        const s = String(ayah?.surahNumber || 2).padStart(3, '0');
        const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
        return `https://everyayah.com/data/Husary_128kbps/${s}${a}.mp3`;
      }
      const s = String(ayah?.surahNumber || 2).padStart(3, '0');
      const a = String(ayah?.numberInSurah || ayah?.number || 1).padStart(3, '0');
      return `${base}/${s}${a}.mp3`;
    }
  }
};

// ألقاب الارتقاء المرتبطة بعدد مرات التسميع للوجه الواحد
export const TASMEE3_RANKS = [
  { min: 100, title: 'القمة', description: 'بلوغ ١٠٠ تسميع فأكثر في الوجه الواحد' },
  { min: 66, title: 'صاحب الهمة', description: 'مضاعفة الهدف الأساسي (٦٦ تسميعًا فأكثر)' },
  { min: 50, title: 'المتميز', description: 'تجاوز ٥٠ تسميعًا بنسبة تتخطى ١٥٠٪' },
  { min: 40, title: 'المتقن', description: 'إتمام ٤٠ تسميعًا فأكثر لترسيخ الحفظ' },
  { min: 33, title: 'المثابر', description: 'إتمام الهدف الأساسي (٣٣ تسميعًا)' },
  { min: 1, title: 'بداية الارتقاء', description: 'الشروع في تسميع الوجه وبناء الإتقان' },
  { min: 0, title: 'بانتظار البداية', description: 'لم يبدأ التسميع لهذا الوجه بعد' }
];

// معاني مفردات مختارة وموثقة من غريب القرآن (مختصر التفسير / غريب القرآن)
export const VERIFIED_VOCABULARY = {
  1: [{ word: 'الٓمٓ', meaning: 'حروف مقطعة في أوائل بعض السور، فيها إشارة إلى إعجاز القرآن الكريم.' }],
  2: [{ word: 'لَا رَيْبَ', meaning: 'لا شك فيه أنه منزل من عند الله تعالى.' }],
  3: [{ word: 'بِالْغَيْبِ', meaning: 'كل ما غاب عن الحواس وأخبر الله به ورسوله كالآخرة والملائكة.' }],
  5: [{ word: 'الْمُفْلِحُونَ', meaning: 'الفائزون بما طلبوا، الناجون مما رهبوا.' }],
  7: [{ word: 'غِشَاوَةٌ', meaning: 'غطاء وستر يمنعهم من رؤية الحق والانتفاع به.' }],
  10: [{ word: 'مَرَضٌ', meaning: 'شك ونفاق وفساد اعتقاد.' }],
  16: [{ word: 'فَمَا رَبِحَت تِّجَارَتُهُمْ', meaning: 'لم يربحوا في استبدالهم الضلالة بالهدى، بل خسروا.' }],
  19: [{ word: 'كَصَيِّبٍ', meaning: 'كمطر شديد نازل من السحاب.' }, { word: 'الصَّوَاعِقِ', meaning: 'أصوات الرعد القاصفة مع النار المحرقة.' }],
  22: [{ word: 'فِرَاشًا', meaning: 'ممهدة للاستقرار والعيش عليها.' }, { word: 'أَندَادًا', meaning: 'أشباهًا ونظراء تُعبد من دون الله.' }],
  26: [{ word: 'فَمَا فَوْقَهَا', meaning: 'أي ما هو أصغر منها أو أكبر في الدلالة على القدرة.' }],
  30: [{ word: 'خَلِيفَةً', meaning: 'قومًا يخلف بعضهم بعضًا في عمارة الأرض.' }],
  35: [{ word: 'رَغَدًا', meaning: 'أكلًا هنيئًا واسعًا ميسرًا.' }],
  45: [{ word: 'الْخَاشِعِينَ', meaning: 'المتواضعين الخائفين من الله، الساكنة قلوبهم لطاعته.' }],
  57: [{ word: 'الْمَنَّ وَالسَّلْوَىٰ', meaning: 'المن: شراب حلو كالعسل ينزل عليهم، والسلوى: طائر يشبه السمان.' }],
  61: [{ word: 'فُومِهَا', meaning: 'قيل الحنطة (القمح) وقيل الثوم.' }],
  83: [{ word: 'قُرْبَىٰ', meaning: 'ذوي القرابة والرحم.' }],
  102: [{ word: 'مَا تَتْلُوا الشَّيَاطِينُ', meaning: 'ما كانت تفتريه وتقرؤه من السحر والشعوذة.' }],
  106: [{ word: 'نَنسَخْ مِنْ آيَةٍ', meaning: 'نبدل حكم آية بآية أخرى أو نرفعها لحكمة يعلمها الله.' }],
  112: [{ word: 'أَسْلَمَ وَجْهَهُ لِلَّهِ', meaning: 'أخلص عمله وعبادته وقصده لله وحده.' }],
  124: [{ word: 'ابْتَلَىٰ', meaning: 'اختبر وامتحن بالتكاليف والأوامر.' }],
  138: [{ word: 'صِبْغَةَ اللَّهِ', meaning: 'دين الله وفطرته التي فطر الناس عليها.' }],
  143: [{ word: 'أُمَّةً وَسَطًا', meaning: 'أمة عدولًا خيارًا معتدلين بين الإفراط والتفريط.' }],
  152: [{ word: 'فَاذْكُرُونِي أَذْكُرْكُمْ', meaning: 'اذكروني بالطاعة والثناء أذكركم بالثواب والمغفرة.' }],
  155: [{ word: 'نَقْصٍ مِّنَ الْأَمْوَالِ', meaning: 'ابتلاء بقلتها أو ذهابها امتحانًا للصبر.' }],
  177: [{ word: 'الْبِرَّ', meaning: 'اسم جامع لكل خصال الخير والطاعات.' }, { word: 'الْبَأْسَاءِ', meaning: 'شدة الفقر وضيق العيش.' }],
  183: [{ word: 'كُتِبَ عَلَيْكُمُ الصِّيَامُ', meaning: 'فُرض عليكم الصيام كما فُرض على الأمم السابقة.' }],
  185: [{ word: 'الْفُرْقَانِ', meaning: 'الفارق بين الحق والباطل.' }],
  197: [{ word: 'لَا رَفَثَ وَلَا فُسُوقَ', meaning: 'الرفث: الجماع ومقدماته والكلام الفاحش، والفسوق: المعاصي.' }],
  255: [{ word: 'الْقَيُّومُ', meaning: 'القائم بنفسه الغني عن خلقه، القائم بتدبير شؤونهم.' }, { word: 'سِنَةٌ', meaning: 'نعاس وخفة نوم.' }, { word: 'لَا يَئُودُهُ', meaning: 'لا يثقله ولا يشق عليه.' }],
  256: [{ word: 'لَا إِكْرَاهَ فِي الدِّينِ', meaning: 'لا يُكره أحد على الدخول في الإسلام لوضوح دلائله.' }, { word: 'الْعُرْوَةِ الْوُثْقَىٰ', meaning: 'الإيمان المتين والعهد المحكم الذي لا ينقطع.' }],
  261: [{ word: 'سَنَابِلَ', meaning: 'جمع سنبلة؛ مثل لتضاعف أجر النفقة في سبيل الله.' }],
  282: [{ word: 'بِدَيْنٍ إِلَىٰ أَجَلٍ مُّسَمًّى', meaning: 'بمعاملة مؤجلة إلى وقت محدد معروف.' }],
  286: [{ word: 'وُسْعَهَا', meaning: 'طاقتها وقدرتها.' }, { word: 'إِصْرًا', meaning: 'عهدًا ثقيلًا وتكليفًا شاقًا.' }]
};

// متشابهات قرآنية موثقة (بنص الرسم العثماني الصحيح)
export const BAQARAH_MUTASHABIHAT = [
  {
    id: 'mut-5',
    surahNumber: 2,
    ayahNumbers: [5],
    title: 'أُولَٰئِكَ عَلَىٰ هُدًى مِّن رَّبِّهِمْ',
    firstRef: 'البقرة: ٥',
    firstText: 'أُو۟لَٰٓئِكَ عَلَىٰ هُدًۭى مِّن رَّبِّهِمْ ۖ وَأُو۟لَٰٓئِكَ هُمُ ٱلْمُفْلِحُونَ',
    secondRef: 'لقمان: ٥',
    secondText: 'أُو۟لَٰٓئِكَ عَلَىٰ هُدًۭى مِّن رَّبِّهِمْ ۖ وَأُو۟لَٰٓئِكَ هُمُ ٱلْمُفْلِحُونَ',
    difference: 'تطابق تام في النص القرآني بين فاتحة البقرة وفاتحة لقمان، ويفرّق بينهما بما قبلهما في السياق.'
  },
  {
    id: 'mut-35',
    surahNumber: 2,
    ayahNumbers: [35],
    title: 'سكنى آدم عليه السلام الجنة',
    firstRef: 'البقرة: ٣٥',
    firstText: 'وَقُلْنَا يَٰٓـَٔادَمُ ٱسْكُنْ أَنتَ وَزَوْجُكَ ٱلْجَنَّةَ وَكُلَا مِنْهَا رَغَدًا حَيْثُ شِئْتُمَا وَلَا تَقْرَبَا هَٰذِهِ ٱلشَّجَرَةَ فَتَكُونَا مِنَ ٱلظَّٰلِمِينَ',
    secondRef: 'الأعراف: ١٩',
    secondText: 'وَيَٰٓـَٔادَمُ ٱسْكُنْ أَنتَ وَزَوْجُكَ ٱلْجَنَّةَ فَكُلَا مِنْ حَيْثُ شِئْتُمَا وَلَا تَقْرَبَا هَٰذِهِ ٱلشَّجَرَةَ فَتَكُونَا مِنَ ٱلظَّٰلِمِينَ',
    difference: 'في البقرة: «وَقُلْنَا» و«وَكُلَا مِنْهَا رَغَدًا»، وفي الأعراف: «وَيَٰٓـَٔادَمُ» و«فَكُلَا مِنْ» بدون «منها رغدًا».'
  },
  {
    id: 'mut-47-122',
    surahNumber: 2,
    ayahNumbers: [47, 122],
    title: 'يَا بَنِي إِسْرَائِيلَ اذْكُرُوا نِعْمَتِيَ',
    firstRef: 'البقرة: ٤٧ (الوجه ٦)',
    firstText: 'يَٰبَنِىٓ إِسْرَٰٓءِيلَ ٱذْكُرُوا۟ نِعْمَتِىَ ٱلَّتِىٓ أَنْعَمْتُ عَلَيْكُمْ وَأَنِّى فَضَّلْتُكُمْ عَلَى ٱلْعَٰلَمِينَ',
    secondRef: 'البقرة: ١٢٢ (الوجه ١٨)',
    secondText: 'يَٰبَنِىٓ إِسْرَٰٓءِيلَ ٱذْكُرُوا۟ نِعْمَتِىَ ٱلَّتِىٓ أَنْعَمْتُ عَلَيْكُمْ وَأَنِّى فَضَّلْتُكُمْ عَلَى ٱلْعَٰلَمِينَ',
    difference: 'تكررت الآية بلفظها في افتتاح النداء الأول (٤٧) والنداء الثالث (١٢٢) لبني إسرائيل، والاختلاف يظهر في الآية التي تليها مباشرة (٤٨ و١٢٣).'
  },
  {
    id: 'mut-48-123',
    surahNumber: 2,
    ayahNumbers: [48, 123],
    title: 'وَاتَّقُوا يَوْمًا لَّا تَجْزِي نَفْسٌ عَن نَّفْسٍ شَيْئًا',
    firstRef: 'البقرة: ٤٨ (الوجه ٦)',
    firstText: 'وَٱتَّقُوا۟ يَوْمًۭا لَّا تَجْزِى نَفْسٌ عَن نَّفْسٍۢ شَيْـًۭٔا وَلَا يُقْبَلُ مِنْهَا شَفَٰعَةٌۭ وَلَا يُؤْخَذُ مِنْهَا عَدْلٌۭ وَلَا هُمْ يُنصَرُونَ',
    secondRef: 'البقرة: ١٢٣ (الوجه ١٨)',
    secondText: 'وَٱتَّقُوا۟ يَوْمًۭا لَّا تَجْزِى نَفْسٌ عَن نَّفْسٍۢ شَيْـًۭٔا وَلَا يُقْبَلُ مِنْهَا عَدْلٌۭ وَلَا تَنفَعُهَا شَفَٰعَةٌۭ وَلَا هُمْ يُنصَرُونَ',
    difference: 'في الآية ٤٨: «وَلَا يُقْبَلُ مِنْهَا شَفَٰعَةٌۭ وَلَا يُؤْخَذُ مِنْهَا عَدْلٌۭ». وفي الآية ١٢٣: قُدّم العدل على الشفاعة «وَلَا يُقْبَلُ مِنْهَا عَدْلٌۭ وَلَا تَنفَعُهَا شَفَٰعَةٌۭ».'
  },
  {
    id: 'mut-58',
    surahNumber: 2,
    ayahNumbers: [58],
    title: 'دخول القرية وقول حطة',
    firstRef: 'البقرة: ٥٨',
    firstText: 'وَإِذْ قُلْنَا ٱدْخُلُوا۟ هَٰذِهِ ٱلْقَرْيَةَ فَكُلُوا۟ مِنْهَا حَيْثُ شِئْتُمْ رَغَدًۭا وَٱدْخُلُوا۟ ٱلْبَابَ سُجَّدًۭا وَقُولُوا۟ حِطَّةٌۭ نَّغْفِرْ لَكُمْ خَطَٰيَٰكُمْ ۚ وَسَنَزِيدُ ٱلْمُحْسِنِينَ',
    secondRef: 'الأعراف: ١٦١',
    secondText: 'وَإِذْ قِيلَ لَهُمُ ٱسْكُنُوا۟ هَٰذِهِ ٱلْقَرْيَةَ وَكُلُوا۟ مِنْهَا حَيْثُ شِئْتُمْ وَقُولُوا۟ حِطَّةٌۭ وَٱدْخُلُوا۟ ٱلْبَابَ سُجَّدًۭا نَّغْفِرْ لَكُمْ خَطِيٓـَٰٔتِكُمْ ۚ سَنَزِيدُ ٱلْمُحْسِنِينَ',
    difference: 'في البقرة: «قُلْنَا ٱدْخُلُوا۟»، «فَكُلُوا۟»، «رَغَدًۭا»، وقُدّم دخول الباب على قول حطة، و«خَطَٰيَٰكُمْ ۚ وَسَنَزِيدُ». وفي الأعراف: «قِيلَ لَهُمُ ٱسْكُنُوا۟»، «وَكُلُوا۟»، بدون «رَغَدًا»، وقُدّم قول حطة، و«خَطِيٓـَٰٔتِكُمْ ۚ سَنَزِيدُ».'
  },
  {
    id: 'mut-60',
    surahNumber: 2,
    ayahNumbers: [60],
    title: 'استسقاء موسى عليه السلام لقومه',
    firstRef: 'البقرة: ٦٠',
    firstText: '۞ وَإِذِ ٱسْتَسْقَىٰ مُوسَىٰ لِقَوْمِهِۦ فَقُلْنَا ٱضْرِب بِّعَصَاكَ ٱلْحَجَرَ ۖ فَٱنفَجَرَتْ مِنْهُ ٱثْنَتَا عَشْرَةَ عَيْنًۭا',
    secondRef: 'الأعراف: ١٦٠',
    secondText: 'وَأَوْحَيْنَآ إِلَىٰ مُوسَىٰٓ إِذِ ٱسْتَسْقَىٰهُ قَوْمُهُۥٓ أَنِ ٱضْرِب بِّعَصَاكَ ٱلْحَجَرَ ۖ فَٱنۢبَجَسَتْ مِنْهُ ٱثْنَتَا عَشْرَةَ عَيْنًۭا',
    difference: 'في البقرة: «وَإِذِ ٱسْتَسْقَىٰ مُوسَىٰ لِقَوْمِهِۦ فَقُلْنَا... فَٱنفَجَرَتْ»، وفي الأعراف: «إِذِ ٱسْتَسْقَىٰهُ قَوْمُهُۥٓ أَنِ ٱضْرِب... فَٱنۢبَجَسَتْ».'
  },
  {
    id: 'mut-126',
    surahNumber: 2,
    ayahNumbers: [126],
    title: 'دعاء إبراهيم عليه السلام للبلد الحرام',
    firstRef: 'البقرة: ١٢٦',
    firstText: 'وَإِذْ قَالَ إِبْرَٰهِۦمُ رَبِّ ٱجْعَلْ هَٰذَا بَلَدًا ءَامِنًۭا وَٱرْزُقْ أَهْلَهُۥ مِنَ ٱلثَّمَرَٰتِ مَنْ ءَامَنَ مِنْهُم بِٱللَّهِ وَٱلْيَوْمِ ٱلْءَاخِرِ',
    secondRef: 'إبراهيم: ٣٥',
    secondText: 'وَإِذْ قَالَ إِبْرَٰهِيمُ رَبِّ ٱجْعَلْ هَٰذَا ٱلْبَلَدَ ءَامِنًۭا وَٱجْنُبْنِى وَبَنِىَّ أَن نَّعْبُدَ ٱلْأَصْنَامَ',
    difference: 'في البقرة: «بَلَدًا ءَامِنًۭا» منكرًا (لأنه كان قبل البناء والاستقرار). وفي سورة إبراهيم: «ٱلْبَلَدَ ءَامِنًۭا» معرفًا بالألف واللام.'
  },
  {
    id: 'mut-134-141',
    surahNumber: 2,
    ayahNumbers: [134, 141],
    title: 'تِلْكَ أُمَّةٌ قَدْ خَلَتْ',
    firstRef: 'البقرة: ١٣٤ (الوجه ١٩)',
    firstText: 'تِلْكَ أُمَّةٌۭ قَدْ خَلَتْ ۖ لَهَا مَا كَسَبَتْ وَلَكُم مَّا كَسَبْتُمْ ۖ وَلَا تُسْـَٔلُونَ عَمَّا كَانُوا۟ يَعْمَلُونَ',
    secondRef: 'البقرة: ١٤١ (الوجه ٢٠)',
    secondText: 'تِلْكَ أُمَّةٌۭ قَدْ خَلَتْ ۖ لَهَا مَا كَسَبَتْ وَلَكُم مَّا كَسَبْتُمْ ۖ وَلَا تُسْـَٔلُونَ عَمَّا كَانُوا۟ يَعْمَلُونَ',
    difference: 'آيتان متطابقتان تمامًا في ختام الحديث عن إبراهيم وبنيه (١٣٤) وعن الأنبياء والأسباط (١٤١)، وينتقل بعد ١٤١ مباشرة إلى ربع «سَيَقُولُ ٱلسُّفَهَآءُ».'
  },
  {
    id: 'mut-136',
    surahNumber: 2,
    ayahNumbers: [136],
    title: 'الإيمان بما أُنزل إلينا وما أُنزل إلى الأنبياء',
    firstRef: 'البقرة: ١٣٦',
    firstText: 'قُولُوٓا۟ ءَامَنَّا بِٱللَّهِ وَمَآ أُنزِلَ إِلَيْنَا وَمَآ أُنزِلَ إِلَىٰٓ إِبْرَٰهِۦمَ... وَمَآ أُوتِىَ مُوسَىٰ وَعِيسَىٰ وَمَآ أُوتِىَ ٱلنَّبِيُّونَ مِن رَّبِّهِمْ',
    secondRef: 'آل عمران: ٨٤',
    secondText: 'قُلْ ءَامَنَّا بِٱللَّهِ وَمَآ أُنزِلَ عَلَيْنَا وَمَآ أُنزِلَ عَلَىٰٓ إِبْرَٰهِيمَ... وَمَآ أُوتِىَ مُوسَىٰ وَعِيسَىٰ وَٱلنَّبِيُّونَ مِن رَّبِّهِمْ',
    difference: 'في البقرة: «قُولُوٓا۟» مع «إِلَيْنَا / إِلَىٰٓ» وتكرار «وَمَآ أُوتِىَ» قبل «ٱلنَّبِيُّونَ». وفي آل عمران: «قُلْ» مع «عَلَيْنَا / عَلَىٰٓ» وحذف «وما أوتي» الثانية.'
  },
  {
    id: 'mut-173',
    surahNumber: 2,
    ayahNumbers: [173],
    title: 'إِنَّمَا حَرَّمَ عَلَيْكُمُ الْمَيْتَةَ وَالدَّمَ',
    firstRef: 'البقرة: ١٧٣',
    firstText: 'إِنَّمَا حَرَّمَ عَلَيْكُمُ ٱلْمَيْتَةَ وَٱلدَّمَ وَلَحْمَ ٱلْخِنزِيرِ وَمَآ أُهِلَّ بِهِۦ لِغَيْرِ ٱللَّهِ ۖ فَمَنِ ٱضْطُرَّ غَيْرَ بَاغٍۢ وَلَا عَادٍۢ فَلَآ إِثْمَ عَلَيْهِ ۚ إِنَّ ٱللَّهَ غَفُورٌۭ رَّحِيمٌ',
    secondRef: 'النحل: ١١٥',
    secondText: 'إِنَّمَا حَرَّمَ عَلَيْكُمُ ٱلْمَيْتَةَ وَٱلدَّمَ وَلَحْمَ ٱلْخِنزِيرِ وَمَآ أُهِلَّ لِغَيْرِ ٱللَّهِ بِهِۦ ۖ فَمَنِ ٱضْطُرَّ غَيْرَ بَاغٍۢ وَلَا عَادٍۢ فَإِنَّ ٱللَّهَ غَفُورٌۭ رَّحِيمٌۭ',
    difference: 'في البقرة: «وَمَآ أُهِلَّ بِهِۦ لِغَيْرِ ٱللَّهِ» مع زيادة «فَلَآ إِثْمَ عَلَيْهِ ۚ إِنَّ ٱللَّهَ...». وفي النحل: «وَمَآ أُهِلَّ لِغَيْرِ ٱللَّهِ بِهِۦ» ثم «فَإِنَّ ٱللَّهَ غَفُورٌۭ رَّحِيمٌۭ» مباشرة.'
  },
  {
    id: 'mut-193',
    surahNumber: 2,
    ayahNumbers: [193],
    title: 'وَقَاتِلُوهُمْ حَتَّىٰ لَا تَكُونَ فِتْنَةٌ',
    firstRef: 'البقرة: ١٩٣',
    firstText: 'وَقَٰتِلُوهُمْ حَتَّىٰ لَا تَكُونَ فِتْنَةٌۭ وَيَكُونَ ٱلدِّينُ لِلَّهِ ۖ فَإِنِ ٱنتَهَوْا۟ فَلَا عُدْوَٰنَ إِلَّا عَلَى ٱلظَّٰلِمِينَ',
    secondRef: 'الأنفال: ٣٩',
    secondText: 'وَقَٰتِلُوهُمْ حَتَّىٰ لَا تَكُونَ فِتْنَةٌۭ وَيَكُونَ ٱلدِّينُ كُلُّهُۥ لِلَّهِ ۚ فَإِنِ ٱنتَهَوْا۟ فَإِنَّ ٱللَّهَ بِمَا يَعْمَلُونَ بَصِيرٌۭ',
    difference: 'في البقرة: «وَيَكُونَ ٱلدِّينُ لِلَّهِ ۖ فَإِنِ ٱنتَهَوْا۟ فَلَا عُدْوَٰنَ إِلَّا عَلَى ٱلظَّٰلِمِينَ». وفي الأنفال: زيادة «كُلُّهُۥ» والخاتمة «فَإِنَّ ٱللَّهَ بِمَا يَعْمَلُونَ بَصِيرٌۭ».'
  }
];

export function getVocabularyForAyah(surahNumber, ayahNumber) {
  if (Number(surahNumber) !== 2) return [];
  return VERIFIED_VOCABULARY[Number(ayahNumber)] || [];
}

export function getSurahMutashabihat(surahNumber, ayahNumber = null) {
  if (Number(surahNumber) !== 2) return [];
  if (!ayahNumber) return BAQARAH_MUTASHABIHAT;
  const matching = BAQARAH_MUTASHABIHAT.filter((m) => m.ayahNumbers.includes(Number(ayahNumber)));
  return matching.length ? matching : BAQARAH_MUTASHABIHAT;
}

export async function loadQuranMeta() {
  if (quranMetaCache) return quranMetaCache;
  if (!quranMetaPromise) {
    quranMetaPromise = fetch('/Irtq/data/quran-meta.json')
      .then((response) => {
        if (!response.ok) throw new Error('تعذر تحميل فهرس القرآن الكريم');
        return response.json();
      })
      .then((data) => {
        quranMetaCache = data;
        return data;
      })
      .finally(() => {
        quranMetaPromise = null;
      });
  }
  return quranMetaPromise;
}

export async function loadSurahBundle(surahNumber = 2) {
  const num = Math.max(1, Math.min(114, Number(surahNumber) || 2));
  if (surahBundleCache.has(num)) return surahBundleCache.get(num);
  if (surahBundleInFlight.has(num)) return surahBundleInFlight.get(num);

  const p = fetch(`/Irtq/data/surahs/${num}.json`)
    .then((response) => {
      if (!response.ok) throw new Error(`تعذر تحميل بيانات السورة رقم ${num}`);
      return response.json();
    })
    .then((bundle) => {
      surahBundleCache.set(num, bundle);
      return bundle;
    })
    .finally(() => {
      surahBundleInFlight.delete(num);
    });

  surahBundleInFlight.set(num, p);
  return p;
}

export function prefetchMushafNeighbors(pageNumber) {
  const run = async () => {
    try {
      const meta = await loadQuranMeta();
      const targets = [pageNumber + 1, pageNumber - 1].filter((p) => p >= 1 && p <= 604);
      const surahsToWarm = new Set();
      for (const p of targets) {
        const info = meta.pages[p - 1];
        if (!info) continue;
        const ids = Array.isArray(info.surahs) ? info.surahs : [info.startSurah || 1];
        for (const id of ids) {
          if (!surahBundleCache.has(id)) surahsToWarm.add(id);
        }
      }
      for (const id of surahsToWarm) {
        loadSurahBundle(id).catch(() => null);
      }
    } catch {
      // ignore prefetch errors
    }
  };
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(() => {
      run();
    }, { timeout: 1200 });
  } else {
    setTimeout(run, 250);
  }
}

export async function loadMushafPageData(pageNumber = 2) {
  const pageNum = Math.max(1, Math.min(604, Number(pageNumber) || 1));
  const meta = await loadQuranMeta();
  const pageInfo = meta.pages[pageNum - 1] || meta.pages[0];
  const juzInfo = meta.juz[(pageInfo.juz || 1) - 1] || meta.juz[0];
  const surahIds = Array.isArray(pageInfo.surahs) ? pageInfo.surahs : [pageInfo.startSurah || 1];
  const bundles = await Promise.all(surahIds.map((id) => loadSurahBundle(id)));

  const sections = [];
  const allAyahs = [];

  for (const bundle of bundles) {
    const pageAyahs = bundle.ayahs.filter((a) => a.page === pageNum);
    if (!pageAyahs.length) continue;
    const startsAtAyah1 = pageAyahs[0].number === 1;
    const faceObj = bundle.faces.find((f) => f.mushafPage === pageNum);
    sections.push({
      surah: bundle.surah,
      ayahs: pageAyahs,
      startsOnPage: startsAtAyah1,
      showBismillah: startsAtAyah1 && Boolean(bundle.surah.hasBismillah),
      faceNumber: faceObj?.faceNumber || pageAyahs[0].face || 1
    });
    allAyahs.push(...pageAyahs);
  }

  return {
    page: pageNum,
    juz: pageInfo.juz,
    juzName: juzInfo?.name || `الجزء ${toArabicDigits(pageInfo.juz)}`,
    pageInfo,
    surahsOnPage: bundles.map((b) => b.surah),
    sections,
    ayahs: allAyahs
  };
}

export async function loadQuranSearchIndex() {
  if (quranIndexCache) return quranIndexCache;
  if (!quranIndexPromise) {
    quranIndexPromise = fetch('/Irtq/data/quran-index.json')
      .then((response) => {
        if (!response.ok) throw new Error('تعذر تحميل فهرس البحث القرآني');
        return response.json();
      })
      .then((data) => {
        quranIndexCache = data;
        return data;
      })
      .finally(() => {
        quranIndexPromise = null;
      });
  }
  return quranIndexPromise;
}

export async function loadQuranData() {
  if (quranCache) return quranCache;
  try {
    const response = await fetch('/Irtq/data/quran.json');
    if (response.ok) {
      quranCache = await response.json();
      return quranCache;
    }
  } catch {
    // fallback to surah 2 bundle
  }
  const bundle = await loadSurahBundle(2);
  quranCache = { surah: bundle.surah, faces: bundle.faces, ayahs: bundle.ayahs };
  return quranCache;
}

export async function loadTafsirData() {
  if (tafsirCache) return tafsirCache;
  const response = await fetch('/Irtq/data/tafsir.json');
  if (!response.ok) {
    throw new Error('تعذر تحميل بيانات التفسير');
  }
  tafsirCache = await response.json();
  return tafsirCache;
}

export async function loadAdhkarData() {
  if (adhkarCache) return adhkarCache;
  if (!adhkarPromise) {
    adhkarPromise = fetch('/Irtq/data/adhkar.json')
      .then((response) => {
        if (!response.ok) throw new Error('تعذر تحميل بيانات الأذكار');
        return response.json();
      })
      .then((data) => {
        adhkarCache = data;
        return data;
      })
      .finally(() => {
        adhkarPromise = null;
      });
  }
  return adhkarPromise;
}

export function getTasmee3Rank(count) {
  const num = Number(count) || 0;
  return TASMEE3_RANKS.find((r) => num >= r.min) || TASMEE3_RANKS[TASMEE3_RANKS.length - 1];
}

export function getAudioProviderMeta(providerId = 'islamic_network') {
  return AUDIO_PROVIDERS[providerId] || AUDIO_PROVIDERS.islamic_network;
}

export function getAyahAudioUrl(ayah, providerId = 'islamic_network', customBaseUrl = '') {
  const provider = getAudioProviderMeta(providerId);
  return provider.buildUrl(ayah, customBaseUrl);
}

export function getAyahAudioUrlsWithFallbacks(ayah, providerId = 'islamic_network', customBaseUrl = '') {
  const provider = getAudioProviderMeta(providerId);
  const raw = typeof provider.buildFallbackUrls === 'function'
    ? provider.buildFallbackUrls(ayah, customBaseUrl)
    : [provider.buildUrl(ayah, customBaseUrl)];
  return Array.from(new Set(raw.filter(Boolean)));
}

export function getSurahAudioUrls(surahBundle, surahNumber, providerId = 'islamic_network', customBaseUrl = '') {
  const provider = getAudioProviderMeta(providerId);
  const sNum = Number(surahNumber || surahBundle?.surah?.number || 1);
  if (provider.mode === 'surah') {
    return [provider.buildUrl({ surahNumber: sNum }, customBaseUrl)];
  }
  const ayahs = Array.isArray(surahBundle?.ayahs) ? surahBundle.ayahs : [];
  return ayahs.map((a) => provider.buildUrl({ ...a, surahNumber: a.surahNumber || sNum }, customBaseUrl));
}

/**
 * يحسب موعد التسميع الرسمي القادم بناءً على أيام المجموعة الرسمية فقط:
 * السبت (6)، الاثنين (1)، الأربعاء (3)
 */
export function getNextOfficialTasmee3Session(referenceDate = new Date()) {
  const officialIndexes = [6, 1, 3];
  const arabicDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const todayIdx = today.getDay();
  const isOfficialToday = officialIndexes.includes(todayIdx);

  let daysUntilNext = 0;
  if (!isOfficialToday) {
    for (let offset = 1; offset <= 7; offset++) {
      const candidate = (todayIdx + offset) % 7;
      if (officialIndexes.includes(candidate)) {
        daysUntilNext = offset;
        break;
      }
    }
  }

  const nextDate = new Date(today);
  nextDate.setDate(today.getDate() + daysUntilNext);
  const nextDayName = arabicDays[nextDate.getDay()];

  let relativeLabel = '';
  if (daysUntilNext === 0) {
    relativeLabel = 'اليوم (يوم تسميع رسمي)';
  } else if (daysUntilNext === 1) {
    relativeLabel = 'غدًا';
  } else {
    relativeLabel = `بعد ${toArabicDigits(daysUntilNext)} أيام`;
  }

  let formattedGregorian = '';
  let formattedHijri = '';
  try {
    formattedGregorian = new Intl.DateTimeFormat('ar-SA', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(nextDate);

    formattedHijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(nextDate);
  } catch {
    formattedGregorian = nextDate.toLocaleDateString('ar');
  }

  return {
    isOfficialToday,
    todayDayIndex: todayIdx,
    todayDayName: arabicDays[todayIdx],
    nextDayIndex: nextDate.getDay(),
    nextDayName,
    daysUntilNext,
    relativeLabel,
    formattedGregorian,
    formattedHijri
  };
}

/**
 * تقييم الشارات الحقيقية بناءً على إحصائيات المستخدم الفعلية في القرآن والأذكار
 */
export function evaluateBadges(stats) {
  const quranPagesDone = stats.quranPagesCompleted ?? stats.allStandardCompleted ?? 0;
  const completedSurahs = stats.completedSurahsCount || 0;

  const definitions = [
    {
      id: 'first_tasmee3',
      title: 'أول تسميع',
      description: 'تسجيل أول تسميع لوجه من القرآن الكريم',
      target: 1,
      current: stats.totalTasmee3,
      unlocked: stats.totalTasmee3 >= 1,
      icon: 'sparkles'
    },
    {
      id: 'ten_tasmee3',
      title: '١٠ تسميعات',
      description: 'إتمام ١٠ مرات تسميع في رحلة الثبات',
      target: 10,
      current: stats.totalTasmee3,
      unlocked: stats.totalTasmee3 >= 10,
      icon: 'flame'
    },
    {
      id: 'face_33',
      title: '٣٣ تسميعًا',
      description: 'إتمام هدف ٣٣ مرة لوجه كامل من المصحف',
      target: 1,
      current: quranPagesDone,
      unlocked: quranPagesDone >= 1,
      icon: 'award'
    },
    {
      id: 'beyond_100',
      title: 'تجاوز الهدف',
      description: 'مواصلة التسميع بعد ٣٣ مرة وتجاوز نسبة ١٠٠٪',
      target: 34,
      current: stats.maxFaceCount,
      unlocked: stats.maxFaceCount > 33,
      icon: 'trending'
    },
    {
      id: 'hundred_tasmee3',
      title: '١٠٠ تسميع',
      description: 'بلوغ ١٠٠ تسميع إجمالي في جميع الأوجه والسور',
      target: 100,
      current: stats.totalTasmee3,
      unlocked: stats.totalTasmee3 >= 100,
      icon: 'crown'
    },
    {
      id: 'quran_pages_10',
      title: 'عشر صفحات متقنة',
      description: 'إتمام هدف ٣٣ مرة لعشر صفحات من المصحف',
      target: 10,
      current: quranPagesDone,
      unlocked: quranPagesDone >= 10,
      icon: 'book'
    },
    {
      id: 'surah_complete',
      title: 'إتمام سورة كاملة',
      description: 'إتمام جميع أوجه سورة كاملة من القرآن الكريم بتسميع ٣٣ مرة',
      target: 1,
      current: completedSurahs,
      unlocked: completedSurahs >= 1,
      icon: 'trophy'
    },
    {
      id: 'adhkar_sabah',
      title: 'إتمام أذكار الصباح',
      description: 'إكمال جميع أذكار الصباح بنسبة ١٠٠٪',
      target: 1,
      current: stats.completedAdhkarCategories.includes('sabah') ? 1 : 0,
      unlocked: stats.completedAdhkarCategories.includes('sabah'),
      icon: 'sunrise'
    },
    {
      id: 'adhkar_masaa',
      title: 'إتمام أذكار المساء',
      description: 'إكمال جميع أذكار المساء بنسبة ١٠٠٪',
      target: 1,
      current: stats.completedAdhkarCategories.includes('masaa') ? 1 : 0,
      unlocked: stats.completedAdhkarCategories.includes('masaa'),
      icon: 'sunset'
    },
    {
      id: 'streak_days',
      title: 'الاستمرار في المداومة',
      description: 'تسجيل نشاط قرآني أو ذكري في ٣ أيام مختلفة',
      target: 3,
      current: stats.activeDaysCount,
      unlocked: stats.activeDaysCount >= 3,
      icon: 'calendar'
    }
  ];

  return definitions.map((b) => ({
    ...b,
    progressPercent: Math.min(100, Math.round((Math.min(b.current, b.target) / b.target) * 100))
  }));
}

export function toArabicDigits(value) {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(value).replace(/\d/g, (d) => digits[Number(d)]);
}

export function normalizeArabic(text) {
  if (!text) return '';
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

/**
 * محرك المراجعة المتباعدة: يحدد الأوجه التي حان وقت مراجعتها بناءً على آخر تفاعل وعدد التكرارات
 */
export function computeSpacedRepetitionQueue(allFaces = [], surahsMeta = [], now = new Date()) {
  const nowMs = now.getTime();
  const DAY_MS = 86400000;
  const intervals = [1, 3, 7, 14, 30];
  const dueItems = [];
  const upcomingItems = [];

  for (const face of allFaces) {
    if (!face || (face.count || 0) <= 0) continue;
    const historyLen = Array.isArray(face.history) ? face.history.length : 0;
    const latestLogTs = Array.isArray(face.logs) && face.logs.length > 0 ? face.logs[0]?.timestamp : null;
    const lastTsStr = latestLogTs || face.updatedAt;
    const lastMs = lastTsStr ? Date.parse(lastTsStr) : 0;
    if (!Number.isFinite(lastMs) || lastMs <= 0) continue;

    const daysElapsed = Math.max(0, (nowMs - lastMs) / DAY_MS);
    const stageIdx = Math.min(
      intervals.length - 1,
      Math.max(0, Math.floor((face.count || 0) / 15) + Math.min(2, Math.floor(historyLen / 8)))
    );
    const intervalDays = intervals[stageIdx];
    const overdueDays = daysElapsed - intervalDays;
    const surahNumber = Number(face.surahNumber) || 2;
    const sMeta = Array.isArray(surahsMeta) ? surahsMeta[surahNumber - 1] : null;
    const item = {
      faceId: face.id,
      surahNumber,
      surahName: sMeta?.shortName || '',
      faceTitle: face.title,
      mushafPage: face.mushafPage || 1,
      count: face.count || 0,
      target: face.target || TASMEE3_TARGET,
      intervalDays,
      daysSinceLast: Math.floor(daysElapsed),
      overdueDays: Number(overdueDays.toFixed(1))
    };

    if (overdueDays >= 0) {
      dueItems.push(item);
    } else {
      upcomingItems.push({ ...item, daysUntilDue: Math.ceil(Math.abs(overdueDays)) });
    }
  }

  dueItems.sort((a, b) => b.overdueDays - a.overdueDays);
  upcomingItems.sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  return {
    dueItems,
    upcomingItems,
    dueCount: dueItems.length
  };
}

/**
 * ملخص خطة الختمة اليومية وحساب تاريخ الإتمام المتوقع
 */
export function computeKhatmaPlanSummary({
  totalPages = 604,
  pagesDone = 0,
  dailyTargetPages = 2,
  todayPagesDone = 0,
  now = new Date()
} = {}) {
  const safeTotal = Math.max(1, Number(totalPages) || 604);
  const safeDone = Math.max(0, Math.min(safeTotal, Number(pagesDone) || 0));
  const safeDaily = Math.max(1, Math.min(40, Number(dailyTargetPages) || 2));
  const remainingPages = Math.max(0, safeTotal - safeDone);
  const daysRemaining = remainingPages === 0 ? 0 : Math.ceil(remainingPages / safeDaily);

  const etaDate = new Date(now.getTime() + daysRemaining * 86400000);
  let etaFormatted = '';
  try {
    etaFormatted = new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(etaDate);
  } catch {
    etaFormatted = etaDate.toISOString().slice(0, 10);
  }

  return {
    totalPages: safeTotal,
    pagesDone: safeDone,
    remainingPages,
    dailyTargetPages: safeDaily,
    todayPagesDone: Math.max(0, Number(todayPagesDone) || 0),
    todayGoalMet: Number(todayPagesDone || 0) >= safeDaily,
    percent: Math.round((safeDone / safeTotal) * 100),
    daysRemaining,
    etaFormatted
  };
}

