// Offline replies used when no AI key is configured.
//
// The hackathon build must start and work without secret keys. Instead of an
// error, each specialist agent answers from a small built-in playbook of
// verified steps and helplines, and says plainly that the AI key is not set.

import type { AgentKey } from '@/lib/store';

type Playbook = {
  match: RegExp;
  en: string;
  hi: string;
};

const PLAYBOOKS: Record<AgentKey, Playbook[]> = {
  nagarik_mitra: [
    {
      match: /water|paani|pani|पानी|nal|नल|pipeline|supply/i,
      en: 'Water supply problem noted.\n1. File it with your Municipal / Jal Board office; I can raise it as a grievance from here.\n2. Mention your ward, landmark and since when supply is off.\n3. Jal Board helpline: 1916.',
      hi: 'पानी की समस्या दर्ज की।\n1. यह शिकायत नगर निगम / जल बोर्ड को जाती है — मैं इसे यहीं से शिकायत के रूप में दर्ज कर सकता हूँ।\n2. अपना वार्ड, पास का निशान और कब से पानी बंद है, बताइए।\n3. जल बोर्ड हेल्पलाइन: 1916।',
    },
    {
      match: /light|bijli|बिजली|electric|power|current|transformer|street ?light/i,
      en: 'Electricity / streetlight problem noted.\n1. This goes to the electricity distribution company (DISCOM) or the municipal electrical wing for streetlights.\n2. Tell me the pole number or nearest landmark.\n3. Electricity helpline: 1912.',
      hi: 'बिजली / स्ट्रीट लाइट की समस्या दर्ज की।\n1. यह बिजली विभाग (DISCOM) या स्ट्रीट लाइट के लिए नगर निगम को जाती है।\n2. खंभे का नंबर या पास का निशान बताइए।\n3. बिजली हेल्पलाइन: 1912।',
    },
    {
      match: /road|sadak|सड़क|pothole|gaddha|गड्ढा/i,
      en: 'Road problem noted.\n1. Roads go to the Public Works Department or the municipal roads wing.\n2. A photo and landmark make the complaint faster to resolve.\n3. You can also file on the CPGRAMS portal (pgportal.gov.in).',
      hi: 'सड़क की समस्या दर्ज की।\n1. सड़क की शिकायत लोक निर्माण विभाग (PWD) या नगर निगम को जाती है।\n2. फोटो और पास का निशान देने से शिकायत जल्दी सुलझती है।\n3. CPGRAMS पोर्टल (pgportal.gov.in) पर भी शिकायत दर्ज कर सकते हैं।',
    },
    {
      match: /garbage|kachra|कचरा|safai|सफाई|drain|nali|नाली|sewer/i,
      en: 'Sanitation problem noted.\n1. This goes to the municipal sanitation wing.\n2. Share the exact spot and how long it has been there.\n3. Swachhata helpline: 1969.',
      hi: 'सफाई की समस्या दर्ज की।\n1. यह नगर निगम के सफाई विभाग को जाती है।\n2. सही जगह और कब से समस्या है, बताइए।\n3. स्वच्छता हेल्पलाइन: 1969।',
    },
    {
      match: /certificate|praman|प्रमाण|birth|death|ration|राशन|income|caste|domicile/i,
      en: 'Certificate request.\n1. Apply at your nearest Common Service Centre (CSC) or the state e-District portal.\n2. Usually needed: Aadhaar, address proof and a passport photo.\n3. Keep the application number to track status.',
      hi: 'प्रमाण पत्र के लिए।\n1. नज़दीकी जन सेवा केंद्र (CSC) या राज्य e-District पोर्टल पर आवेदन करें।\n2. आमतौर पर चाहिए: आधार, पते का प्रमाण और फोटो।\n3. स्थिति देखने के लिए आवेदन संख्या संभाल कर रखें।',
    },
  ],
  swasthya_sahayak: [
    {
      match: /ayushman|pmjay|card|hospital|aspatal|अस्पताल/i,
      en: 'Ayushman Bharat (PM-JAY) gives up to ₹5 lakh per family per year for hospital care.\n1. Check eligibility at a CSC or empanelled hospital with your Aadhaar and ration card.\n2. Helpline: 14555.',
      hi: 'आयुष्मान भारत (PM-JAY) में हर परिवार को साल में ₹5 लाख तक का अस्पताल इलाज मिलता है।\n1. आधार और राशन कार्ड के साथ CSC या सूचीबद्ध अस्पताल में पात्रता जाँचें।\n2. हेल्पलाइन: 14555।',
    },
  ],
  yojana_saathi: [
    {
      match: /kisan|किसान|farmer|pm-?kisan/i,
      en: 'PM-KISAN gives eligible farmer families ₹6,000 a year in three instalments.\n1. Register at pmkisan.gov.in or a CSC with Aadhaar, bank account and land record.\n2. Complete e-KYC to keep receiving instalments.\n3. Helpline: 155261.',
      hi: 'PM-KISAN में पात्र किसान परिवारों को साल में ₹6,000 तीन किस्तों में मिलते हैं।\n1. आधार, बैंक खाता और ज़मीन के कागज़ के साथ pmkisan.gov.in या CSC पर पंजीकरण करें।\n2. किस्त मिलती रहे, इसके लिए e-KYC पूरा करें।\n3. हेल्पलाइन: 155261।',
    },
    {
      match: /pension|पेंशन|old age|vridha|widow|vidhwa/i,
      en: 'Pension schemes (old age, widow, disability) are run under NSAP by your state.\n1. Apply through the gram panchayat, block office or CSC.\n2. Usually needed: Aadhaar, age proof, bank account, income proof.',
      hi: 'वृद्धावस्था, विधवा और विकलांग पेंशन राज्य सरकार NSAP के तहत देती है।\n1. ग्राम पंचायत, ब्लॉक कार्यालय या CSC से आवेदन करें।\n2. आमतौर पर चाहिए: आधार, उम्र का प्रमाण, बैंक खाता, आय प्रमाण।',
    },
    {
      match: /awas|आवास|house|ghar|घर/i,
      en: 'PM Awas Yojana helps eligible families build or buy a pucca house.\n1. Rural: apply through the gram panchayat. Urban: apply through the municipal body or pmaymis.gov.in.\n2. Keep Aadhaar, income proof and bank details ready.',
      hi: 'प्रधानमंत्री आवास योजना में पात्र परिवारों को पक्का घर बनाने में मदद मिलती है।\n1. गाँव में ग्राम पंचायत से, शहर में नगर निकाय या pmaymis.gov.in से आवेदन करें।\n2. आधार, आय प्रमाण और बैंक विवरण तैयार रखें।',
    },
  ],
  arthik_salahkar: [
    {
      match: /fraud|scam|ठगी|otp|dhokha|धोखा|cyber|phishing/i,
      en: 'Possible fraud — act now.\n1. Call 1930 (National Cyber Crime Helpline) immediately.\n2. Ask your bank to block the card / UPI.\n3. Report at cybercrime.gov.in. Never share OTP, PIN or CVV.',
      hi: 'धोखाधड़ी हो सकती है — तुरंत कदम उठाइए।\n1. अभी 1930 (साइबर क्राइम हेल्पलाइन) पर कॉल करें।\n2. बैंक से कार्ड / UPI ब्लॉक करवाइए।\n3. cybercrime.gov.in पर शिकायत करें। OTP, PIN या CVV कभी न बताएँ।',
    },
    {
      match: /loan|mudra|ऋण|karz|कर्ज/i,
      en: 'PM Mudra loans give up to ₹10 lakh for small businesses without collateral (Shishu, Kishor, Tarun).\n1. Apply at any bank branch or on jansamarth.in.\n2. Bring Aadhaar, PAN, business plan and bank statements.',
      hi: 'PM मुद्रा लोन में छोटे व्यापार के लिए बिना गारंटी ₹10 लाख तक मिलते हैं (शिशु, किशोर, तरुण)।\n1. किसी भी बैंक शाखा या jansamarth.in पर आवेदन करें।\n2. आधार, PAN, व्यापार योजना और बैंक स्टेटमेंट साथ रखें।',
    },
  ],
  kisan_mitra: [
    {
      match: /crop|fasal|फसल|keet|कीट|pest|disease|rog|रोग/i,
      en: 'For crop disease or pests:\n1. Open Kisan Mitra → Crop Diagnosis and upload a leaf photo.\n2. Call the Kisan Call Centre at 1800-180-1551 (free) for expert advice in your language.',
      hi: 'फसल रोग या कीट के लिए:\n1. Kisan Mitra → Crop Diagnosis में पत्ती की फोटो डालें।\n2. अपनी भाषा में सलाह के लिए किसान कॉल सेंटर 1800-180-1551 (मुफ्त) पर कॉल करें।',
    },
  ],
  vidhi_sahayak: [
    {
      match: /.*/,
      en: 'For legal help:\n1. Free legal aid is available from the District Legal Services Authority (DLSA) — call 15100.\n2. For immediate danger, call 112.\n3. Women helpline: 181.',
      hi: 'कानूनी मदद के लिए:\n1. ज़िला विधिक सेवा प्राधिकरण (DLSA) से मुफ्त कानूनी सहायता मिलती है — 15100 पर कॉल करें।\n2. तुरंत खतरा हो तो 112 पर कॉल करें।\n3. महिला हेल्पलाइन: 181।',
    },
  ],
};

