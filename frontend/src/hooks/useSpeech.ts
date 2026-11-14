import { useCallback, useEffect, useRef, useState } from "react";
import { synthesizeSpeech } from "../api/client";

function chooseVietnameseVoice(voices: SpeechSynthesisVoice[]) {
  const vietnamese = voices.filter((voice) => voice.lang.toLowerCase().startsWith("vi"));
  return vietnamese.find((voice) => /female|woman|hoai\s?my|mai|linh|thuy|ngoc/i.test(voice.name))
    ?? vietnamese.find((voice) => /google/i.test(voice.name)) ?? vietnamese[0];
}

function getRecognitionCtor(): (new () => SpeechRecognition) | null {
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognition;
    webkitSpeechRecognition?: new () => SpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeech() {
  const [ttsSupported] = useState(true); // Backend TTS also works without speechSynthesis.
  const [sttSupported] = useState(() => !!getRecognitionCtor());
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechCancelRef = useRef<(() => void) | null>(null);
  const listeningStopRef = useRef<((discard: boolean) => void) | null>(null);
  const recordStartRef = useRef<number | null>(null);
  const recordEndRef = useRef<number | null>(null);

  const stopSpeaking = useCallback(() => {
    speechCancelRef.current?.();
    speechCancelRef.current = null;
  }, []);

  const stopListening = useCallback((discard = false) => {
    listeningStopRef.current?.(discard);
  }, []);

  const getRecordingDurationSec = useCallback((): number | undefined => {
    if (recordStartRef.current == null) return undefined;
    return Math.max(0.1, Math.round(((recordEndRef.current ?? Date.now()) - recordStartRef.current) / 100) / 10);
  }, []);

  const startListening = useCallback((
    onResult: (transcript: string) => void,
    onError: (message: string) => void,
    onEnd?: () => void,
  ): (() => void) => {
    stopListening(true);
    stopSpeaking();
    recordStartRef.current = null;
    recordEndRef.current = null;
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      onError("STT không được hỗ trợ. Bạn có thể nhập câu trả lời bằng văn bản.");
      return () => {};
    }
    const rec = new Ctor();
    rec.lang = "vi-VN";
    rec.interimResults = true;
    rec.continuous = true;
    recordStartRef.current = Date.now();
    let finished = false;
    let endTimer: number | undefined;
    const freezeDuration = () => { recordEndRef.current ??= Date.now(); };
    const finish = (discard = false) => {
      if (finished) return;
      finished = true;
      freezeDuration();
      window.clearTimeout(endTimer);
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      if (listeningStopRef.current === stop) listeningStopRef.current = null;
      if (!discard) onEnd?.();
    };
    const stop = (discard: boolean) => {
      if (finished) return;
      freezeDuration();
      if (discard) {
        finish(true);
        try { rec.stop(); } catch { /* already stopped */ }
      } else {
        // Keep final STT events until onend, with a bounded fallback for broken engines.
        window.clearTimeout(endTimer);
        endTimer = window.setTimeout(() => finish(), 1500);
        try { rec.stop(); } catch { finish(); }
      }
    };
    listeningStopRef.current = stop;
    rec.onresult = (event: SpeechRecognitionEvent) => {
      if (finished) return;
      // Rebuild from the complete result list; engines may revise prior results.
      const pieces: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const text = event.results[i][0].transcript.trim();
        if (text) pieces.push(text);
      }
      onResult(pieces.join(" "));
    };
    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (finished) return;
      onError(event.error === "no-speech" ? "Chưa nhận được lời nói. Hãy thử lại hoặc nhập văn bản." : event.error);
      stop(true);
    };
    rec.onend = () => finish();
    try { rec.start(); } catch {
      onError("Không thể bắt đầu nhận diện giọng nói. Hãy thử lại hoặc nhập văn bản.");
      finish(true);
    }
    return () => stop(false);
  }, [stopListening, stopSpeaking]);

  const speak = useCallback((text: string, lang = "vi-VN"): Promise<boolean> => {
    stopListening(true);
    stopSpeaking();
    return new Promise((resolve) => {
      const controller = new AbortController();
      let audio: HTMLAudioElement | null = null;
      let audioUrl: string | null = null;
      let utter: SpeechSynthesisUtterance | null = null;
      let done = false;
      let fallbackStarted = false;
      let timer: number | undefined;
      const finish = (completed: boolean) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        controller.abort();
        if (audio) {
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
        }
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        if (utter) { utter.onstart = null; utter.onend = null; utter.onerror = null; }
        window.speechSynthesis?.cancel();
        if (speechCancelRef.current === cancel) speechCancelRef.current = null;
        setIsSpeaking(false);
        resolve(completed);
      };
      const cancel = () => finish(false);
      speechCancelRef.current = cancel;
      timer = window.setTimeout(() => finish(true), 90000);
      const browserFallback = () => {
        if (done || fallbackStarted) return;
        fallbackStarted = true;
        if (!window.speechSynthesis) { finish(true); return; }
        if (audio) { audio.onended = null; audio.onerror = null; audio.pause(); }
        if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = null; }
        utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang;
        utter.rate = 0.92;
        const voice = chooseVietnameseVoice(window.speechSynthesis.getVoices());
        if (voice) utter.voice = voice;
        utter.onstart = () => { if (!done) setIsSpeaking(true); };
        utter.onend = () => finish(true);
        utter.onerror = () => finish(true); // Written question remains available.
        try { window.speechSynthesis.speak(utter); } catch { finish(true); }
      };
      void (async () => {
        try {
          if (localStorage.getItem("interview_ai_tts_provider") === "browser") { browserFallback(); return; }
          const blob = await synthesizeSpeech(text, controller.signal);
          if (done) return;
          audioUrl = URL.createObjectURL(blob);
          audio = new Audio(audioUrl);
          // Install handlers before play, including very short audio clips.
          audio.onended = () => finish(true);
          audio.onerror = browserFallback;
          setIsSpeaking(true);
          await audio.play();
        } catch { browserFallback(); }
      })();
    });
  }, [stopListening, stopSpeaking]);

  useEffect(() => () => { stopListening(true); stopSpeaking(); }, [stopListening, stopSpeaking]);

  return { ttsSupported, sttSupported, isSpeaking, speak, stopSpeaking, startListening, stopListening, getRecordingDurationSec };
}
