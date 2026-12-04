import { t } from '../i18n';

// Web Speech API: Chrome / Edge support Cantonese recognition (yue-Hant-HK).
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

export function speechSupported(): boolean {
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function listen(onText: (text: string, final: boolean) => void, onEnd: () => void): () => void {
  const w = window as unknown as Record<string, new () => Recognition>;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    onEnd();
    return () => {};
  }
  const r = new Ctor();
  r.lang = t.speechLang;
  r.interimResults = true;
  r.continuous = false;
  r.onresult = (e) => {
    let text = '';
    let final = false;
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0].transcript;
      final ||= e.results[i].isFinal;
    }
    onText(text, final);
  };
  r.onend = onEnd;
  r.onerror = () => onEnd();
  r.start();
  return () => r.stop();
}

let voice: SpeechSynthesisVoice | null | undefined;

function pickVoice(): SpeechSynthesisVoice | null {
  if (voice !== undefined && voice !== null) return voice;
  const voices = window.speechSynthesis?.getVoices() ?? [];
  voice =
    voices.find((v) => v.lang.toLowerCase() === 'zh-hk') ??
    voices.find((v) => /yue|cantonese|hong ?kong/i.test(`${v.lang} ${v.name}`)) ??
    null;
  return voice;
}

export function speak(text: string) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = t.ttsLang;
  const v = pickVoice();
  if (v) u.voice = v;
  u.rate = 0.95;
  u.pitch = 1.1;
  synth.speak(u);
}

export function stopSpeaking() {
  window.speechSynthesis?.cancel();
}
