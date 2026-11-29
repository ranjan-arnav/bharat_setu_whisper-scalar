import { useState, useCallback, useRef } from 'react';

/**
 * useTTS — uses the server-side /api/call/tts route (Google Translate TTS)
 * which supports all 22 Indian languages without needing device voice packs.
 */
export function useTTS(lang: string = 'en') {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopTTS = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  // iOS Safari only permits media playback when an audio element has been
  // activated directly inside a user gesture. Prime the exact element that
  // will later play the asynchronously generated TTS response.
  const primeTTS = useCallback(() => {
    if (typeof Audio === 'undefined' || audioRef.current) return;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = 0;
    audio.dataset.ttsPriming = '1';
    // Tiny silent WAV. Playing it synchronously unlocks this element on iOS.
    audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
    audioRef.current = audio;
    void audio.play().then(() => {
      if (audioRef.current === audio && audio.dataset.ttsPriming === '1') {
        audio.pause();
        audio.currentTime = 0;
      }
    }).catch(() => {
      // The normal playback path still reports a useful error if unsupported.
    });
  }, []);

  const playTTS = useCallback((text: string) => {
    if (!text.trim()) {
      stopTTS();
      return;
    }

    // A non-empty request always replaces the current track. Previously the
    // first tap merely stopped an existing alert/news track, so users had to
    // tap a second time before the requested narration started.
    stopTTS();

    // Normalize: 'mr-IN' → 'mr'
    const langCode = lang.split(/[-_]/)[0].toLowerCase();

    const url = `/api/call/tts?lang=${encodeURIComponent(langCode)}&text=${encodeURIComponent(text)}`;

    const audio = audioRef.current || new Audio();
    audio.dataset.ttsPriming = '0';
    audio.setAttribute('playsinline', '');
    audio.preload = 'auto';
    audio.pause();
    audio.volume = 1;
    audio.src = url;
    audio.load();
    audioRef.current = audio;

    audio.onplaying = () => {
      setIsPlaying(true);
    };

    audio.onended = () => {
      setIsPlaying(false);
      audioRef.current = null;
    };
    audio.onerror = () => {
      console.error('[TTS] Audio fetch failed.');
      setIsPlaying(false);
      audioRef.current = null;
    };

    audio.play().catch((err) => {
      console.error('[TTS] play() failed:', err);
      setIsPlaying(false);
      audioRef.current = null;
    });
  }, [lang, stopTTS]);

  return { isPlaying, playTTS, stopTTS, primeTTS };
}
