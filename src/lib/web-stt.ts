export type WebSttSession = {
  stop: () => void;
  cancel: () => void;
  done: Promise<string>;
};

type ActiveCapture = {
  stop: () => void;
  cancel: () => void;
  done: Promise<Blob>;
};

function normalizeLanguage(language: string): string {
  const lang = (language || 'en').trim();
  if (!lang) return 'en-IN';
  if (lang.includes('-')) return lang;
  return `${lang}-IN`;
}

function getFileMetaForBlob(blob: Blob): { name: string; type: string } {
  const type = blob.type || 'audio/webm';
  if (type.includes('wav')) return { name: 'voice.wav', type: 'audio/wav' };
  if (type.includes('ogg')) return { name: 'voice.ogg', type: 'audio/ogg; codecs=opus' };
  if (type.includes('mp4') || type.includes('m4a')) return { name: 'voice.m4a', type: 'audio/m4a' };
  return { name: 'voice.webm', type: 'audio/webm' };
}

async function transcribeAudioBlob(blob: Blob, language: string): Promise<string> {
  const formData = new FormData();
  const meta = getFileMetaForBlob(blob);

  formData.append(
    'audio',
    new File([blob], meta.name, {
      type: meta.type,
      lastModified: Date.now(),
    })
  );
  formData.append('language', normalizeLanguage(language));

  const response = await fetch('/api/stt', {
    method: 'POST',
    body: formData,
  });

  const rawBody = await response.text();
  const contentType = response.headers.get('content-type') || '';

  let payload: { text?: string; error?: string; message?: string } = {};
  if (contentType.includes('application/json')) {
    try {
      payload = JSON.parse(rawBody) as { text?: string; error?: string; message?: string };
    } catch {
      payload = {};
    }
  }

  if (!response.ok) {
    throw new Error(payload.error || payload.message || `STT failed (${response.status}).`);
  }

  const text = (payload.text || '').trim();
  if (!text) {
    throw new Error(payload.error || payload.message || 'No speech recognized.');
  }

  return text;
}

function encodeWavMono(samples: Float32Array, sampleRate: number): Blob {
  const bytesPerSample = 2;
  const blockAlign = bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

async function startWavCapture(maxDurationMs: number): Promise<ActiveCapture> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const audioContext = new AudioContext();
  await audioContext.resume();
  const source = audioContext.createMediaStreamSource(stream);
  const scriptProcessor = audioContext.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  let settled = false;
  let cancelled = false;
  let timeoutId: number | null = null;

  const cleanup = async () => {
    try {
      scriptProcessor.disconnect();
      source.disconnect();
    } catch {
      // noop
    }
    stream.getTracks().forEach((track) => track.stop());
    try {
      await audioContext.close();
    } catch {
      // noop
    }
  };

  const finalize = async (): Promise<Blob> => {
    if (settled) {
      throw new Error('cancelled');
    }

    settled = true;

    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
      timeoutId = null;
    }

    await cleanup();

    if (cancelled) {
      throw new Error('cancelled');
    }

    const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    if (!totalLength) {
      throw new Error('No speech detected. Please try again.');
    }

    const merged = new Float32Array(totalLength);
    let cursor = 0;
    for (const chunk of chunks) {
      merged.set(chunk, cursor);
      cursor += chunk.length;
    }

    return encodeWavMono(merged, audioContext.sampleRate);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    scriptProcessor.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(input));
    };

    source.connect(scriptProcessor);
    scriptProcessor.connect(audioContext.destination);

    timeoutId = window.setTimeout(() => {
      void finalize().then(resolve).catch(reject);
    }, maxDurationMs);
  });

  const stop = () => {
    void finalize().catch(() => undefined);
  };

  const cancel = () => {
    cancelled = true;
    void finalize().catch(() => undefined);
  };

  return { stop, cancel, done };
}

/** Calls onSilence after 2.5 s of quiet following speech (or after the
 *  no-speech wait). Returns a function that stops watching. */
function watchSilence(stream: MediaStream, noSpeechMs: number, onSilence: () => void): () => void {
  const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return () => {};
  const ctx = new AudioCtx();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  const startedAt = Date.now();
  let lastVoiceAt = 0;
  let stopped = false;
  const tick = () => {
    if (stopped) return;
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / data.length);
    const now = Date.now();
    if (rms > 0.03) lastVoiceAt = now;
    if ((lastVoiceAt && now - lastVoiceAt > 2500) || (!lastVoiceAt && now - startedAt > noSpeechMs)) {
      cleanup();
      onSilence();
      return;
    }
    window.setTimeout(tick, 150);
  };
  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    void ctx.close().catch(() => undefined);
  };
  tick();
  return cleanup;
}

