// Rule-based scheme eligibility check used by the voice/chat "Am I eligible for
// any schemes?" flow. Works without any AI key. Criteria are simplified from
// public central-scheme guidelines; final eligibility is decided by the
// department, and the app says so.

export type EligibilityAnswers = {
  occupation: 'farmer' | 'worker' | 'student' | 'business' | 'homemaker' | 'unemployed' | 'other';
  annualIncome: number | null; // rupees per year
  age: number | null;
  bpl: boolean | null; // has BPL / Antyodaya / priority ration card
};

export type SchemeMatch = { name: string; benefit: string; documents: string[] };

type Rule = SchemeMatch & { fits: (a: EligibilityAnswers) => boolean };

const lowIncome = (a: EligibilityAnswers, limit: number) => a.bpl === true || (a.annualIncome !== null && a.annualIncome <= limit);
const ageBetween = (a: EligibilityAnswers, min: number, max: number) => a.age !== null && a.age >= min && a.age <= max;

const RULES: Rule[] = [
  { name: 'PM-KISAN', benefit: '₹6,000 a year in three instalments', documents: ['Aadhaar', 'Bank account linked to Aadhaar', 'Land records'], fits: (a) => a.occupation === 'farmer' },
  { name: 'PM Fasal Bima Yojana', benefit: 'Crop insurance at a low premium', documents: ['Aadhaar', 'Land records', 'Sowing certificate', 'Bank passbook'], fits: (a) => a.occupation === 'farmer' },
  { name: 'Kisan Credit Card', benefit: 'Low-interest crop loans', documents: ['Aadhaar', 'Land records', 'Passport photo'], fits: (a) => a.occupation === 'farmer' },
  { name: 'Ayushman Bharat PM-JAY', benefit: 'Free hospital treatment up to ₹5 lakh per family per year', documents: ['Aadhaar', 'Ration card'], fits: (a) => lowIncome(a, 250000) },
  { name: 'Ayushman Vay Vandana', benefit: 'Free hospital cover up to ₹5 lakh for people aged 70 and above', documents: ['Aadhaar'], fits: (a) => a.age !== null && a.age >= 70 },
  { name: 'PM Awas Yojana', benefit: 'Help to build or buy a pucca house', documents: ['Aadhaar', 'Income certificate', 'Bank account details'], fits: (a) => lowIncome(a, 300000) },
  { name: 'MGNREGA job card', benefit: 'Up to 100 days of paid work a year', documents: ['Aadhaar', 'Bank account', 'Passport photo'], fits: (a) => (a.occupation === 'worker' || a.occupation === 'farmer' || a.occupation === 'unemployed') && (a.age === null || a.age >= 18) },
  { name: 'PM Ujjwala Yojana', benefit: 'Free LPG gas connection', documents: ['Aadhaar', 'Ration card', 'Bank account'], fits: (a) => a.bpl === true },
  { name: 'PM Shram Yogi Maandhan', benefit: '₹3,000 monthly pension after age 60', documents: ['Aadhaar', 'Savings bank account'], fits: (a) => (a.occupation === 'worker' || a.occupation === 'homemaker') && ageBetween(a, 18, 40) && lowIncome(a, 180000) },
  { name: 'Atal Pension Yojana', benefit: 'Guaranteed pension of ₹1,000–5,000 a month after 60', documents: ['Aadhaar', 'Savings bank account'], fits: (a) => ageBetween(a, 18, 40) },
  { name: 'PM Jeevan Jyoti and Suraksha Bima', benefit: 'Life and accident insurance for a very small yearly premium', documents: ['Aadhaar', 'Savings bank account'], fits: (a) => ageBetween(a, 18, 70) },
  { name: 'PM Mudra Yojana', benefit: 'Business loans up to ₹10 lakh without collateral', documents: ['Aadhaar', 'PAN card', 'Business plan', 'Bank statements'], fits: (a) => a.occupation === 'business' },
  { name: 'PM SVANidhi', benefit: 'Working-capital loan for street vendors', documents: ['Aadhaar', 'Vending certificate or letter', 'Bank account'], fits: (a) => a.occupation === 'business' && lowIncome(a, 300000) },
  { name: 'National Scholarship Portal', benefit: 'Scholarships for school and college students', documents: ['Aadhaar', 'Previous marksheet', 'Income certificate', 'Bank account'], fits: (a) => a.occupation === 'student' },
  { name: 'Old age pension (NSAP)', benefit: 'Monthly pension for senior citizens', documents: ['Aadhaar', 'Age proof', 'Bank account', 'BPL card'], fits: (a) => a.age !== null && a.age >= 60 && lowIncome(a, 120000) },
];

export function matchSchemes(answers: EligibilityAnswers): SchemeMatch[] {
  return RULES.filter((rule) => rule.fits(answers)).map(({ name, benefit, documents }) => ({ name, benefit, documents }));
}

// ── Parsing spoken/typed answers (English, Hinglish; other languages are
//    translated to English before parsing) ─────────────────────────────────

export function parseOccupation(text: string): EligibilityAnswers['occupation'] {
  const t = text.toLowerCase();
  if (/farm|kisan|kheti|agri|cultivat|किसान|खेती/.test(t)) return 'farmer';
  if (/student|study|college|school|padh|छात्र/.test(t)) return 'student';
  if (/shop|business|vendor|dukan|thela|trader|self.?employ|व्यापार|दुकान/.test(t)) return 'business';
  if (/labou?r|worker|mazdoor|majdoor|daily wage|construction|maid|domestic|driver|मजदूर/.test(t)) return 'worker';
  if (/housewife|homemaker|home maker|ghar|गृहिणी/.test(t)) return 'homemaker';
  if (/unemploy|no job|jobless|berozgar|बेरोजगार/.test(t)) return 'unemployed';
  return 'other';
}

export function parseIncome(text: string): number | null {
  const t = text.toLowerCase().replace(/,/g, '');
  const m = t.match(/(\d+(?:\.\d+)?)\s*(lakh|lac|लाख|thousand|hazar|hajar|हज़ार|हजार|k\b)?/);
  if (!m) return /no income|nothing|zero|kuch nahi/.test(t) ? 0 : null;
  let value = Number(m[1]);
  const unit = m[2] || '';
  if (/lakh|lac|लाख/.test(unit)) value *= 100000;
  else if (/thousand|hazar|hajar|हज़ार|हजार|k/.test(unit)) value *= 1000;
  if (/month|mahina|mahine|महीन/.test(t)) value *= 12;
  return Math.round(value);
}

export function parseAge(text: string): number | null {
  const m = text.match(/(\d{1,3})/);
  if (!m) return null;
  const age = Number(m[1]);
  return age > 0 && age < 120 ? age : null;
}

export function parseBpl(text: string): boolean | null {
  const t = text.toLowerCase();
  if (/\b(no|none|nahi|nahin|not)\b|नहीं|apl/.test(t) && !/bpl|antyodaya|aay|priority/.test(t)) return false;
  if (/bpl|antyodaya|aay|priority|phh|pink|yellow|yes|haan|ha\b|हाँ|हां/.test(t)) return true;
  return null;
}

export function isEligibilityQuestion(text: string): boolean {
  return /eligib|qualify|which (government )?schemes?|schemes? (for|can) me|kaun ?si yojana|konsi yojana|yojana.*(milegi|mil sakti)|patra|पात्र|कौन सी योजना|योजना.*मिल/i.test(text);
}
