/*
 * Test helper: a stand-in for the browser's speech recognition (voice.ts),
 * driven by the tests. Never imported by the site itself.
 */
import type { Recognition, RecognitionResultEvent } from "./voice";

/** A stand-in for the browser's recognition, driven by the test. */
export class FakeRecognition implements Recognition {
  static last: FakeRecognition | null = null;
  lang = "";
  interimResults = true;
  maxAlternatives = 5;
  continuous = true;
  onresult: ((event: RecognitionResultEvent) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  aborted = false;
  constructor() {
    FakeRecognition.last = this;
  }
  start() {
    this.started = true;
  }
  stop() {
    this.onend?.();
  }
  abort() {
    this.aborted = true;
    this.onerror?.({ error: "aborted" });
    this.onend?.();
  }
  /** The browser heard a phrase. */
  say(text: string, isFinal = true) {
    const result = Object.assign([{ transcript: text }], { isFinal });
    this.onresult?.({ results: [result] });
  }
}
