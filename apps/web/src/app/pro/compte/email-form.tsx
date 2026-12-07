"use client";

import { useState, type FormEvent } from "react";
import { useT } from "@/components/lang-provider";

/**
 * The address of the account (ADR-082). Optional; for the team, the alerts
 * (listings to validate, reports) go there.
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
    <form
      method="post"
      onSubmit={submit}
      className="flex flex-col gap-3"
      noValidate
    >
      <label htmlFor="account-email" className="font-medium text-brown">
        {t("Adresse e-mail", "Email address")}
      </label>
      <p id="account-email-hint" className="-mt-2 text-sm text-muted">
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
  );
}
