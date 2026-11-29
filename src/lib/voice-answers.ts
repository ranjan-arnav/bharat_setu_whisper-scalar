// Short spoken answers in English, Hinglish and the main Indian languages.
// Used wherever the app asks a yes/no question aloud, so people can answer by
// voice instead of tapping. Kept strict: anything longer than a few words is
// treated as a new request, not an answer.

const words = (raw: string) => raw.toLowerCase().replace(/[.,!?।]/g, ' ').trim();
const short = (raw: string) => words(raw).split(/\s+/).filter(Boolean).length <= 5;

const YES_LATIN = /\b(yes|yeah|yep|yup|sure|correct|right|ok|okay|confirm|haan|han|ha|haa|ji|jee|theek|thik|sahi|bilkul|kar do|karo)\b/;
const YES_SCRIPT = /(हाँ|हां|हा|जी|ठीक|सही|बिल्कुल|ஆம்|சரி|అవును|సరే|হ্যাঁ|ঠিক|होय|બરાબર|હા|ಹೌದು|ಸರಿ|അതെ|ശരി|ਹਾਂ|ਠੀਕ|ହଁ|ہاں|ठिक)/;
const NO_LATIN = /\b(no|nope|nah|wrong|not right|nahi|nahin|nai|mat|galat|cancel|stop)\b/;
const NO_SCRIPT = /(नहीं|नही|गलत|ग़लत|मत|இல்லை|కాదు|లేదు|না|नाही|ના|ಇಲ್ಲ|അല്ല|ഇല്ല|ਨਹੀਂ|ନା|نہیں)/;

export function isYes(raw: string): boolean {
  if (!short(raw) || isNo(raw)) return false;
  return YES_LATIN.test(words(raw)) || YES_SCRIPT.test(raw);
}

export function isNo(raw: string): boolean {
  if (!short(raw)) return false;
  return NO_LATIN.test(words(raw)) || NO_SCRIPT.test(raw);
}

/** "Submit", "file it", "send it", "jama karo", "भेज दो" — or a plain yes. */
export function isSubmit(raw: string): boolean {
  if (!short(raw)) return false;
  const t = words(raw);
  return /\b(submit|file it|send it|send|save it|done|jama|bhej)\b/.test(t)
    || /(जमा|भेज|दर्ज कर|सबमिट)/.test(raw)
    || isYes(raw);
}

export function isCancel(raw: string): boolean {
  if (!short(raw)) return false;
  return /\b(cancel|stop|close|leave it|rehne do|chhodo)\b/.test(words(raw)) || /(रद्द|रहने दो|छोड़ो|बंद)/.test(raw);
}
