'use client';

// One voice for the whole app: welcomes, questions, confirmations, errors and
// tracking updates are spoken in the citizen's language. Uses the keyless
// /api/call/tts route, falling back to the browser's own voices.

import { toSpeechText } from '@/lib/speech-text';

let current: HTMLAudioElement | null = null;
let muted = false;

export function setVoiceMuted(value: boolean) {
  muted = value;
  if (value) stopSpeaking();
}

export function isVoiceMuted() {
  return muted;
}

export function stopSpeaking() {
  if (current) {
    current.pause();
    current = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

/** Speak text aloud. Resolves when playback ends (or fails). */
export function speak(text: string, language = 'hi'): Promise<void> {
  if (typeof window === 'undefined' || muted) return Promise.resolve();
  const lang = (language || 'hi').split(/[-_]/)[0];
  const clean = toSpeechText(text, lang);
  if (!clean) return Promise.resolve();
  stopSpeaking();

  const browserVoice = () => new Promise<void>((resolve) => {
    if (!('speechSynthesis' in window)) return resolve();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = `${lang}-IN`;
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });

  return new Promise<void>((resolve) => {
    const audio = new Audio(`/api/call/tts?lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(clean)}`);
    current = audio;
    audio.onended = () => { if (current === audio) current = null; resolve(); };
    audio.onerror = () => { if (current === audio) current = null; void browserVoice().then(resolve); };
    audio.play().catch(() => { if (current === audio) current = null; void browserVoice().then(resolve); });
  });
}
