"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/icon";
import { useUi } from "@/components/lang-provider";
import {
  listenOnce,
  recognitionConstructor,
  type VoiceError,
} from "@/lib/voice";

const noSubscription = () => () => undefined;

/**
 * Voice search state for a search field (ADR-068): whether this browser can
 * listen, whether it is listening, and what to tell the visitor. heard()
 * receives the phrase, ready to search.
 */
export function useVoiceSearch(heard: (text: string) => void) {
  const ui = useUi();
  // Known only in the browser: no button in the server's page.
  const supported = useSyncExternalStore(
    noSubscription,
    () => recognitionConstructor() !== null,
    () => false,
  );
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<VoiceError | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const onHeard = useRef(heard);
  useEffect(() => {
    onHeard.current = heard;
  }, [heard]);

  // Leaving the page stops the microphone.
  useEffect(() => () => stop.current?.(), []);

  function toggle() {
    if (listening) {
      stop.current?.();
      stop.current = null;
      setListening(false);
      return;
    }
    const Constructor = recognitionConstructor();
    if (!Constructor) return;
    setProblem(null);
    setListening(true);
    stop.current = listenOnce(Constructor, ui.lang, {
      heard: (text) => onHeard.current(text),
      failed: (reason) => setProblem(reason),
      ended: () => {
        stop.current = null;
        setListening(false);
      },
    });
  }

  const message = problem ? ui.voice[problem] : null;
  return { supported, listening, message, toggle };
}

/** The microphone button: an icon and its word, orange while listening. */
export function VoiceButton({
  listening,
  onClick,
  className = "",
}: {
  listening: boolean;
  onClick: () => void;
  className?: string;
}) {
  const ui = useUi();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={listening}
      aria-label={listening ? ui.voice.stop : ui.voice.startLabel}
      className={`flex shrink-0 flex-col items-center justify-center rounded-2xl text-xs font-semibold shadow-soft ${
        listening
          ? "animate-pulse bg-accent text-on-accent"
          : "bg-surface text-accent"
      } ${className}`}
    >
      <Icon name={listening ? "close" : "mic"} size={22} />
      {listening ? ui.voice.stop : ui.voice.start}
    </button>
  );
}

/** Under the field: "listening", the privacy note, or what went wrong. */
export function VoiceStatus({
  listening,
  message,
}: {
  listening: boolean;
  message: string | null;
}) {
  const ui = useUi();
  if (!listening && !message) return null;
  return (
    <div className="flex flex-col gap-1">
      {listening && (
        <p
          role="status"
          className="flex items-center gap-2 font-semibold text-accent"
        >
          <Icon name="mic" size={20} />
          {ui.voice.listening}
        </p>
      )}
      {listening && <p className="text-sm text-muted">{ui.voice.privacy}</p>}
      {message && (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
    </div>
  );
}