const DEFAULTS: Record<AgentKey, { en: string; hi: string }> = {
  nagarik_mitra: {
    en: 'I can help with civic complaints (water, electricity, roads, sanitation) and certificates. Tell me the problem and your area, and I will help you raise it.',
    hi: 'मैं पानी, बिजली, सड़क, सफाई की शिकायत और प्रमाण पत्र में मदद करता हूँ। समस्या और अपना इलाका बताइए, मैं शिकायत दर्ज करने में मदद करूँगा।',
  },
  swasthya_sahayak: {
    en: 'For health emergencies call 108 (ambulance) or 112. For non-urgent help, visit your nearest PHC or call the health helpline 104.',
    hi: 'स्वास्थ्य आपातकाल में 108 (एम्बुलेंस) या 112 पर कॉल करें। सामान्य मदद के लिए नज़दीकी PHC जाएँ या 104 पर कॉल करें।',
  },
  yojana_saathi: {
    en: 'Tell me your occupation, state and approximate family income, and I will point you to schemes you may be eligible for. You can also use the Scheme Scanner.',
    hi: 'अपना काम, राज्य और परिवार की अनुमानित आय बताइए — मैं बताऊँगा कि आप किन योजनाओं के पात्र हो सकते हैं। आप Scheme Scanner भी इस्तेमाल कर सकते हैं।',
  },
  arthik_salahkar: {
    en: 'I can help with bank accounts, UPI problems, loans and fraud. For any fraud call 1930 right away. Never share your OTP or PIN.',
    hi: 'मैं बैंक खाता, UPI समस्या, लोन और धोखाधड़ी में मदद करता हूँ। धोखाधड़ी हो तो तुरंत 1930 पर कॉल करें। OTP या PIN कभी न बताएँ।',
  },
  kisan_mitra: {
    en: 'Kisan Mitra shows mandi prices, crop advice and nearby input shops. Kisan Call Centre: 1800-180-1551.',
    hi: 'Kisan Mitra में मंडी भाव, फसल सलाह और पास की खाद-बीज दुकानें मिलती हैं। किसान कॉल सेंटर: 1800-180-1551।',
  },
  vidhi_sahayak: {
    en: 'Free legal aid: call 15100 (DLSA). Emergency: 112.',
    hi: 'मुफ्त कानूनी सहायता: 15100 (DLSA)। आपातकाल: 112।',
  },
};

export function buildOfflineAgentReply(agentKey: AgentKey, message: string, language: string, reason: 'no-key' | 'busy' = 'no-key'): string {
  const hindi = language.startsWith('hi');
  const hit = (PLAYBOOKS[agentKey] || []).find((p) => p.match.test(message));
  const fallback = DEFAULTS[agentKey] || DEFAULTS.nagarik_mitra;
  const body = hit ? (hindi ? hit.hi : hit.en) : (hindi ? fallback.hi : fallback.en);
  const note = reason === 'busy'
    ? (hindi
      ? '\n\n(AI सहायक अभी व्यस्त है — यह त्वरित मार्गदर्शन है। थोड़ी देर में फिर पूछें।)'
      : '\n\n(The AI assistant is busy right now — this is quick guidance. Ask again in a moment for a detailed answer.)')
    : hindi
      ? '\n\n(AI key not set — यह ऑफ़लाइन मार्गदर्शन है। पूरी AI बातचीत के लिए GEMINI_API_KEY या GROQ_API_KEY (मुफ़्त) जोड़ें।)'
      : '\n\n(AI key not set — this is offline guidance. Add a free GEMINI_API_KEY or GROQ_API_KEY for full AI conversation.)';
  return body + note;
}
