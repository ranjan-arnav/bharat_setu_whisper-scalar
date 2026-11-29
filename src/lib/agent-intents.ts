/** Short conversational turns belong to the agent the citizen is already talking to. */
export function isConversationAboutIdentity(text: string): boolean {
  const value = text.trim().toLowerCase().replace(/[?.!,]+$/g, '').trim();
  return /^(who (are|r) (you|u)|who am i|what(?:'s| is) (your name|my name)|tell me (about yourself|who i am)|tum kaun ho|aap kaun ho|main kaun hoon|mai kaun hu|आप कौन हो|मैं कौन हूँ|मेरा नाम क्या है)$/.test(value);
}

export function isAssistantIdentityQuestion(text: string): boolean {
  const value = text.trim().toLowerCase().replace(/[?.!,]+$/g, '').trim();
  return /^(who (are|r) (you|u)|what(?:'s| is) your name|tell me about yourself|what can you do|how can you help me|tum kaun ho|aap kaun ho|आप कौन हो)$/.test(value);
}

export function isCitizenIdentityQuestion(text: string): boolean {
  const value = text.trim().toLowerCase().replace(/[?.!,]+$/g, '').trim();
  return /^(who am i|what(?:'s| is) my name|tell me who i am|main kaun hoon|mai kaun hu|मैं कौन हूँ|मेरा नाम क्या है)$/.test(value);
}

export function isConversationContinuation(text: string): boolean {
  const value = text.trim().toLowerCase().replace(/[?.!,]+$/g, '').trim();
  return /^(yes|no|okay|ok|thanks|thank you|tell me more|explain that|why|how so|continue|what can you do|how can you help me|help me|ji|haan|nahi|theek hai|aur batao|और बताओ|हाँ|नहीं|ठीक है)$/.test(value);
}

export function isCivicComplaintRequest(text: string): boolean {
  const action = /\b(file|register|submit|lodge|raise|report|complain|shikayat|शिकायत|दर्ज)\b/i.test(text);
  const civicIssue = /\b(street\s?light|light\s?pole|lamp\s?post|pothole|road|water\s?supply|sewage|drain|garbage|sanitation|electricity|power\s?outage|bijli|sadak|paani|kachra|safai)\b|सड़क|बिजली|पानी|कचरा|नाला/i.test(text);
  // Describing the problem is enough ("meri gali ki streetlight kharab hai"):
  // the form still asks the citizen to confirm before anything is filed.
  const problem = /\b(kharab|kharaab|broken|not working|doesn'?t work|nahi (?:aa|chal|jal) rah[aie]|nahin (?:aa|chal|jal) rah[aie]|band (?:hai|pad)|leak(?:ing)?|overflow(?:ing)?|blocked|jam|toot(?:a|i|e)?|bhar gaya|out for|no (?:water|power|light))\b|खराब|ख़राब|टूट|बंद है|नहीं आ रहा|नहीं आ रही|नहीं जल|लीक|भर गया|जाम/i.test(text);
  return civicIssue && (action || problem);
}

export function civicCategory(text: string): string {
  if (/street\s?light|light\s?pole|lamp\s?post/i.test(text)) return 'streetlight';
  if (/pothole|\broad\b|sadak|सड़क/i.test(text)) return 'road';
  if (/water|paani|पानी/i.test(text)) return 'water';
  if (/garbage|sanitation|kachra|safai|sewage|drain|कचरा|नाला/i.test(text)) return 'sanitation';
  if (/electricity|power|bijli|बिजली/i.test(text)) return 'electricity';
  return 'other';
}

export type ActionFormType = 'grievance' | 'scheme' | 'health' | 'finance' | 'legal';

export function actionFormType(text: string, activeAgent: string): ActionFormType {
  if (/\b(fir|police|court|legal|lawyer|rti|consumer complaint|cybercrime)\b/i.test(text)) return 'legal';
  if (/\b(doctor|hospital|clinic|appointment|vaccination|medical|health)\b/i.test(text)) return 'health';
  if (/\b(bank|loan|kcc|mudra|upi|payment|fraud|scam)\b/i.test(text)) return 'finance';
  if (/\b(scheme|yojana|pension|subsidy|pm-?kisan|mgnrega|ration|scholarship)\b/i.test(text)) return 'scheme';
  const byAgent: Record<string, ActionFormType> = {
    nagarik_mitra: 'grievance',
    swasthya_sahayak: 'health',
    yojana_saathi: 'scheme',
    arthik_salahkar: 'finance',
    vidhi_sahayak: 'legal',
  };
  return byAgent[activeAgent] || 'grievance';
}
