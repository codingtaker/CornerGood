"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useUi } from "@/components/lang-provider";
import {
  MAX_CONTACT_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  REPORT_REASONS,
} from "@/lib/reports";

const field = "field";

/**
 * "Signaler une erreur", with or without an account (ADR-017). The contact is
 * optional and read by the CornerGood team only.
 */
export function ReportForm({ slug }: { slug: string }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setMessage(null);
    setErrors({});
    try {
      const response = await fetch(
        `/api/v1/listings/${encodeURIComponent(slug)}/reports`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason: data.get("reason") ?? "",
            description: data.get("description") ?? "",
            reporterContact: data.get("reporterContact") ?? "",
          }),
        },
      );
      if (response.ok) {
        setSent(true);
      } else {
        const body = (await response.json().catch(() => ({}))) as {
          message?: string;
          fields?: Record<string, string>;
        };
        setMessage(body.message ?? ui.report.failed);
        setErrors(body.fields ?? {});
      }
    } catch {
      setMessage(ui.report.offline);
    }
    setPending(false);
  }

  if (sent) {
    return (
      <p role="status" className="notice-success">
        {ui.report.thanks}
      </p>
    );
  }
  if (!open) {
    return (
      // A real button, in red: plainly something to tap, not a footnote.
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-danger/40 bg-danger-bg px-4 text-sm font-medium text-danger active:opacity-80"
      >
        <Icon name="flag" size={18} />
        {ui.report.open}
      </button>
    );
  }

  const error = (name: string) =>
    errors[name] ? (
      <span className="text-sm text-danger">{errors[name]}</span>
    ) : null;

  return (
    <form
      method="post"
      onSubmit={submit}
      className="card flex flex-col gap-3"
      noValidate
    >
      <h2 className="text-base font-semibold">{ui.report.title}</h2>
      <fieldset className="flex flex-col gap-1">
        <legend className="font-medium">{ui.report.reasonLegend}</legend>
        {REPORT_REASONS.map((reason) => (
          <label key={reason} className="flex items-center gap-2">
            <input type="radio" name="reason" value={reason} />
            {ui.report.reasons[reason]}
          </label>
        ))}
        {error("reason")}
      </fieldset>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{ui.report.describe}</span>
        <textarea
          name="description"
          rows={3}
          maxLength={MAX_DESCRIPTION_LENGTH}
          className={field}
        />
        {error("description")}
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{ui.report.contact}</span>
        <input
          name="reporterContact"
          maxLength={MAX_CONTACT_LENGTH}
          autoComplete="off"
          className={field}
        />
        <span className="text-sm text-muted">{ui.report.contactHint}</span>
        {error("reporterContact")}
      </label>
      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? ui.report.sending : ui.report.send}
      </button>
    </form>
  );
}
