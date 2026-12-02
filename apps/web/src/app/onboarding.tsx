"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CategoryArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import { useUi } from "@/components/lang-provider";

/** Remembered on this phone only, so the welcome shows once. */
export const ONBOARDING_KEY = "cornergood-welcome-seen";

function seen(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_KEY) === "1";
  } catch {
    // Private browsing or blocked storage: do not insist every visit.
    return true;
  }
}

function remember() {
  try {
    window.localStorage.setItem(ONBOARDING_KEY, "1");
  } catch {
    // nothing to keep it in
  }
}

/** The flag changes only by this component: nothing to listen to. */
const noSubscription = () => () => undefined;

/** One large picture per step: the idea before the words. */
function StepPicture({ step }: { step: number }) {
  if (step === 0) {
    return (
      <div className="relative flex h-40 w-40 items-center justify-center rounded-full bg-brand/15 text-accent">
        <Icon name="pin" size={96} />
        <span className="absolute right-2 bottom-4 rounded-full bg-surface p-2 text-brown shadow-soft">
          <Icon name="search" size={36} />
        </span>
      </div>
    );
  }
  if (step === 1) {
    return (
      <div className="grid grid-cols-2 gap-2">
        {["restauration", "reparation", "sante", "transport"].map((slug) => (
          <CategoryArt key={slug} slug={slug} size={72} />
        ))}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-4">
      <span className="flex h-24 w-24 items-center justify-center rounded-full bg-accent text-on-accent">
        <Icon name="phone" size={52} />
      </span>
      <span className="flex h-24 w-24 items-center justify-center rounded-full bg-green-700 text-white">
        <Icon name="whatsapp" size={52} />
      </span>
    </div>
  );
}

/**
 * Three pictures for a first visit: discover, explore, contact. Big
 * pictures, one sentence each, "Suivant", and "Passer" at any time. Shown
 * once per phone, after the page is drawn, so it never delays the search.
 */
export function Onboarding() {
  const ui = useUi();
  // Read from this phone's storage; the server never shows it.
  const alreadySeen = useSyncExternalStore(noSubscription, seen, () => true);
  const [closed, setClosed] = useState(false);
  const [step, setStep] = useState(0);
  const next = useRef<HTMLButtonElement>(null);
  const steps = ui.onboarding.steps;
  const open = !alreadySeen && !closed;

  useEffect(() => {
    if (open) next.current?.focus();
  }, [open, step]);

  if (!open) return null;

  const close = () => {
    remember();
    setClosed(true);
  };
  const last = step === steps.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex flex-col bg-background px-6 py-8"
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      <p className="sr-only">{ui.onboarding.label}</p>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={close}
          className="flex min-h-11 items-center gap-1 rounded-xl px-3 font-semibold text-brown"
        >
          {ui.onboarding.skip}
          <Icon name="close" size={20} />
        </button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
        <StepPicture step={step} />
        <div className="flex flex-col gap-3">
          <h2 id="onboarding-title" className="text-2xl font-semibold">
            {steps[step].title}
          </h2>
          <p className="text-xl">{steps[step].text}</p>
        </div>
        <ol className="flex gap-2" aria-hidden="true">
          {steps.map((_, index) => (
            <li
              key={index}
              className={`h-3 w-3 rounded-full ${index === step ? "bg-accent" : "bg-brown/20"}`}
            />
          ))}
        </ol>
      </div>
      <button
        ref={next}
        type="button"
        onClick={() => (last ? close() : setStep(step + 1))}
        className="mx-auto flex min-h-12 w-full max-w-sm items-center justify-center gap-2 rounded-2xl bg-accent text-base font-semibold text-on-accent"
      >
        {last ? ui.onboarding.start : ui.onboarding.next}
        <Icon name="arrowRight" size={24} />
      </button>
    </div>
  );
}
