'use client';

import { useEffect, useState } from 'react';

type NewspaperData = {
  summary: { headline: string; intro: string; bullets: string[]; labels?: Record<string, string> };
  news: Array<{ id?: string; title?: string; description?: string; tag?: string }>;
  language: string;
};

export default function NewspaperPage() {
  const [paper, setPaper] = useState<NewspaperData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id') || '';
    if (!id) { setError('Missing newspaper ID.'); return; }
    let attempts = 0;
    let timer: number | undefined;
    const poll = async () => {
      attempts += 1;
      try {
        const response = await fetch(`/api/newspaper?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
        const result = await response.json();
        if (result.ready && result.newspaper) { setPaper(result.newspaper); return; }
      } catch { /* retry */ }
      if (attempts < 120) timer = window.setTimeout(poll, 1000);
      else setError('Newspaper generation failed. Return to Bharat Setu and try again.');
    };
    poll();
    return () => { if (timer) window.clearTimeout(timer); };
  }, []);

  if (!paper) return <main className="min-h-screen bg-slate-200 p-6"><div className="mx-auto mt-24 max-w-md rounded-2xl bg-white p-8 text-center shadow-lg"><h1 className="text-2xl font-bold">Bharat Setu Daily</h1><p className="mt-3 text-slate-600">{error || 'Generating your newspaper…'}</p></div></main>;

  const { summary, news, language } = paper;
  return (
    <main className="min-h-screen bg-slate-200 p-3 sm:p-8">
      <article className="mx-auto max-w-[850px] bg-[#fdfbf7] p-6 text-slate-900 shadow-2xl sm:p-12" style={{ fontFamily: 'Georgia, serif' }}>
        <header className="border-y-4 border-slate-900 py-6 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.3em]">Bharat Setu Intelligence · {language}</p>
          <h1 className="mt-3 text-4xl font-black uppercase sm:text-6xl">{summary.labels?.theBharatSetuDaily || 'The Bharat Setu Daily'}</h1>
          <p className="mt-3 text-sm font-bold">{new Date().toLocaleDateString(language, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
        </header>
        <h2 className="mt-8 text-3xl font-black leading-tight sm:text-5xl">{summary.headline}</h2>
        <p className="mt-5 text-lg leading-8">{summary.intro}</p>
        <section className="mt-8 border-y-2 border-slate-900 py-6">
          <h3 className="text-xl font-black uppercase">{summary.labels?.todaysKeyHighlights || 'Today’s Key Highlights'}</h3>
          <ul className="mt-4 space-y-3">{summary.bullets.map((bullet, index) => <li key={index} className="flex gap-3 text-base leading-7"><strong>●</strong><span>{bullet}</span></li>)}</ul>
        </section>
        {news.length > 0 && <section className="mt-8 grid gap-6 sm:grid-cols-2">{news.slice(0, 4).map((item, index) => <div key={item.id || index} className="border-t-4 border-slate-900 pt-4"><span className="text-xs font-bold uppercase tracking-widest">{item.tag || 'Local Update'}</span><h3 className="mt-2 text-xl font-black">{item.title}</h3><p className="mt-2 leading-6 text-slate-700">{item.description}</p></div>)}</section>}
      </article>
    </main>
  );
}