async function startMediaRecorderCapture(maxDurationMs: number, mimeType?: string): Promise<ActiveCapture> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  let cancelled = false;
  let settled = false;

  const stopTracks = () => {
    stream.getTracks().forEach((track) => track.stop());
  };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      stopTracks();
      reject(new Error('Microphone recording failed.'));
    };

    recorder.onstop = () => {
      if (settled) return;
      stopTracks();

      if (cancelled) {
        settled = true;
        reject(new Error('cancelled'));
        return;
      }

      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
      if (!blob.size) {
        settled = true;
        reject(new Error('No speech detected. Please try again.'));
        return;
      }

      settled = true;
      resolve(blob);
    };

    recorder.start();
  });

  // Stop after ~2.5 s of silence once the citizen has spoken, after the
  // no-speech wait if they never speak, or at 60 s at most.
  let stopSilenceWatch = () => {};
  const timeout = window.setTimeout(() => {
    if (recorder.state === 'recording') recorder.stop();
  }, 60000);

  const stop = () => {
    window.clearTimeout(timeout);
    stopSilenceWatch();
    if (recorder.state === 'recording') {
      recorder.stop();
    }
  };

  stopSilenceWatch = watchSilence(stream, Math.max(maxDurationMs, 8000), stop);

  const cancel = () => {
    cancelled = true;
    stop();
  };

  return { stop, cancel, done };
}

export async function startAzureSttCapture(language: string, maxDurationMs = 7000): Promise<WebSttSession> {
  if (typeof window === 'undefined') {
    throw new Error('Voice capture is available only in browser.');
  }

  const lang = normalizeLanguage(language);
  const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  if (SpeechRecognition) {
    console.log('[STT] Using browser-native SpeechRecognition for language:', lang);
    // Keep listening through natural pauses. Stop only after the citizen has
    // been quiet for a while, when they tap stop, or at a generous maximum.
    const SILENCE_AFTER_SPEECH_MS = 2500;
    const MAX_TOTAL_MS = 60000;
    const noSpeechTimeoutMs = Math.max(maxDurationMs, 8000);

    let finalText = '';
    let interimText = '';
    let finished = false;
    let userStopped = false;
    let heardSpeech = false;
    let recognition: any = null;
    let silenceTimer: ReturnType<typeof setTimeout> | null = null;
    let resolveDone: (text: string) => void = () => {};
    let rejectDone: (error: Error) => void = () => {};

    const done = new Promise<string>((resolve, reject) => {
      resolveDone = resolve;
      rejectDone = reject;
    });

    const currentText = () => `${finalText} ${interimText}`.replace(/\s+/g, ' ').trim();

    const finish = (error?: Error) => {
      if (finished) return;
      finished = true;
      if (silenceTimer) clearTimeout(silenceTimer);
      clearTimeout(noSpeechTimer);
      clearTimeout(maxTimer);
      try { recognition?.stop(); } catch { /* already stopped */ }
      const text = currentText();
      if (error && !text) rejectDone(error);
      else if (text) resolveDone(text);
      else rejectDone(new Error('No speech detected. Please try again.'));
    };

    const armSilenceTimer = () => {
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => { userStopped = true; finish(); }, SILENCE_AFTER_SPEECH_MS);
    };

    const startRecognition = () => {
      recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang;

      recognition.onresult = (event: any) => {
        interimText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalText = `${finalText} ${piece}`;
          else interimText = `${interimText} ${piece}`;
        }
        if (currentText()) {
          heardSpeech = true;
          clearTimeout(noSpeechTimer);
          armSilenceTimer();
        }
      };

      recognition.onerror = (event: any) => {
        // 'no-speech' / 'aborted' are handled by our own timers and onend.
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          finish(new Error('Microphone permission denied.'));
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          console.warn('[STT] Browser SpeechRecognition error:', event.error);
        }
      };

      recognition.onend = () => {
        if (finished) return;
        // Chrome ends sessions on its own after short pauses; keep listening
        // unless the citizen stopped or has finished speaking.
        if (!userStopped) {
          if (finalText || interimText) finalText = currentText();
          interimText = '';
          try { startRecognition(); return; } catch { /* fall through */ }
        }
        finish();
      };

      recognition.start();
    };

    const noSpeechTimer = setTimeout(() => { if (!heardSpeech) { userStopped = true; finish(); } }, noSpeechTimeoutMs);
    const maxTimer = setTimeout(() => { userStopped = true; finish(); }, MAX_TOTAL_MS);
    startRecognition();

    return {
      stop: () => {
        userStopped = true;
        finish();
      },
      cancel: () => {
        if (finished) return;
        finished = true;
        userStopped = true;
        if (silenceTimer) clearTimeout(silenceTimer);
        clearTimeout(noSpeechTimer);
        clearTimeout(maxTimer);
        try { recognition?.abort(); } catch { /* ignore */ }
        rejectDone(new Error('cancelled'));
      },
      done,
    };
  }

  console.warn('[STT] Browser SpeechRecognition not supported. Falling back to API-based capture.');

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone is not supported in this browser.');
  }

  // Safari/iPad generally does not support OGG recording, but does support
  // MP4/AAC. Prefer formats the server transcription endpoint can decode.
  const recorderMimeTypes = [
    'audio/mp4',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/webm;codecs=opus',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];

  const selectedRecorderMimeType = typeof MediaRecorder !== 'undefined'
    ? recorderMimeTypes.find((mime) => {
      try {
        return MediaRecorder.isTypeSupported(mime);
      } catch {
        return false;
      }
    })
    : undefined;

  const activeCapture = selectedRecorderMimeType
    ? await startMediaRecorderCapture(maxDurationMs, selectedRecorderMimeType)
    : await startWavCapture(maxDurationMs);

  const done = activeCapture.done.then((blob) => transcribeAudioBlob(blob, language));

  return {
    stop: activeCapture.stop,
    cancel: activeCapture.cancel,
    done,
  };
}
