import { describe, expect, it, vi } from "vitest";
import {
  cleanTranscript,
  listenOnce,
  recognitionConstructor,
  SPEECH_LANG,
  voiceError,
} from "./voice";
import { FakeRecognition } from "./fake-recognition";

function handlers() {
  return { heard: vi.fn(), failed: vi.fn(), ended: vi.fn() };
}

describe("voice search helper", () => {
  it("finds the browser's recognition, prefixed or not, or none", () => {
    expect(recognitionConstructor({})).toBeNull();
    expect(
      recognitionConstructor({ webkitSpeechRecognition: FakeRecognition }),
    ).toBe(FakeRecognition);
    expect(recognitionConstructor({ SpeechRecognition: FakeRecognition })).toBe(
      FakeRecognition,
    );
  });

  it("makes a search of what was heard", () => {
    expect(cleanTranscript("  réparation   de téléphone. ")).toBe(
      "réparation de téléphone",
    );
    expect(cleanTranscript("pharmacie ?")).toBe("pharmacie");
    expect(cleanTranscript("a".repeat(100))).toHaveLength(80);
  });

  it("explains the browser's errors in a few cases", () => {
    expect(voiceError("not-allowed")).toBe("refused");
    expect(voiceError("service-not-allowed")).toBe("refused");
    expect(voiceError("no-speech")).toBe("noSpeech");
    expect(voiceError("network")).toBe("network");
    expect(voiceError("audio-capture")).toBe("failed");
  });

  it("listens once, in the site's language, for one final phrase", () => {
    const h = handlers();
    listenOnce(FakeRecognition, "en", h);
    const rec = FakeRecognition.last!;
    expect(rec.started).toBe(true);
    expect(rec.lang).toBe(SPEECH_LANG.en);
    expect(rec.continuous).toBe(false);
    expect(rec.interimResults).toBe(false);
    expect(rec.maxAlternatives).toBe(1);
    rec.say("pharm", false); // not final: ignored
    expect(h.heard).not.toHaveBeenCalled();
    rec.say("Pharmacy near me.");
    rec.onend?.();
    expect(h.heard).toHaveBeenCalledWith("Pharmacy near me");
    expect(h.failed).not.toHaveBeenCalled();
    expect(h.ended).toHaveBeenCalledTimes(1);
  });

  it("listens in French on the French site", () => {
    listenOnce(FakeRecognition, "fr", handlers());
    expect(FakeRecognition.last!.lang).toBe("fr-FR");
  });

  it("says why it failed", () => {
    const h = handlers();
    listenOnce(FakeRecognition, "fr", h);
    FakeRecognition.last!.onerror?.({ error: "not-allowed" });
    FakeRecognition.last!.onend?.();
    expect(h.failed).toHaveBeenCalledWith("refused");
    expect(h.failed).toHaveBeenCalledTimes(1);
  });

  it("tells that nothing was heard when it ends empty", () => {
    const h = handlers();
    listenOnce(FakeRecognition, "fr", h);
    FakeRecognition.last!.onend?.();
    expect(h.failed).toHaveBeenCalledWith("noSpeech");
    const blank = handlers();
    listenOnce(FakeRecognition, "fr", blank);
    FakeRecognition.last!.say("  . ");
    expect(blank.failed).toHaveBeenCalledWith("noSpeech");
  });

  it("stays silent when the visitor stops it", () => {
    const h = handlers();
    const stop = listenOnce(FakeRecognition, "fr", h);
    stop();
    expect(FakeRecognition.last!.aborted).toBe(true);
    expect(h.failed).not.toHaveBeenCalled();
    expect(h.heard).not.toHaveBeenCalled();
    expect(h.ended).toHaveBeenCalled();
  });
});
