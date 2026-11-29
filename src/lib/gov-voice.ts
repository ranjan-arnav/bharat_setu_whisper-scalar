// Voice commands for the officer console. Officers speak in their own
// language; the words are translated to English (when needed) and matched to
// a small set of actions. Rule-based on purpose: it works with no AI key and
// never guesses an action it was not asked for.

import type { GovTab } from '@/components/GovBottomNav';

export type GovStatus = 'pending' | 'in_progress' | 'escalated' | 'resolved';
export type GovPriority = 'critical' | 'high' | 'medium' | 'low';

export type CaseFilter = { priority?: GovPriority | 'all'; status?: GovStatus | 'all'; dept?: string; ward?: string };

export type GovCommand =
  | { kind: 'navigate'; tab: GovTab }
  | { kind: 'brief' }
  | ({ kind: 'filter' } & CaseFilter)
  | ({ kind: 'count' } & CaseFilter)
  | { kind: 'top_ward' }
  | { kind: 'read_alerts' }
  | { kind: 'read_next' }
  | { kind: 'read_current' }
  | { kind: 'set_status'; status: GovStatus }
  | { kind: 'note'; text: string }
  | { kind: 'reply'; text: string }
  | { kind: 'broadcast'; text: string; category: string; ward: string }
  | { kind: 'stop' }
  | { kind: 'help' }
  | { kind: 'unknown' };

const has = (text: string, words: string[]) => words.some((w) => text.includes(w));

const DEPARTMENTS: Array<[string, string[]]> = [
  ['Jal Board', ['water', 'paani', 'pani', 'jal', 'पानी', 'जल']],
  ['PWD', ['road', 'pothole', 'sadak', 'सड़क', 'गड्ढ']],
  ['Health', ['health', 'hospital', 'swasthya', 'स्वास्थ्य', 'अस्पताल']],
  ['Supply', ['ration', 'supply', 'राशन']],
  ['Municipal', ['municipal', 'garbage', 'streetlight', 'street light', 'safai', 'kachra', 'nagar', 'नगर', 'कचरा']],
];

/** Priority / status / department / ward named in a sentence. */
function parseFilters(text: string): CaseFilter {
  const f: CaseFilter = {};
  if (has(text, ['urgent', 'critical', 'emergency', 'zaroori', 'जरूरी', 'ज़रूरी', 'गंभीर'])) f.priority = 'critical';
  else if (has(text, [' high '])) f.priority = 'high';
  if (has(text, ['pending', ' open ', ' new ', 'baaki', 'लंबित', 'बाकी'])) f.status = 'pending';
  else if (has(text, ['in progress', 'ongoing', 'working on'])) f.status = 'in_progress';
  else if (has(text, ['escalated'])) f.status = 'escalated';
  else if (has(text, ['resolved', 'closed', 'solved', ' hal ', 'हल'])) f.status = 'resolved';
  for (const [dept, words] of DEPARTMENTS) if (has(text, words)) { f.dept = dept; break; }
  const ward = text.match(/(?:ward|वार्ड)\s*(?:no\.?|number|नंबर)?\s*(\d{1,3})/);
  if (ward) f.ward = `Ward ${ward[1]}`;
  return f;
}

/** Alert category from what the alert is about. */
function alertCategory(text: string): string {
  if (/flood|fire|curfew|cyclone|storm|earthquake|emergency|evacuat|बाढ़|आग|कर्फ्यू/i.test(text)) return 'emergency';
  if (/dengue|malaria|health|hospital|vaccin|fever|heat ?wave|स्वास्थ्य|टीका/i.test(text)) return 'health';
  if (/scheme|yojana|pension|ration|subsidy|camp|योजना|राशन/i.test(text)) return 'schemes';
  return 'infra';
}

/** "Ward 12" → the alert service's ward band ("11-20"); no ward → all wards. */
export function wardBand(ward?: string): string {
  const n = Number(ward?.match(/\d+/)?.[0]);
  if (!n) return 'all';
  if (n <= 10) return '1-10';
  if (n <= 20) return '11-20';
  return '21-30';
}

