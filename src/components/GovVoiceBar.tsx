'use client';

// Voice-first officer console: a mic on every government screen. Officers say
// what they need ("brief me", "show urgent water cases", "read the next case",
// "mark it in progress", "add note: team sent"), hear the answer in their own
// language, and confirm anything that changes a case before it runs.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { speak, stopSpeaking } from '@/lib/speak';
import { startAzureSttCapture, type WebSttSession } from '@/lib/web-stt';
import {
  describeFilter, isYes, localize, matchesFilter, needsConfirmation, onReply, onReplyDone, parseGovCommand,
  sendCaseCommand, spokenAge, toEnglish, type CaseFilter, type GovCommand,
} from '@/lib/gov-voice';
import { toCard, type BackendCase } from '@/components/GovCaseManagement';
import type { GovTab } from '@/components/GovBottomNav';

type Phase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'confirm';

const TAB_NAMES: Record<GovTab, string> = {
  home: 'the dashboard', cases: 'cases', analytics: 'analytics', twin: 'the ward map', alerts: 'alerts', admin: 'admin',
};

const STATUS_WORDS: Record<string, string> = {
  pending: 'pending', in_progress: 'in progress', escalated: 'escalated', resolved: 'resolved',
};

async function loadCases() {
  const res = await fetch('/api/backend/cases?scope=government&limit=200');
  const data = await res.json() as { cases?: BackendCase[] };
  return (data.cases || []).map(toCard);
}

/** "How many urgent pending water cases in ward 12?" */
async function countAnswer(f: CaseFilter): Promise<string> {
  const cases = await loadCases();
  const found = cases.filter((c) => matchesFilter(c, f));
  if (!found.length) return `There are no ${describeFilter(f, 2)} right now.`;
  return `There ${found.length === 1 ? 'is' : 'are'} ${found.length} ${describeFilter(f, found.length)}. Say "show them" to open the list.`;
}

/** "Which ward has the most complaints?" */
async function topWardAnswer(): Promise<string> {
  const open = (await loadCases()).filter((c) => c.status !== 'resolved' && !/unspecified/i.test(c.ward));
  if (!open.length) return 'None of the open cases has a ward recorded yet.';
  const byWard = new Map<string, number>();
  open.forEach((c) => byWard.set(c.ward, (byWard.get(c.ward) || 0) + 1));
  const ranked = Array.from(byWard.entries()).sort((a, b) => b[1] - a[1]);
  const [first, second] = ranked;
  const tied = ranked.filter(([, n]) => n === first[1]).map(([w]) => w);
  if (tied.length > 1) return `${tied.slice(0, -1).join(', ')} and ${tied[tied.length - 1]} each have ${first[1]} open complaints.`;
  return `${first[0]} has the most open complaints: ${first[1]}.${second ? ` Next is ${second[0]} with ${second[1]}.` : ''}`;
}

/** "Read the latest alerts" */
async function alertsAnswer(): Promise<string> {
  const res = await fetch('/api/backend/citizen-alerts?limit=3&sinceHours=72');
  const data = await res.json() as { alerts?: Array<{ title?: string; message?: string; targetWard?: string }> };
  const alerts = data.alerts || [];
  if (!alerts.length) return 'No alerts were sent in the last three days. Say "send an alert" to send one.';
  const lines = alerts.map((a, i) => `${i + 1}: ${a.message || a.title}${a.targetWard && a.targetWard !== 'all' ? `, for wards ${a.targetWard}` : ''}.`);
  return `${alerts.length} recent ${alerts.length === 1 ? 'alert' : 'alerts'}. ${lines.join(' ')}`;
}

/** Publish a public alert to citizens; returns the estimated reach. */
async function sendAlert(text: string, category: string, ward: string): Promise<number | null> {
  const res = await fetch('/api/backend/citizen-alerts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Public Announcement', message: text, category, targetWard: ward, channel: 'broadcast',
      priority: category === 'emergency' ? 'high' : 'medium', source: 'District Administration (voice)', userId: 'gov-admin',
    }),
  });
  if (!res.ok) throw new Error('Alert failed');
  const data = await res.json() as { estimatedReach?: number };
  return typeof data.estimatedReach === 'number' ? data.estimatedReach : null;
}

