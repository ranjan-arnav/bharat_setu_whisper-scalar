// Calls every API route with a realistic payload and reports anything that
// fails. Run against a server started WITHOUT AI keys to prove the app works
// keyless:   node scripts/smoke-test.mjs http://localhost:3000
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const delayMs = Number(process.argv[3] || 0); // pause between calls (free-tier AI rate limits)
const img = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const news = [{ id: 1, title: 'Water supply cut in Ward 12', description: 'Pipeline repair on Tuesday 10am-4pm.', tag: 'Utility' }];
const summary = { headline: 'Ward news', intro: 'Updates for your area.', bullets: ['Water cut Tuesday', 'New clinic open'] };

const json = (path, body, method = 'POST') => ({ path, method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
const form = (path, fields) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return { path, method: 'POST', body: fd };
};
const get = (path) => ({ path, method: 'GET' });

const cases = [
  get('/api/health'),
  json('/api/agent', { message: 'mere gaon mein paani nahi aa raha', agentKey: 'nagarik_mitra', language: 'hi' }),
  json('/api/agent', { message: 'How do I apply for PM Kisan?', agentKey: 'yojana_saathi', language: 'ta' }),
  json('/api/agent', { message: 'bukhar aur sar dard hai', agentKey: 'swasthya_sahayak', language: 'hi' }),
  json('/api/agent', { message: 'someone stole money via UPI', agentKey: 'arthik_salahkar', language: 'en' }),
  json('/api/agent', { message: 'police is not filing my FIR', agentKey: 'vidhi_sahayak', language: 'en' }),
  json('/api/agent', { message: 'which crop for black soil', agentKey: 'yojana_saathi', language: 'mr' }),
  get('/api/backend/analytics'),
  get('/api/backend/cases'),
  json('/api/backend/cases', { userId: 'smoke', category: 'grievance', status: 'Submitted', title: 'Smoke test', description: 'test' }),
  get('/api/backend/citizen-alerts?limit=4'),
  json('/api/backend/citizen-alerts', { message: 'Test alert', category: 'civic', priority: 'low' }),
  get('/api/backend/civic-twin-graph?topK=1'),
  get('/api/backend/messages?conversationId=smoke:nagarik_mitra'),
  json('/api/backend/messages', { conversationId: 'smoke:nagarik_mitra', userId: 'smoke', role: 'user', content: 'hi', agentKey: 'nagarik_mitra' }),
  get('/api/backend/profiles?userId=smoke'),
  json('/api/backend/profiles', { userId: 'smoke', profile: { name: 'Smoke' } }),
  get('/api/backend/scheme-applications?userId=smoke'),
  json('/api/backend/scheme-applications', { userId: 'smoke', schemeId: 'pm_kisan', schemeName: 'PM-KISAN', workflowStage: 'saved-in-app' }),
  get('/api/backend/sos-events?sessionId=smoke'),
  get('/api/backend/sos-sessions'),
  json('/api/call/ring/trigger', { emergencyType: 'medical', emergencyLabel: 'Medical' }),
  get('/api/call/ring/poll?channel=default'),
  get('/api/call/tts?lang=ta&text=hello'),
  json('/api/content-safety', { text: 'my street light is broken' }),
  json('/api/explain-news', { title: news[0].title, description: news[0].description, targetLang: 'hi-IN' }),
  json('/api/explain-newspaper', { summary, lang: 'te' }),
  json('/api/explain-scheme', { schemeName: 'PM-KISAN', description: 'Income support for farmers.', benefits: '₹6000 per year', docsNeeded: ['Aadhaar'], lang: 'bn' }),
  json('/api/generate-form', { prompt: 'I want to apply for a Mudra loan', agentKey: 'arthik_salahkar', userProfile: { language: 'hi' } }),
  form('/api/grievance', { description: 'Garbage not collected for a week', category: 'sanitation', digipin: '88-H2K-99L1', language: 'en', userId: 'smoke' }),
  json('/api/intelligence/multi-agent', { text: 'I lost my job and need health insurance', currentAgent: 'nagarik_mitra' }),
  get('/api/interop/adapters'),
  get('/api/interop/consent'),
  get('/api/interop/data-quality'),
  get('/api/interop/events'),
  get('/api/interop/mdm'),
  json('/api/interop/sso', { provider: 'meripehchan', authCode: 'demo' }),
  get('/api/interop/track'),
  json('/api/interop/track', { citizenName: 'Smoke', applicationType: 'income-certificate' }),
  get('/api/interop/workflow'),
  json('/api/kisan/diagnosis', { imageBase64: img, prompt: 'leaf spots', lang: 'hi', location: 'Lucknow' }),
  json('/api/kisan/distance', { originCity: 'Lucknow', destinationCities: ['Kanpur', 'Agra'] }),
  json('/api/kisan/input-shops', { prompt: 'Generate 6 realistic agricultural input shops/fertilizer dealers for Lucknow, Uttar Pradesh. Return JSON.' }),
  json('/api/kisan/mandi', { commodity: 'Wheat', state: 'Uttar Pradesh' }),
  get('/api/kisan/market?commodity=Wheat'),
  json('/api/kisan/recommend', { soil: 'black', location: 'Nagpur', season: 'kharif', lang: 'mr' }),
  json('/api/kisan/tts', { text: 'namaste', language: 'hi' }),
  get('/api/ml/anomaly-detector'),
  json('/api/ml/auth-anomaly', { username: 'dm', department: 'Revenue', securityPhrase: 'abc', timingMs: [120, 140] }),
  json('/api/ml/auto-resolve', { caseId: 'CASE-2026-001', title: 'Streetlight', description: 'broken', category: 'electricity' }),
  json('/api/ml/broadcast-ai', { message: 'Water cut tomorrow', category: 'utility', wards: ['Ward 12'] }),
  get('/api/ml/causal-engine'),
  json('/api/ml/duplicate-detector', {}),
  get('/api/ml/intelligence-engine'),
  get('/api/ml/knowledge-graph'),
  json('/api/ml/knowledge-graph', { query: 'main water issues' }),
  get('/api/ml/marl-optimizer'),
  json('/api/ml/performance-analyze', { target: 'PWD', type: 'dept', stats: { resolved: 10, pending: 5, avgDays: 4 } }),
  get('/api/ml/scheme-leakage'),
  get('/api/ml/sentiment-radar'),
  get('/api/ml/spatiotemporal'),
  json('/api/ml/triage', { cases: [{ id: 'c1', title: 'Pipe burst', description: 'Major leak flooding road', category: 'water' }] }),
  json('/api/schemes', { query: 'farmer income support', language: 'hi' }),
  json('/api/sos', { userId: 'smoke', emergencyType: 'medical', lat: 26.85, lng: 80.95, digipin: '88-H2K-99L1', userName: 'Smoke', userMobile: '9999999999' }),
  get('/api/sos'),
  json('/api/summarize-news', { newsArray: news, targetLang: 'ml-IN', localized: true }),
  json('/api/translate', { text: 'Your complaint has been registered.', sourceLang: 'en', targetLang: 'kn' }),
  json('/api/voice', { action: 'tts', text: 'hello', language: 'en-IN' }),
  form('/api/document-assistant', { file: new File(['Ration card NFSA. Name: Ramesh Kumar. Application No: RC-2026-55123 Date 12/03/2026'], 'ration.pdf', { type: 'text/plain' }), lang: 'hi' }),
  json('/api/vision-chat', { image: `data:image/png;base64,${img}` }),
];

let failures = 0;
for (const c of cases) {
  if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
  const started = Date.now();
  let status = 0;
  let snippet = '';
  try {
    const res = await fetch(base + c.path, { method: c.method, body: c.body, headers: c.headers, signal: AbortSignal.timeout(45000) });
    status = res.status;
    const type = res.headers.get('content-type') || '';
    snippet = type.includes('json') ? JSON.stringify(await res.json()).slice(0, 160) : `<${type || 'no content-type'}>`;
  } catch (e) {
    snippet = String(e);
  }
  const bad = status === 0 || status >= 500 || /unavailable|not configured|failed|error/i.test(snippet) && status !== 200;
  const softBad = status === 200 && /"error"|unavailable|not configured/i.test(snippet);
  if (bad || softBad) failures++;
  console.log(`${bad ? 'FAIL' : softBad ? 'WARN' : ' ok '} ${String(status).padStart(3)} ${c.method.padEnd(4)} ${c.path.padEnd(42)} ${Date.now() - started}ms  ${bad || softBad ? snippet : ''}`);
}
console.log(`\n${cases.length} checks, ${failures} problems`);
process.exitCode = failures ? 1 : 0;
