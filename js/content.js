// js/content.js
// Everything written for Nour in the interactive parts of the book. Edit the words freely;
// the scripts only read these lists.

export const ENGAGEMENT_DATE = new Date("2026-06-20T00:00:00");
// The wedding day: the countdown on the story page runs to it until the timeline has its own wedding moment
export const WEDDING_DATE = new Date("2027-03-15T00:00:00");

// `label` completes "افتحي لما…" on its card. `texts` holds the wordings of the letter: each time the card is opened
// it shows one she has not read yet, and starts over once all have been read. Keep each one short and true.
export const OPEN_WHEN_LETTERS = [
  {
    id: "miss-me",
    label: "تحتاج تضحك",
    // The title of its card in the chat
    mood: "نور مفتقدة آدم",
    chip: "تحتاج تضحك",
    texts: [
      "افتكر آخر مرة ضحكت من قلبك، وعيدها النهاردة.",
      "ابعت لحد بتحبه رسالة صغيرة دلوقتي.",
    ],
  },
  {
    id: "sad",
    label: "تكوني زعلانة",
    // The title of its card in the chat
    mood: "نور زعلانة",
    chip: "زعلانة",
    texts: [
      "خد نفس عميق، اليوم ده هيعدي.",
      "اكتب اللي مضايقك في ورقة، وبعدين قطّعها.",
    ],
  },
  {
    id: "cant-sleep",
    label: "مايجيلكيش نوم",
    // The title of its card in the chat
    mood: "نور مش جايلها نوم",
    chip: "أرق",
    texts: [
      "سيب الموبايل وجرب تقرا صفحتين.",
      "اشرب حاجة دافية وافتكر ٣ حاجات حلوة حصلت النهاردة.",
    ],
  },
  {
    id: "angry",
    label: "تكوني زعلانة مني",
    // The title of its card in the chat
    mood: "نور زعلانة من آدم",
    chip: "زعلانة مني",
    texts: [
      "خد خمس دقايق لنفسك قبل ما ترد.",
      "الكلام بهدوء بيحل أكتر من الصوت العالي.",
    ],
  },
  {
    id: "doubt",
    label: "تشكّي في نفسك",
    // The title of its card in the chat
    mood: "نور شاكّة في نفسها",
    chip: "شاكّة في نفسك",
    texts: [
      "إنت عملت حاجات أصعب من كده قبل كده.",
      "قارن نفسك بنفسك من سنة، مش بحد تاني.",
    ],
  },
  {
    id: "happy",
    label: "تكوني فرحانة",
    // The title of its card in the chat
    mood: "نور فرحانة",
    chip: "فرحانة",
    texts: [
      "احفظ اللحظة دي، صورها أو اكتبها.",
      "شارك الفرحة مع حد، هتكبر.",
    ],
  },
  {
    id: "heavy-day",
    label: "يومك يكون صعب",
    // The title of its card in the chat
    mood: "نور يومها صعب",
    chip: "يومك صعب",
    texts: [
      "قسّم اليوم لحاجات صغيرة، وخلّص واحدة بس.",
      "مش لازم كل حاجة تخلص النهاردة.",
    ],
  },
  {
    id: "anxious",
    label: "تكوني قلقانة",
    // The title of its card in the chat
    mood: "نور قلقانة",
    chip: "قلقانة",
    texts: [
      "اختار أصغر حاجة في القايمة وابدأ بيها.",
      "اللي في إيدك اعمله، والباقي سيبه لبكرة.",
    ],
  },
];

// The "محتاجاك دلوقتي" button appears when she tries a second letter after taking today's, and sends this in the app's
// chat; on Adam's own account it sends the second line to Nour instead
export const NEED_ME_TEXT = "محتاجاك دلوقتي 🤍";
export const NEED_ME_TEXT_HIM = "محتاجك دلوقتي 🤍";

// The secret behind the small heart above "Our Map": seven taps in a row open it. A short line only the two of you know.
export const SECRET_MESSAGE = "لقيت السر! القلب الصغير ده كان مستخبي هنا من الأول.";
export const SECRET_FOOTNOTE = "جايزتك: ابتسامة النهاردة 🤫";

export const LETTER_GREETING = "Dear Nour";
export const LETTER_SIGNATURE = "Yours Adam";