/** Spoken morning brief from the live case list. */
async function buildBrief(): Promise<string> {
  const cases = await loadCases();
  if (!cases.length) return 'There are no cases right now.';
  const count = (s: string) => cases.filter((c) => c.status === s).length;
  const open = cases.filter((c) => c.status !== 'resolved');
  const critical = open.filter((c) => c.priority === 'critical').length;
  const byDept = new Map<string, number>();
  open.forEach((c) => byDept.set(c.dept, (byDept.get(c.dept) || 0) + 1));
  const topDept = Array.from(byDept.entries()).sort((a, b) => b[1] - a[1])[0];
  const oldest = open.slice().sort((a, b) => (a.source.createdAt || 0) - (b.source.createdAt || 0))[0];
  const parts = [
    `You have ${cases.length} cases: ${count('pending')} pending, ${count('in_progress')} in progress, ${count('escalated')} escalated and ${count('resolved')} resolved.`,
    critical ? `${critical} open ${critical === 1 ? 'case is' : 'cases are'} critical.` : 'No open case is critical.',
    topDept ? `Most open cases are for ${topDept[0]}.` : '',
    oldest ? `The oldest open case is "${oldest.title.replace('[AI Tuned] ', '')}" in ${oldest.ward}, filed ${spokenAge(oldest.age)}.` : '',
    'Say "show urgent cases" or "read the next case" to start.',
  ];
  return parts.filter(Boolean).join(' ');
}

