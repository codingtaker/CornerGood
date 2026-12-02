"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "@/components/icon";

/**
 * A panel that rises from the bottom of the screen, for one choice among
 * many: a title, a large close button, and rows easy to tap. Escape, the
 * close button or a tap outside close it; focus goes back to what opened it.
 */
export function PickerSheet({
  title,
  closeLabel,
  onClose,
  leading,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  /** Before the title, e.g. a back button in a second step. */
  leading?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  // The latest onClose, without opening the panel again at each render.
  const closeHandler = useRef(onClose);
  useEffect(() => {
    closeHandler.current = onClose;
  }, [onClose]);

  // Once, when the panel opens.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeHandler.current();
    };
    document.addEventListener("keydown", onKey);
    // The page behind does not scroll while the panel is open.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-2xl bg-surface pb-[env(safe-area-inset-bottom)] shadow-soft"
      >
        <div className="flex items-center gap-2 border-b border-line px-3 py-2">
          {leading}
          <h2
            id={titleId}
            className="min-w-0 flex-1 truncate px-1 text-base font-semibold"
          >
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-brown hover:bg-brand/10"
          >
            <Icon name="close" size={22} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}

/**
 * One row of a picker: an optional picture, the words, and on the right a
 * check when chosen or an arrow when it opens a second step.
 */
export function PickerRow({
  picture,
  label,
  hint,
  selected = false,
  opens = false,
  onClick,
}: {
  picture?: ReactNode;
  label: string;
  hint?: string;
  selected?: boolean;
  /** Leads to a second step (the subcategories). */
  opens?: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={selected ? "true" : undefined}
        className={`flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-brand/10 ${
          selected ? "bg-brand/10" : ""
        }`}
      >
        {picture}
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={`text-base ${selected ? "font-semibold text-accent" : "text-foreground"}`}
          >
            {label}
          </span>
          {hint && <span className="text-sm text-muted">{hint}</span>}
        </span>
        {selected && !opens && (
          <Icon name="check" size={20} className="shrink-0 text-accent" />
        )}
        {opens && (
          <Icon name="arrowRight" size={20} className="shrink-0 text-muted" />
        )}
      </button>
    </li>
  );
}
