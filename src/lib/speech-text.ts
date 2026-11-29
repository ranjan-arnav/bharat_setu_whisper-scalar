// Turns chat/markdown text into plain sentences for text-to-speech, so voices
// never read out "dot", "star", "slash", bullet markers or links.
// Shared by the browser (AgentChat) and the server TTS route.

// Languages whose sentences end with a danda (।).
const DANDA_LANGS = new Set(['hi', 'mr', 'ne', 'mai', 'doi', 'brx', 'kok', 'sat', 'bn', 'as']);

export function toSpeechText(input: string, language = 'hi', maxLength = 600): string {
  const lang = (language || 'hi').split(/[-_]/)[0].toLowerCase();
  const isEnglish = lang === 'en';
  // English keeps full stops; danda languages use "।"; other scripts pause on commas.
  const stop = isEnglish ? '.' : DANDA_LANGS.has(lang) ? '।' : ',';

  const lines = String(input || '')
    // App notes in brackets, e.g. "(AI key not set — …)"
    .replace(/\((?:AI|The AI)[^)]*\)/g, ' ')
    // Links and URLs
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+|www\.\S+/g, ' ')
    // Markdown emphasis / code
    .replace(/\*\*|__|`+/g, '')
    // "नागरिक मित्र (नागरिक मित्र)" → say the name once
    .replace(/([^\s()][^()\n]{0,40}?)\s*\(\s*\1\s*\)/g, '$1')
    .replace(/(^|\s)[*_](\S[^*_]*\S|\S)[*_](?=\s|$)/g, '$1$2')
    // Emoji and pictographs
    .replace(/[\uD800-\uDFFF☀-➿️‍]/g, ' ')
    .split(/\n+/);

  const sentences: string[] = [];
  for (const raw of lines) {
    let line = raw
      // headings, quotes, bullets, numbered list markers at line start
      .replace(/^\s*(#{1,6}|>|[-*•·▪◦●]|\d{1,2}[.)]|[a-z][.)])\s+/i, '')
      .replace(/^\s*\d{1,2}\s*$/, '') // stray list numbers on their own line
      .trim();
    if (!line) continue;
    line = line
      .replace(/\s*\/\s*/g, ', ') // "जन्म/मृत्यु" → "जन्म, मृत्यु" (not "slash")
      .replace(/\s+[-–—]\s+/g, ', ') // spaced dashes are pauses
      .replace(/[()[\]{}<>"“”‘’|~^=+#*_\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!line) continue;
    if (!isEnglish) {
      // A full stop after non-Latin text is read aloud as "dot" by some voices.
      line = line.replace(/(?<!\d)\.(?!\d)/g, stop);
    }
    if (!/[.!?।॥,:]$/.test(line)) line += stop;
    sentences.push(line.replace(/:$/, stop));
  }

  return sentences
    .join(' ')
    .replace(/\s*([।.,!?])(\s*[।.,])+/g, '$1') // "। ." → "।"
    .replace(/\s+([।.,!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}
