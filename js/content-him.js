// js/content-him.js
// The same letters as content.js, written by Nour to Adam: shown on Adam's own account instead of hers.
// Same ids and same order as OPEN_WHEN_LETTERS, so the two decks always line up. Edit the words freely.

// `label` completes "افتح لما…" on its card
export const OPEN_WHEN_LETTERS_HIM = [
  {
    id: "miss-me",
    label: "تحتاج تضحك",
    // The title of its card in the chat
    mood: "آدم مفتقد نور",
    chip: "تحتاج تضحك",
    texts: [
      "افتكر آخر مرة ضحكت من قلبك، وعيدها النهاردة.",
      "ابعت لحد بتحبه رسالة صغيرة دلوقتي.",
    ],
  },
  {
    id: "sad",
    label: "تكون زعلان",
    // The title of its card in the chat
    mood: "آدم زعلان",
    chip: "زعلان",
    texts: [
      "خد نفس عميق، اليوم ده هيعدي.",
      "اكتب اللي مضايقك في ورقة، وبعدين قطّعها.",
    ],
  },
  {
    id: "cant-sleep",
    label: "مايجيلكش نوم",
    // The title of its card in the chat
    mood: "آدم مش جايله نوم",
    chip: "أرق",
    texts: [
      "سيب الموبايل وجرب تقرا صفحتين.",
      "اشرب حاجة دافية وافتكر ٣ حاجات حلوة حصلت النهاردة.",
    ],
  },
  {
    id: "angry",
    label: "تكون زعلان مني",
    // The title of its card in the chat
    mood: "آدم زعلان من نور",
    chip: "زعلان مني",
    texts: [
      "خد خمس دقايق لنفسك قبل ما ترد.",
      "الكلام بهدوء بيحل أكتر من الصوت العالي.",
    ],
  },
  {
    id: "doubt",
    label: "تشكّ في نفسك",
    // The title of its card in the chat
    mood: "آدم شاكك في نفسه",
    chip: "شاكك في نفسك",
    texts: [
      "إنت عملت حاجات أصعب من كده قبل كده.",
      "قارن نفسك بنفسك من سنة، مش بحد تاني.",
    ],
  },
  {
    id: "happy",
    label: "تكون فرحان",
    // The title of its card in the chat
    mood: "آدم فرحان",
    chip: "فرحان",
    texts: [
      "احفظ اللحظة دي، صورها أو اكتبها.",
      "شارك الفرحة مع حد، هتكبر.",
    ],
  },
  {
    id: "heavy-day",
    label: "يومك يكون صعب",
    // The title of its card in the chat
    mood: "آدم يومه صعب",
    chip: "يومك صعب",
    texts: [
      "قسّم اليوم لحاجات صغيرة، وخلّص واحدة بس.",
      "مش لازم كل حاجة تخلص النهاردة.",
    ],
  },
  {
    id: "anxious",
    label: "تكون قلقان",
    // The title of its card in the chat
    mood: "آدم قلقان",
    chip: "قلقان",
    texts: [
      "اختار أصغر حاجة في القايمة وابدأ بيها.",
      "اللي في إيدك اعمله، والباقي سيبه لبكرة.",
    ],
  },
];

export const LETTER_GREETING_HIM = "Dear Adam";
export const LETTER_SIGNATURE_HIM = "Yours Nour";

