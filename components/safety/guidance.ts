/**
 * [INPUT]: Uses the emergency channels and safety instructions in docs/09.
 * [OUTPUT]: Exports three curated sets of safety text and their language tags.
 * [POS]: Sole source of the text eligible for optional local speech.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
export const guidance = {
  "en-IN": {
    name: "English",
    title: "Safety guidance",
    physical: "If you are in immediate danger, call 112 if it is safe to speak. If someone nearby could hear you, consider reaching a trusted person from a safer place or device.",
    money: "If you sent money, call 1930 and contact your bank now using its official number.",
    pressure: "If a caller threatens arrest or demands payment, end the call if safe. Check with the agency using a number you find independently. Keep passwords, PINs and one-time codes private.",
    listen: "Read aloud", stop: "Stop reading", unavailable: "Read the text above. A local voice for English (India) is unavailable on this device.",
  },
  "hi-IN": {
    name: "हिन्दी",
    title: "सुरक्षा के लिए सुझाव",
    physical: "अगर आप अभी खतरे में हैं और फ़ोन पर बात करना सुरक्षित है, तो 112 पर कॉल करें। अगर कोई आपकी बात सुन सकता है, तो किसी सुरक्षित जगह या दूसरे फ़ोन से किसी भरोसेमंद व्यक्ति से संपर्क करने पर विचार करें।",
    money: "अगर आपने पैसे भेजे हैं, तो अभी 1930 पर कॉल करें और अपने बैंक के आधिकारिक नंबर पर संपर्क करें।",
    pressure: "अगर कोई फ़ोन पर गिरफ़्तारी की धमकी देता है या पैसे माँगता है, तो सुरक्षित होने पर कॉल बंद करें। उस विभाग का नंबर खुद ढूँढकर पुष्टि करें। पासवर्ड, पिन और ओटीपी किसी को न दें।",
    listen: "सुनें", stop: "पढ़ना बंद करें", unavailable: "ऊपर दिए गए सुझाव पढ़ें। इस डिवाइस पर हिन्दी की स्थानीय आवाज़ उपलब्ध नहीं है।",
  },
  "bn-IN": {
    name: "বাংলা",
    title: "নিরাপত্তার পরামর্শ",
    physical: "আপনি এখনই বিপদে থাকলে এবং ফোনে কথা বলা নিরাপদ হলে 112 নম্বরে ফোন করুন। কাছাকাছি কেউ আপনার কথা শুনতে পেলে, নিরাপদ জায়গা বা অন্য ফোন থেকে বিশ্বস্ত কারও সঙ্গে যোগাযোগ করার কথা ভাবুন।",
    money: "আপনি টাকা পাঠিয়ে থাকলে এখনই 1930 নম্বরে ফোন করুন। আপনার ব্যাঙ্কের সরকারি যোগাযোগ নম্বর দেখে ব্যাঙ্কেও ফোন করুন।",
    pressure: "কেউ ফোনে গ্রেপ্তারের ভয় দেখালে বা টাকা চাইলে, নিরাপদ হলে কলটি কেটে দিন। নিজে সংশ্লিষ্ট দপ্তরের নম্বর খুঁজে নিয়ে যাচাই করুন। পাসওয়ার্ড, পিন বা ওটিপি কাউকে দেবেন না।",
    listen: "শুনুন", stop: "পড়া বন্ধ করুন", unavailable: "উপরের পরামর্শগুলি পড়ুন। এই ডিভাইসে বাংলার জন্য স্থানীয় কণ্ঠস্বর পাওয়া যাচ্ছে না।",
  },
} as const;

export type GuidanceLanguage = keyof typeof guidance;
export const guidanceLanguages: GuidanceLanguage[] = ["en-IN", "hi-IN", "bn-IN"];