export default function GovVoiceBar({ onNavigate }: { onNavigate: (tab: GovTab) => void }) {
  const { t, lang } = useTranslation();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  const [pendingCmd, setPendingCmd] = useState<GovCommand | null>(null);
  const [typed, setTyped] = useState('');
  const sessionRef = useRef<WebSttSession | null>(null);
  const greeted = useRef(false);
  // Refs so a voice answer always sees the latest pending command / listener.
  const pendingRef = useRef<GovCommand | null>(null);
  const listenRef = useRef<(answeringConfirm?: boolean, auto?: boolean) => void>(() => {});
  const setPending = (cmd: GovCommand | null) => { pendingRef.current = cmd; setPendingCmd(cmd); };
  // Hands-free: after the officer has spoken once, listen again after each
  // answer until they go quiet or say "stop".
  const [handsFree, setHandsFreeState] = useState(false);
  const handsFreeRef = useRef(false);
  const setHandsFree = (on: boolean) => { handsFreeRef.current = on; setHandsFreeState(on); };
  const openRef = useRef(false);
  useEffect(() => { openRef.current = open; }, [open]);
  // A question the assistant asked ("What should the alert say?").
  const awaitingRef = useRef<{ category: string; ward: string } | null>(null);
  // Last counted filter, so "show them" opens exactly those cases.
  const lastFilterRef = useRef<CaseFilter | null>(null);

  /** Keep the conversation going in hands-free mode. */
  const followUp = () => {
    if ((handsFreeRef.current || awaitingRef.current) && openRef.current && !sessionRef.current && !pendingRef.current) {
      setTimeout(() => { if (!sessionRef.current) listenRef.current(false, true); }, 300);
    }
  };

  /** Say a (English) sentence in the officer's language and show it. */
  const say = useCallback(async (english: string) => {
    const text = await localize(english, lang);
    setReply(text);
    setPhase((p) => (p === 'confirm' ? p : 'speaking'));
    await speak(text, lang);
    setPhase((p) => (p === 'speaking' ? 'idle' : p));
  }, [lang]);

  const answer = async (work: () => Promise<string>) => {
    setPhase('thinking');
    let text: string;
    try { text = await work(); } catch { text = 'I could not load that right now. Please try again.'; }
    await say(text);
    followUp();
  };

  const run = useCallback(async (cmd: GovCommand) => {
    switch (cmd.kind) {
      case 'navigate':
        onNavigate(cmd.tab);
        return answer(async () => `Opening ${TAB_NAMES[cmd.tab]}.`);
      case 'brief':
        return answer(buildBrief);
      case 'count':
        lastFilterRef.current = { priority: cmd.priority, status: cmd.status, dept: cmd.dept, ward: cmd.ward };
        return answer(() => countAnswer(cmd));
      case 'top_ward':
        return answer(topWardAnswer);
      case 'read_alerts':
        return answer(alertsAnswer);
      case 'broadcast':
        if (!cmd.text) {
          awaitingRef.current = { category: cmd.category, ward: cmd.ward };
          return answer(async () => 'What should the alert say? You can also name a ward, for example: ward 12, water supply off till 6 pm.');
        }
        return answer(async () => {
          const reach = await sendAlert(cmd.text, cmd.category, cmd.ward);
          const where = cmd.ward === 'all' ? 'all wards' : `wards ${cmd.ward}`;
          return `Alert sent to ${where}.${reach ? ` About ${reach} citizens will see it on their phones.` : ''}`;
        });
      case 'stop':
        setHandsFree(false);
        return say('Okay. Tap the mic whenever you need me.');
      case 'filter':
      case 'read_next':
      case 'read_current':
      case 'set_status':
      case 'note':
      case 'reply':
        // The case list answers these itself, in its own voice line.
        onNavigate('cases');
        sendCaseCommand(cmd);
        setReply('');
        setPhase('thinking');
        return;
      case 'help':
        return answer(async () => 'You can say: brief me. How many urgent cases? Which ward has the most complaints? Show pending water cases. Read the next case. Mark it in progress. Tell the citizen, followed by your message. Send an alert to ward 12, followed by the alert. Or say stop.');
      default:
        return answer(async () => "I'm not sure I heard that correctly. Please say it again, or tap one of the examples below.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onNavigate, say]);

  /** Ask before changing a case; the officer answers by voice or with a tap. */
  const confirmThenRun = useCallback(async (cmd: GovCommand) => {
    setPending(cmd);
    setPhase('confirm');
    const question = cmd.kind === 'set_status'
      ? `Mark the current case as ${STATUS_WORDS[cmd.status]}? Say yes, or tap Confirm.`
      : cmd.kind === 'note' ? `Add this note to the current case: "${cmd.text}"? Say yes, or tap Confirm.`
      : cmd.kind === 'reply' ? `Send this message to the citizen: "${cmd.text}"? They will hear it in Track. Say yes, or tap Confirm.`
      : cmd.kind === 'broadcast' ? `Send this alert to ${cmd.ward === 'all' ? 'all wards' : `wards ${cmd.ward}`}: "${cmd.text}"? Say yes, or tap Confirm.` : '';
    await say(question);
    if (pendingRef.current === cmd) listenRef.current(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say]);

  const handleText = useCallback(async (spoken: string, answeringConfirm: boolean) => {
    setHeard(spoken);
    if (answeringConfirm && pendingRef.current) {
      const cmd = pendingRef.current;
      setPending(null);
      if (isYes(spoken)) { setPhase('idle'); return run(cmd); }
      setPhase('idle');
      await say('Okay, nothing was changed.');
      followUp();
      return;
    }
    setPhase('thinking');
    const english = await toEnglish(spoken, lang);
    // Answer to "What should the alert say?"
    if (awaitingRef.current) {
      const asked = awaitingRef.current;
      awaitingRef.current = null;
      const parsed = parseGovCommand(`send an alert: ${english}`);
      const ward = /ward\s*\d+/i.test(english) && parsed.kind === 'broadcast' ? parsed.ward : asked.ward;
      const text = english.replace(/^\s*(?:to\s+|for\s+)?ward\s*(?:no\.?|number)?\s*\d+\s*[:,-]?\s*/i, '').trim();
      return confirmThenRun({ kind: 'broadcast', text: text || english, category: parsed.kind === 'broadcast' ? parsed.category : asked.category, ward });
    }
    // "Show them" after a count opens exactly those cases.
    if (lastFilterRef.current && /^\s*(show|list|open)\s+(them|those|these|me)\b|^\s*(dikhao|dikha do|दिखाओ)\s*$/i.test(english)) {
      const f = lastFilterRef.current;
      return run({ kind: 'filter', priority: f.priority ?? 'all', status: f.status ?? 'all', dept: f.dept ?? 'All', ward: f.ward });
    }
    const cmd = parseGovCommand(english);
    if (cmd.kind === 'unknown' && english !== spoken) {
      // Translation may have lost a keyword; try the original words too.
      const direct = parseGovCommand(spoken);
      if (direct.kind !== 'unknown') return needsConfirmation(direct) ? confirmThenRun(direct) : run(direct);
    }
    return needsConfirmation(cmd) ? confirmThenRun(cmd) : run(cmd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmThenRun, lang, run, say]);

  const listen = useCallback((answeringConfirm = false, auto = false) => {
    stopSpeaking();
    sessionRef.current?.cancel();
    setPhase(answeringConfirm ? 'confirm' : 'listening');
    if (!answeringConfirm && !auto) { setHeard(''); setReply(''); }
    startAzureSttCapture(lang, auto ? 6000 : 7000)
      .then((session) => { sessionRef.current = session; return session.done; })
      .then((text) => {
        const spoken = text.trim();
        if (!spoken) {
          if (auto) { setHandsFree(false); setPhase('idle'); return; }
          if (!answeringConfirm) void say('I did not hear anything. Tap the mic and try again.');
          return;
        }
        if (!answeringConfirm) setHandsFree(true);
        void handleText(spoken, answeringConfirm);
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : '';
        if (message === 'cancelled') return;
        // Silence in a hands-free turn just ends hands-free mode.
        if (auto && /no speech/i.test(message)) { setHandsFree(false); awaitingRef.current = null; setPhase('idle'); return; }
        if (!answeringConfirm) setPhase('idle');
        void say(message.toLowerCase().includes('denied') || message.toLowerCase().includes('permission')
          ? 'Microphone access is blocked. Allow it in the browser settings, or tap an example below.'
          : "I'm not sure I heard that correctly. Please say it again, or tap one of the examples below.");
      })
      .finally(() => { sessionRef.current = null; });
  }, [handleText, lang, say]);
  listenRef.current = listen;

  // Spoken greeting the first time the officer opens the voice panel.
  useEffect(() => {
    if (!open || greeted.current) return;
    greeted.current = true;
    void say('Officer voice assistant. Tap the mic and say what you need, for example: brief me, or show urgent cases.');
  }, [open, say]);

  useEffect(() => () => { sessionRef.current?.cancel(); stopSpeaking(); }, []);

  // Show what the case list says aloud (filters, case read-outs, updates).
  useEffect(() => onReply((text) => { setReply(text); setPhase('idle'); }), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onReplyDone(() => followUp()), []);

  const examples: Array<[string, GovCommand]> = [
    [t('Brief me', 'Brief me'), { kind: 'brief' }],
    [t('How many urgent cases?', 'How many urgent cases?'), { kind: 'count', priority: 'critical' }],
    [t('Which ward has the most complaints?', 'Which ward has the most complaints?'), { kind: 'top_ward' }],
    [t('Read the next case', 'Read the next case'), { kind: 'read_next' }],
    [t('Mark it in progress', 'Mark it in progress'), { kind: 'set_status', status: 'in_progress' }],
    [t('Send an alert', 'Send an alert'), { kind: 'broadcast', text: '', category: 'infra', ward: 'all' }],
  ];

  const busy = phase === 'listening' || phase === 'thinking';
  const statusLine = phase === 'listening' ? t('Listening…', 'Listening…')
    : phase === 'thinking' ? t('Working on it…', 'Working on it…')
    : phase === 'speaking' ? t('Speaking…', 'Speaking…')
    : phase === 'confirm' ? t('Waiting for your yes…', 'Waiting for your yes…')
    : t('Tap the mic and speak', 'Tap the mic and speak');

  return (
    <>
      {open && (
        <div className="fixed bottom-[148px] left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[406px] z-[55] rounded-2xl bg-white dark:bg-[#0a1628] border border-[#138808]/25 shadow-2xl p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#138808] text-[18px]">record_voice_over</span>
              <span className="text-[12px] font-bold text-slate-800 dark:text-white">{t('Officer voice assistant', 'Officer voice assistant')}</span>
            </div>
            <button onClick={() => { setOpen(false); stopSpeaking(); sessionRef.current?.cancel(); setPhase('idle'); }} aria-label={t('close', 'Close')} className="text-slate-400 hover:text-slate-600">
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 mb-1">
            <p className={`text-[11px] font-bold ${phase === 'listening' ? 'text-red-500' : 'text-[#138808]'}`}>{statusLine}</p>
            {handsFree && (
              <button
                onClick={() => { setHandsFree(false); awaitingRef.current = null; sessionRef.current?.cancel(); setPhase('idle'); }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#138808]/10 text-[10px] font-bold text-[#0d5c06] dark:text-green-300"
              >
                <span className="material-symbols-outlined text-[12px]">record_voice_over</span>
                {t('Hands-free on · Stop', 'Hands-free on · Stop')}
              </button>
            )}
          </div>
          {heard && (
            <p className="text-[12px] text-slate-700 dark:text-gray-200 mb-1" translate="no">
              <span className="text-slate-400">{t('You said', 'You said')}: </span>“{heard}”
            </p>
          )}
          {reply && <p className="text-[12px] text-slate-800 dark:text-gray-100 bg-[#138808]/5 rounded-lg px-2 py-1.5 mb-2">{reply}</p>}

          {phase === 'confirm' && pendingCmd && (
            <div className="flex gap-2 mb-2">
              <button
                onClick={() => { sessionRef.current?.cancel(); const cmd = pendingCmd; setPending(null); setPhase('idle'); void run(cmd); }}
                className="flex-1 py-2 rounded-xl bg-[#138808] text-white text-[12px] font-bold"
              >{t('Confirm', 'Confirm')}</button>
              <button
                onClick={() => { sessionRef.current?.cancel(); setPending(null); setPhase('idle'); void say('Okay, nothing was changed.'); }}
                className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-gray-200 text-[12px] font-bold"
              >{t('cancel', 'Cancel')}</button>
            </div>
          )}

          {/* Typing works too (noisy office, mic blocked) */}
          <form
            className="flex gap-1.5 mb-2"
            onSubmit={(e) => {
              e.preventDefault();
              const text = typed.trim();
              if (!text || busy) return;
              setTyped('');
              stopSpeaking();
              sessionRef.current?.cancel();
              void handleText(text, phase === 'confirm');
            }}
          >
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={t('Or type a command', 'Or type a command')}
              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[12px] text-slate-800 dark:text-white focus:outline-none focus:border-[#138808]/50"
            />
            <button type="submit" disabled={!typed.trim() || busy} aria-label={t('Send', 'Send')} className="px-3 rounded-xl bg-[#138808] text-white disabled:opacity-40">
              <span className="material-symbols-outlined text-[16px]">send</span>
            </button>
          </form>

          <p className="text-[10px] text-slate-400 dark:text-gray-500 mb-1">{t('Try saying', 'Try saying')}:</p>
          <div className="flex flex-wrap gap-1.5">
            {examples.map(([label, cmd]) => (
              <button
                key={label}
                disabled={busy}
                onClick={() => { stopSpeaking(); setHeard(label); void (needsConfirmation(cmd) ? confirmThenRun(cmd) : run(cmd)); }}
                className="px-2.5 py-1 rounded-full bg-[#138808]/10 text-[#0d5c06] dark:text-green-300 text-[11px] font-bold disabled:opacity-50"
              >“{label}”</button>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={() => {
          if (!open) { setOpen(true); return; }
          if (phase === 'listening') { sessionRef.current?.stop(); return; }
          listen(phase === 'confirm');
        }}
        className={`fixed z-[56] bottom-[84px] right-[max(16px,calc(50%-199px))] w-14 h-14 rounded-full shadow-2xl flex items-center justify-center transition-all
          ${phase === 'listening' ? 'bg-red-500 scale-110' : 'bg-gradient-to-br from-[#138808] to-[#0d5c06] hover:scale-105'}`}
        aria-label={open ? t('Speak a command', 'Speak a command') : t('Open officer voice assistant', 'Open officer voice assistant')}
      >
        {phase === 'listening' && <span className="absolute inset-0 rounded-full border-2 border-red-300/60 animate-ping" />}
        <span className="material-symbols-outlined text-white text-2xl relative z-10">{phase === 'listening' ? 'stop' : 'mic'}</span>
      </button>
    </>
  );
}
