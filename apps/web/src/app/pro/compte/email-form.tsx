"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";

/**
 * The address of the account (ADR-082). Optional; for the team, the alerts
 * (listings to validate, reports) go there. A row of the account's settings
 * (ADR-115): the address in use, and « Modifier » to open the form; open
 * from the start when there is none yet.
 */
export function EmailForm({
  initial,
  team,
}: {
  initial: string | null;
  team: boolean;
}) {
  const t = useT();
  const [email, setEmail] = useState(initial ?? "");
  const [saved, setSaved] = useState(initial);
  const [message, setMessage] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(initial === null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/v1/auth/me/email", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        email?: string | null;
        message?: string;
        fields?: { email?: string };
      };
      if (response.ok) {
        const now = body.email ?? null;
        setSaved(now);
        setEmail(now ?? "");
        setMessage({
          text: now
            ? t("Adresse enregistrée.", "Address saved.")
            : t("Adresse retirée.", "Address removed."),
          error: false,
        });
      } else {
        setMessage({
          text:
            body.fields?.email ??
            body.message ??
            t(
              "Une erreur est survenue. Réessayez.",
              "Something went wrong. Try again.",
            ),
          error: true,
        });
      }
    } catch {
      setMessage({
        text: t(
          "Connexion impossible. Vérifiez votre réseau et réessayez.",
          "Cannot connect. Check your network and try again.",
        ),
        error: true,
      });
    }
    setPending(false);
  }

  return (
    <div className="flex flex-col">
      <div className="flex min-h-14 items-center gap-3 px-4 py-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cream text-accent">
          <Icon name="mail" size={18} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium text-brown">
            {t("Adresse e-mail", "Email address")}
          </span>
          <span className="truncate text-sm text-muted">
            {saved ?? t("Aucune adresse", "No address")}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setOpen((now) => !now)}
          aria-expanded={open}
          aria-controls="account-email-form"
          className="min-h-11 shrink-0 px-2 text-sm font-semibold text-accent"
        >
          {open ? t("Fermer", "Close") : t("Modifier", "Edit")}
        </button>
      </div>
      <form
        id="account-email-form"
        hidden={!open}
        method="post"
        onSubmit={submit}
        className="flex flex-col gap-3 border-t border-line px-4 pt-3 pb-4"
        noValidate
      >
        <label htmlFor="account-email" className="sr-only">
          {t("Adresse e-mail", "Email address")}
        </label>
        <p id="account-email-hint" className="text-sm text-muted">
          {team
            ? t(
                "Les alertes de l'équipe arrivent ici : fiche à valider, modification, signalement. Sans adresse, vous recevez seulement un SMS.",
                "The team's alerts arrive here: listing to validate, change, report. Without an address, you only get an SMS.",
              )
            : t(
                "Facultative. Laissez vide pour la retirer.",
                "Optional. Leave empty to remove it.",
              )}
        </p>
        <input
          id="account-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          aria-describedby="account-email-hint"
          aria-invalid={message?.error ? true : undefined}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="nom@exemple.tg"
          className="field"
        />
        {message && (
          <p
            role={message.error ? "alert" : "status"}
            className={message.error ? "notice-error" : "notice-success"}
          >
            {message.text}
          </p>
        )}
        <button
          type="submit"
          className="btn-primary self-start"
          disabled={pending || email.trim() === (saved ?? "")}
        >
          {pending
            ? t("Enregistrement…", "Saving…")
            : t("Enregistrer l'adresse", "Save the address")}
        </button>
      </form>
    </div>
  );
}