/** Match an (English or Hinglish/Hindi) utterance to an officer action. */
export function parseGovCommand(raw: string): GovCommand {
  const text = ` ${raw.toLowerCase().replace(/[.,!?।]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (!text.trim()) return { kind: 'unknown' };
  const words = text.trim().split(' ').length;

  // "Stop" / "that's all" ends hands-free listening.
  if (words <= 3 && /^ ?(stop|stop listening|bas|ruko|ruk jao|that's all|thats all|thank you|thanks|band karo|रुको|बस|धन्यवाद) ?$/.test(text)) return { kind: 'stop' };

  // Message to the citizen on the current case (shown and read out in Track).
  const reply = raw.match(/^\s*(?:please\s+)?(?:tell|message|inform|update|reply to|let)\s+(?:the\s+)?(?:citizen|caller|complainant|resident|person|applicant)\s*(?:know\s*)?(?:that\s+)?[:,-]?\s*(.+)$/i)
    || raw.match(/^\s*(?:reply|message for (?:the )?citizen)\s*[:,-]\s*(.+)$/i)
    || raw.match(/^\s*(?:nagrik|nagarik|citizen)\s+ko\s+(?:batao|bata do|bolo|keh do)\s*(?:ki\s+)?[:,-]?\s*(.+)$/i)
    || raw.match(/^\s*नागरिक\s+को\s+(?:बताओ|बता दो|बोलो|कह दो|बताएं)\s*(?:कि\s+)?[:,-]?\s*(.+)$/);
  if (reply && reply[1].trim().length > 2) return { kind: 'reply', text: reply[1].trim() };

  // Dictated note: "add note ...", "note: ...", "नोट ..."
  const note = raw.match(/^\s*(?:please\s+)?(?:add\s+(?:a\s+)?note|note|नोट\s*(?:जोड़ें|लिखें)?)\s*[:,-]?\s*(.+)$/i);
  if (note && note[1].trim().length > 2) return { kind: 'note', text: note[1].trim() };

  // Public alert: "send an alert to ward 12: water supply off till 6 pm".
  if (/^\s*(send|broadcast|announce|issue|publish|post)\b/i.test(raw) && /alert|broadcast|announc|advisory|notice|warning|सूचना|चेतावनी/i.test(raw)) {
    const f = parseFilters(text);
    const afterColon = raw.includes(':') ? raw.slice(raw.indexOf(':') + 1).trim() : '';
    const body = afterColon || raw
      .replace(/^\s*(send|broadcast|announce|issue|publish|post)\s+(an?\s+|the\s+)?(public\s+)?(alert|broadcast|announcement|advisory|notice|warning)?\s*/i, '')
      .replace(/^(to|for|in)\s+(all wards|everyone|all citizens|ward\s*(no\.?|number)?\s*\d+)\s*(that\s+|saying\s+)?/i, '')
      .replace(/^(that|saying)\s+/i, '')
      .trim();
    return { kind: 'broadcast', text: body.length > 5 ? body : '', category: alertCategory(raw), ward: wardBand(f.ward) };
  }

  if (has(text, ['what can i say', ' help ', 'commands', 'madad', 'मदद', 'क्या बोल'])) return { kind: 'help' };

  // Questions: "how many urgent cases in ward 12?", "which ward has the most complaints?"
  if (has(text, ['which ward', 'kaun sa ward', 'kis ward', 'कौन सा वार्ड', 'किस वार्ड', 'most complaints', 'most cases', 'sabse zyada', 'सबसे ज़्यादा', 'सबसे ज्यादा'])) return { kind: 'top_ward' };
  if (has(text, ['how many', 'kitne', 'kitni', 'कितने', 'कितनी', 'number of', 'count of', 'total '])) return { kind: 'count', ...parseFilters(text) };

  if (has(text, ['read alert', 'latest alert', 'recent alert', 'any alert', 'any sos', 'sos alert', 'emergencies', 'alerts sunao', 'चेतावनी सुनाओ'])) return { kind: 'read_alerts' };

  if (has(text, ['brief', 'summary', 'summarise', 'summarize', 'overview', "today's", 'today ', 'saransh', 'सारांश', 'आज'])) return { kind: 'brief' };

  // Status changes on the case being worked on.
  if (has(text, ['mark', ' set ', 'change', 'move', 'karo', 'kar do', 'करो', 'कर दो', 'resolve', 'escalate', 'close'])) {
    if (has(text, ['resolv', 'close', 'done', 'complete', 'solved', ' hal ', 'हल', 'बंद'])) return { kind: 'set_status', status: 'resolved' };
    if (has(text, ['escalat', 'upar', 'ऊपर', 'district'])) return { kind: 'set_status', status: 'escalated' };
    if (has(text, ['progress', 'start', 'working', 'assign', 'chalu', 'शुरू', 'प्रगति'])) return { kind: 'set_status', status: 'in_progress' };
    if (has(text, ['pending', 'reopen', 'लंबित'])) return { kind: 'set_status', status: 'pending' };
  }

  if (has(text, ['next case', 'read next', 'read the next', 'next one', 'agla', 'अगला', ' next '])) return { kind: 'read_next' };
  if (has(text, ['read this', 'read it', 'read case', 'this case', 'read again', 'repeat', 'padho', 'पढ़'])) return { kind: 'read_current' };

  // Other screens ("open alerts", "go to analytics") unless cases are named.
  const aboutCases = has(text, ['case', 'complaint', 'grievance', 'shikayat', 'शिकायत', 'मामल']);
  if (!aboutCases) {
    if (has(text, ['alert', 'warning', 'चेतावनी'])) return { kind: 'navigate', tab: 'alerts' };
    if (has(text, ['analytic', 'chart', 'trend', 'report', 'विश्लेषण'])) return { kind: 'navigate', tab: 'analytics' };
    if (has(text, ['twin', 'map', 'नक्शा'])) return { kind: 'navigate', tab: 'twin' };
    if (has(text, ['admin', 'settings', 'staff'])) return { kind: 'navigate', tab: 'admin' };
    if (has(text, ['dashboard', 'home ', 'go back'])) return { kind: 'navigate', tab: 'home' };
  }

  // Case filters ("show urgent water cases", "pending cases", "all cases").
  if (has(text, ['all cases', 'every case', 'clear filter', 'reset', ' sab ', 'सभी', ' सब '])) {
    return { kind: 'filter', priority: 'all', status: 'all', dept: 'All' };
  }
  const f = parseFilters(text);
  if (f.priority || f.status || f.dept || f.ward) return { kind: 'filter', ...f };

  if (aboutCases) return { kind: 'filter', priority: 'all', status: 'all', dept: 'All' };
  return { kind: 'unknown' };
}

/** Is this case in the given filter? */
export function matchesFilter(c: { priority: string; status: string; dept: string; ward: string }, f: CaseFilter): boolean {
  return (!f.priority || f.priority === 'all' || c.priority === f.priority)
    && (!f.status || f.status === 'all' || c.status === f.status)
    && (!f.dept || f.dept === 'All' || c.dept === f.dept)
    && (!f.ward || c.ward.toLowerCase() === f.ward.toLowerCase());
}

/** Words for a filter, e.g. "urgent pending Jal Board cases in Ward 12". */
export function describeFilter(f: CaseFilter, n: number): string {
  const parts = [
    f.priority && f.priority !== 'all' ? (f.priority === 'critical' ? 'urgent' : f.priority) : '',
    f.status && f.status !== 'all' ? f.status.replace('_', ' ') : '',
    f.dept && f.dept !== 'All' ? f.dept : '',
  ].filter(Boolean).join(' ');
  return `${parts ? `${parts} ` : ''}${n === 1 ? 'case' : 'cases'}${f.ward ? ` in ${f.ward}` : ''}`;
}

/** Commands that change a case are confirmed (by voice or tap) before they run. */
export function needsConfirmation(cmd: GovCommand): boolean {
  return cmd.kind === 'set_status' || cmd.kind === 'note' || cmd.kind === 'reply'
    || (cmd.kind === 'broadcast' && Boolean(cmd.text));
}

// ── Hand-off to the case list ───────────────────────────────────────────────
// The voice bar lives on every tab; case commands run inside GovCaseManagement,
// which may not be mounted yet. Queue the command and announce it.

const EVENT = 'gov-voice-command';
let pending: GovCommand | null = null;

export function sendCaseCommand(cmd: GovCommand) {
  pending = cmd;
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENT));
}

export function takeCaseCommand(): GovCommand | null {
  const cmd = pending;
  pending = null;
  return cmd;
}

export function onCaseCommand(handler: () => void): () => void {
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

const REPLY_EVENT = 'gov-voice-reply';

/** The case list tells the voice panel what it just said. */
export function announceReply(text: string) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(REPLY_EVENT, { detail: text }));
}

const REPLY_DONE_EVENT = 'gov-voice-reply-done';

/** The case list finished speaking (hands-free mode listens again). */
export function announceReplyDone() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(REPLY_DONE_EVENT));
}

export function onReplyDone(handler: () => void): () => void {
  window.addEventListener(REPLY_DONE_EVENT, handler);
  return () => window.removeEventListener(REPLY_DONE_EVENT, handler);
}

export function onReply(handler: (text: string) => void): () => void {
  const listener = (e: Event) => handler(String((e as CustomEvent).detail || ''));
  window.addEventListener(REPLY_EVENT, listener);
  return () => window.removeEventListener(REPLY_EVENT, listener);
}

// ── Speaking in the officer's language ──────────────────────────────────────

/** Translate an English sentence for speaking (keyless; falls back to English). */
export async function localize(text: string, lang: string): Promise<string> {
  const base = (lang || 'en').split(/[-_]/)[0];
  if (base === 'en' || !text.trim()) return text;
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sourceLang: 'en', targetLang: base }),
    });
    const data = await res.json() as { translated?: string };
    return data.translated?.trim() || text;
  } catch {
    return text;
  }
}

/** Bring a spoken command into English before matching it. */
export async function toEnglish(text: string, lang: string): Promise<string> {
  const base = (lang || 'en').split(/[-_]/)[0];
  // Latin script (English / Hinglish) is matched as is.
  if (base === 'en' || /^[\x00-\x7F\s]*$/.test(text)) return text;
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sourceLang: base, targetLang: 'en' }),
    });
    const data = await res.json() as { translated?: string };
    return data.translated?.trim() || text;
  } catch {
    return text;
  }
}

/** Is a spoken reply a "yes"? (shared with the citizen side) */
export { isYes } from '@/lib/voice-answers';

/** "30d" / "5h" / "12m" → words that read well aloud. */
export function spokenAge(age: string): string {
  const m = age.match(/^(\d+)([mhd])$/);
  if (!m) return age === 'now' ? 'just now' : age;
  const n = Number(m[1]);
  const unit = m[2] === 'm' ? 'minute' : m[2] === 'h' ? 'hour' : 'day';
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
}
