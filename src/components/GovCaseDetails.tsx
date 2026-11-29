'use client';

// Officer view of one citizen request: what the citizen said (transcript), in
// which language, where, any photo, the routing agent, the status history and
// officer notes. Officers can add a note; status changes reach the citizen's
// Track screen.

import { useState } from 'react';
import { useTranslation } from '@/lib/i18n/useTranslation';

type CaseLike = {
  id: string;
  status: string;
  source: {
    status?: string;
    createdAt?: number;
    metadata?: Record<string, unknown>;
  };
};

const LANGUAGE_NAMES: Record<string, string> = {
  hi: 'Hindi', en: 'English', bn: 'Bengali', te: 'Telugu', mr: 'Marathi', ta: 'Tamil', gu: 'Gujarati',
  kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi', or: 'Odia', as: 'Assamese', ur: 'Urdu', ne: 'Nepali',
  mai: 'Maithili', kok: 'Konkani', mni: 'Manipuri', doi: 'Dogri', sat: 'Santali', brx: 'Bodo', ks: 'Kashmiri', sd: 'Sindhi',
};

export default function CaseDetails({ caseItem, onAddNote }: { caseItem: CaseLike; onAddNote: (note: string) => void }) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');
  const meta = caseItem.source.metadata || {};
  const transcript = typeof meta.transcript === 'string' ? meta.transcript : '';
  const language = typeof meta.language === 'string' ? meta.language.split(/[-_]/)[0] : '';
  const location = typeof meta.location === 'string' ? meta.location : '';
  const digipin = typeof meta.digipin === 'string' ? meta.digipin : '';
  const agent = typeof meta.agentKey === 'string' ? meta.agentKey : (meta.source === 'grievance' ? 'nagarik_mitra' : '');
  const attachments = Array.isArray(meta.attachments) ? meta.attachments as Array<{ id?: string; name?: string }> : [];
  const history = Array.isArray(meta.statusHistory) ? meta.statusHistory as Array<{ status?: string; at?: string; by?: string }> : [];
  const notes = Array.isArray(meta.officerNotes) ? meta.officerNotes as Array<{ text?: string; at?: string }> : [];
  const isDemo = meta.demo === true || meta.demoStatusUpdate === true;

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex gap-2 text-[11px]">
      <span className="w-24 shrink-0 font-bold text-slate-500 dark:text-gray-400">{label}</span>
      <span className="min-w-0 flex-1 text-slate-800 dark:text-gray-200 break-words">{value}</span>
    </div>
  );

  return (
    <div className="rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-white/[0.03] p-3 space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-gray-400">{t('caseDetails', 'Case details')}</span>
        {isDemo && (
          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            {t('demoCase', 'Demo')}
          </span>
        )}
      </div>
      {transcript && row(t('citizenSaid', 'Citizen said'), <span translate="no" className="italic">❝ {transcript} ❞</span>)}
      {language && row(t('language', 'Language'), t(LANGUAGE_NAMES[language] || language, LANGUAGE_NAMES[language] || language))}
      {(location || digipin) && row(t('location', 'Location'), <span translate="no">{[location, digipin && `DIGIPIN ${digipin}`].filter(Boolean).join(' · ')}</span>)}
      {agent && row(t('handledBy', 'Handled by'), agent.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()))}
      {attachments.length > 0 && row(t('photos', 'Photos'), (
        <span className="flex flex-wrap gap-1">
          {attachments.map((a, i) => (
            a.id
              ? <a key={i} href={`/api/backend/attachments?id=${encodeURIComponent(a.id)}`} target="_blank" rel="noreferrer" className="text-[#FF9933] underline" translate="no">{a.name || `photo ${i + 1}`}</a>
              : <span key={i} translate="no">{a.name || `photo ${i + 1}`}</span>
          ))}
        </span>
      ))}
      {history.length > 0 && (
        <div className="pt-1">
          <span className="text-[10px] font-bold text-slate-500 dark:text-gray-400">{t('statusHistory', 'Status history')}</span>
          <ol className="mt-1 space-y-0.5 border-l-2 border-[#138808]/30 pl-2">
            {history.map((h, i) => (
              <li key={i} className="text-[11px] text-slate-700 dark:text-gray-300">
                <b>{t(String(h.status || ''), String(h.status || ''))}</b>
                {h.at ? ` · ${new Date(h.at).toLocaleString()}` : ''}{h.by ? ` · ${t(h.by, h.by)}` : ''}
              </li>
            ))}
          </ol>
        </div>
      )}
      {notes.length > 0 && (
        <div className="pt-1">
          <span className="text-[10px] font-bold text-slate-500 dark:text-gray-400">{t('officerNotes', 'Officer notes')}</span>
          {notes.map((n, i) => (
            <p key={i} className="text-[11px] text-slate-700 dark:text-gray-300" translate="no">
              📝 {n.text}{n.at ? <span className="text-slate-400"> · {new Date(n.at).toLocaleString()}</span> : null}
            </p>
          ))}
        </div>
      )}
      <form
        className="flex gap-1.5 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          const value = note.trim();
          if (!value) return;
          onAddNote(value);
          setNote('');
        }}
      >
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('addNotePlaceholder', 'Add a note or follow-up for this case…')}
          className="flex-1 rounded-lg border border-black/10 dark:border-white/10 bg-slate-50 dark:bg-black/20 px-2.5 py-1.5 text-[11px] text-slate-900 dark:text-white outline-none focus:border-[#138808]"
        />
        <button type="submit" disabled={!note.trim()} className="px-3 rounded-lg bg-[#138808] text-white text-[11px] font-bold disabled:opacity-40">
          {t('addNote', 'Add note')}
        </button>
      </form>
    </div>
  );
}