// The gifts on Adam's own scratch card: the same gifts as LOVE_COUPONS (same ids and order), given by Nour to him.
export const LOVE_COUPONS_HIM = [
  { id: "outing", icon: "🎡", title: "خروجة على مزاجك", note: "المكان والوقت انت اللي تحددهم" },
  { id: "food", icon: "🍕", title: "أكلة من اختيارك", note: "حتى لو كانت سوشي 🙃" },
  { id: "win-argument", icon: "🏳️", title: "تكسب أي خناقة", note: "من غير نقاش، أنا موافقة مقدمًا" },
  { id: "wish", icon: "✨", title: "أمنية واحدة", note: "أي حاجة في حدود المعقول… تقريبًا" },
  { id: "sorry", icon: "🤍", title: "سماح فوري", note: "تستخدمه لما تكون مزعلني" },
  { id: "ice-cream", icon: "🍦", title: "آيس كريم", note: "بالحجم العائلي وليك لوحدك" },
  { id: "vent", icon: "👂", title: "يوم فضفضة", note: "تشتكي من أي حاجة وأنا أسمع بس من غير نصايح" },
  { id: "surprise-gift", icon: "🎁", title: "هدية صغيرة مستخبية", note: "هتعرفها لما تشوفني" },
  { id: "coffee", icon: "☕", title: "قهوة", note: "في الكافيه اللي تحبه" },
  { id: "no-phone", icon: "📵", title: "ساعة من غير موبايل", note: "أنا ليك بس" },
  { id: "nap", icon: "😴", title: "نومة من غير إزعاج", note: "وأنا ألتزم بالهدوء" },
  { id: "letter", icon: "📝", title: "جواب بخط إيدي", note: "أكتبه وانت تحتفظ بيه" },
  { id: "game", icon: "🎲", title: "لعبة من اختيارك", note: "ألعب معاك اللي تحبها وأسيبك تكسب 😄" },
  { id: "pick-outfit", icon: "👗", title: "انت تختار لبسي", note: "وأنا ألبس اللي تقول عليه من غير اعتراض" },
  { id: "walk", icon: "🚶", title: "نخرج نتمشى", note: "نمشي سوا من غير وجهة، ونتكلم في أي حاجة ونضحك" },
  { id: "car-ride", icon: "🚗", title: "نخرج نتفسح بالعربية", note: "ونقضي وقت لطيف" },
  { id: "cafe", icon: "🏪", title: "نروح كافيه", note: "الكافيه اللي تحبه، نقعد براحتنا ومحدش يستعجلنا" },
  { id: "night-drive", icon: "🌃", title: "لفة بالعربية بالليل", note: "شوارع فاضية ومود هادي وانت جنبي" },
  { id: "movie-night", icon: "🍿", title: "ليلة فيلم في البيت", note: "بطانية وسناكس وفيلم من اختيارك" },
  { id: "dessert", icon: "🍰", title: "نروح نجيب حلو", note: "أي حلو نفسك فيه، حتى لو أكتر من نوع" },
  { id: "breakfast", icon: "🥐", title: "فطار برا سوا", note: "نصحى بدري شوية ونفطر في مكان جديد" },
  { id: "street-food", icon: "🌯", title: "أكل شارع", note: "نلف نجرب أكلات بسيطة وحلوة" },
  { id: "photos", icon: "📸", title: "جلسة تصوير", note: "أصورك براحتي وانت تختار أحلى صورة" },
  { id: "shopping", icon: "🛍️", title: "خروجة شوبينج", note: "ألف معاك في المحلات من غير ما أزهق" },
  { id: "bookstore", icon: "📚", title: "مشوار مكتبة", note: "نختار كتاب كل واحد للتاني" },
  { id: "cook", icon: "👩‍🍳", title: "نطبخ سوا", note: "نختار أكلة ونعملها مع بعض حتى لو باظت" },
  { id: "stargazing", icon: "⭐", title: "نقعد نبص على النجوم", note: "في مكان بعيد عن الزحمة والنور" },
  { id: "your-day", icon: "👑", title: "يوم كله على مزاجك", note: "انت الملك وأنا في خدمتك من الصبح" },
  { id: "veto", icon: "🚫", title: "كوبون إلغاء", note: "يلغي آخر كوبون نور استخدمته، ومن غير نقاش 😈" },
  { id: "remote", icon: "📺", title: "الريموت بتاعك", note: "ليلة كاملة انت اللي تختار نتفرج على إيه" },
  { id: "yes-day", icon: "✅", title: "يوم حاضر", note: "كل اللي تطلبه النهارده ردّي عليه حاضر" },
  { id: "snacks", icon: "🍫", title: "سناكس مفاجأة", note: "أجيبلك أكتر حاجة بتحبها من غير ما تطلب" },
];

// The secret behind the small heart above "Our Map", on Adam's own account: from Nour to him.
export const SECRET_MESSAGE_HIM = "لقيت السر! القلب الصغير ده كان مستخبي هنا من الأول.";
export const SECRET_FOOTNOTE_HIM = "جايزتك: ابتسامة النهاردة 🤫";
