/*
 * Voice search (ADR-068): the visitor says what they look for instead of
 * typing it. It uses the speech recognition built into the browser (Chrome,
 * Edge, Safari; not Firefox), in French or English as the site is. No
 * library and no server of ours; the browser's own service turns the voice
 * into words (Google's servers on Chrome), which the page says beside the
 * button. Ewe is not offered by any browser: a later study (ADR-068).
 */

import type { Lang } from "./ui-text";

/** The part of the browser API this file uses. */
export interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
type RecognitionConstructor = new () => Recognition;

/** The speech recognition of this browser, or null when it has none. */
export function recognitionConstructor(
  scope: object = typeof window === "undefined" ? {} : window,
): RecognitionConstructor | null {
  const found = scope as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return found.SpeechRecognition ?? found.webkitSpeechRecognition ?? null;
}

/** The language the browser listens for. */
export const SPEECH_LANG: Record<Lang, string> = { fr: "fr-FR", en: "en-US" };

/** Same bound as the typed search. */
const MAX_LENGTH = 80;

/** What was heard, made into a search: trimmed, no final full stop, short. */
export function cleanTranscript(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?。]+$/, "")
    .slice(0, MAX_LENGTH)
    .trim();
}

export type VoiceError = "refused" | "noSpeech" | "network" | "failed";

/** The browser's error codes, as the few cases the page explains. */
export function voiceError(code: string): VoiceError {
  if (code === "not-allowed" || code === "service-not-allowed")
    return "refused";
  if (code === "no-speech" || code === "aborted") return "noSpeech";
  if (code === "network") return "network";
  return "failed";
}

/**
 * Listens once: one phrase, then stops by itself. Calls heard() with the
 * cleaned phrase, failed() with the reason, ended() in every case.
 * Returns a function that stops listening.
 */
export function listenOnce(
  Constructor: RecognitionConstructor,
  lang: Lang,
  handlers: {
    heard: (text: string) => void;
    failed: (reason: VoiceError) => void;
    ended: () => void;
  },
): () => void {
  const recognition = new Constructor();
  recognition.lang = SPEECH_LANG[lang];
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;
  let done = false;
  // Stopped by the visitor: nothing to report.
  let stopped = false;
  recognition.onresult = (event) => {
    const last = event.results[event.results.length - 1];
    if (!last?.isFinal) return;
    const text = cleanTranscript(last[0]?.transcript ?? "");
    done = true;
    if (stopped) return;
    if (text) handlers.heard(text);
    else handlers.failed("noSpeech");
  };
  recognition.onerror = (event) => {
    done = true;
    if (!stopped) handlers.failed(voiceError(event.error));
  };
  recognition.onend = () => {
    // Ended without a word and without an error: nothing was heard.
    if (!done && !stopped) handlers.failed("noSpeech");
    handlers.ended();
  };
  recognition.start();
  return () => {
    stopped = true;
    recognition.abort();
  };
}