// The gifts: one is hidden under the scratch card each day, and none repeats until all have been seen.
export const LOVE_COUPONS = [
  { id: "outing", icon: "🎡", title: "خروجة على مزاجك", note: "المكان والوقت انتي اللي تحدديهم" },
  { id: "food", icon: "🍕", title: "أكلة من اختيارك", note: "حتى لو كانت سوشي 🙃" },
  { id: "win-argument", icon: "🏳️", title: "تكسبي أي خناقة", note: "من غير نقاش، أنا موافق مقدمًا" },
  { id: "wish", icon: "✨", title: "أمنية واحدة", note: "أي حاجة في حدود المعقول… تقريبًا" },
  { id: "sorry", icon: "🤍", title: "سماح فوري", note: "تستخدميه لما تكوني مزعلاني" },
  { id: "ice-cream", icon: "🍦", title: "آيس كريم", note: "بالحجم العائلي وليكي لوحدك" },
  { id: "vent", icon: "👂", title: "يوم فضفضة", note: "تشتكي من أي حاجة وأنا أسمع بس من غير نصايح" },
  { id: "surprise-gift", icon: "🎁", title: "هدية صغيرة مستخبية", note: "هتعرفيها لما تشوفيني" },
  { id: "coffee", icon: "☕", title: "قهوة", note: "في الكافيه اللي تحبيه" },
  { id: "no-phone", icon: "📵", title: "ساعة من غير موبايل", note: "أنا ليكي بس" },
  { id: "nap", icon: "😴", title: "نومة من غير إزعاج", note: "وأنا ألتزم بالهدوء" },
  { id: "letter", icon: "📝", title: "جواب بخط إيدي", note: "أكتبه وانتي تحتفظي بيه" },
  { id: "game", icon: "🎲", title: "لعبة من اختيارك", note: "ألعب معاكي اللي تحبيها وأسيبك تكسبي 😄" },
  { id: "pick-outfit", icon: "👕", title: "انتي تختاري لبسي", note: "وأنا ألبس اللي تقولي عليه من غير اعتراض" },
  { id: "walk", icon: "🚶‍♀️", title: "نخرج نتمشى", note: "نمشي سوا من غير وجهة، ونتكلم في أي حاجة ونضحك" },
  { id: "car-ride", icon: "🚗", title: "نخرج نتفسح بالعربية", note: "ونقضي وقت لطيف" },
  { id: "cafe", icon: "🏪", title: "نروح كافيه", note: "الكافيه اللي تحبيه، نقعد براحتنا ومحدش يستعجلنا" },
  { id: "night-drive", icon: "🌃", title: "لفة بالعربية بالليل", note: "شوارع فاضية ومود هادي وانتي جنبي" },
  { id: "movie-night", icon: "🍿", title: "ليلة فيلم في البيت", note: "بطانية وسناكس وفيلم كارتون من اختيارك" },
  { id: "dessert", icon: "🍰", title: "نروح نجيب حلو", note: "أي حلو نفسك فيه، حتى لو أكتر من نوع" },
  { id: "breakfast", icon: "🥐", title: "فطار برا سوا", note: "نصحى بدري شوية ونفطر في مكان جديد" },
  { id: "street-food", icon: "🌯", title: "أكل شارع", note: "نلف نجرب أكلات بسيطة وحلوة" },
  { id: "photos", icon: "📸", title: "جلسة تصوير", note: "أصورك براحتي وانتي تختاري أحلى صورة" },
  { id: "shopping", icon: "🛍️", title: "خروجة شوبينج", note: "ألف معاكي في المحلات من غير ما أزهق" },
  { id: "bookstore", icon: "📚", title: "مشوار مكتبة", note: "نختار كتاب كل واحد للتاني" },
  { id: "cook", icon: "👩‍🍳", title: "نطبخ سوا", note: "نختار أكلة ونعملها مع بعض حتى لو باظت" },
  { id: "stargazing", icon: "⭐", title: "نقعد نبص على النجوم", note: "في مكان بعيد عن الزحمة والنور" },
  { id: "your-day", icon: "👑", title: "يوم كله على مزاجك", note: "انتي الملكة وأنا في خدمتك من الصبح" },
  { id: "veto", icon: "🚫", title: "كوبون إلغاء", note: "يلغي آخر كوبون آدم استخدمه، ومن غير نقاش 😈" },
  { id: "remote", icon: "📺", title: "الريموت بتاعك", note: "ليلة كاملة انتي اللي تختاري نتفرج على إيه" },
  { id: "yes-day", icon: "✅", title: "يوم حاضر", note: "كل اللي تطلبيه النهارده ردّي عليه حاضر" },
  { id: "snacks", icon: "🍫", title: "سناكس مفاجأة", note: "أجيبلك أكتر حاجة بتحبيها من غير ما تطلبي" },
];

// The joke ticket that sometimes comes up instead of a gift, and how often (30% of the days).
export const BETTER_LUCK_COUPON = { id: "better-luck", icon: "😛", title: "حظ أوفر المرة القادمة", note: "" };
export const BETTER_LUCK_CHANCE = 0.3;

// What is sent in the app's chat when she uses a coupon. `{title}` and `{icon}` are replaced with the coupon's title and emoji.
export const COUPON_USE_TEXT = "الكوبون ده بتاعي دلوقتي 😌\n{title} {icon}";

// The id of the veto coupon, and what goes in the chat when it cancels the other one's last coupon
export const VETO_COUPON_ID = "veto";
export const VETO_USE_TEXT = "استخدمت كوبون الإلغاء 🚫😈\nكوبون «{title} {icon}» اتلغى";
