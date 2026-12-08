"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { useT } from "@/components/lang-provider";

/**
 * The consent of a professional whose account was created for them, or who
 * accepted an older version (ADR-089). An explicit true, as at sign-up
 * (ADR-031); once recorded, the professional space opens.
 */
export function TermsForm() {
  const router = useRouter();
  const t = useT();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const accepted = new FormData(event.currentTarget).get("acceptTerms");
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/v1/auth/me/terms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptTerms: accepted === "on" }),
      });
      if (response.ok) {
        router.replace("/pro");
        router.refresh();
        return;
      }
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
        fields?: { acceptTerms?: string };
      };
      setMessage(
        body.fields?.acceptTerms ??
          body.message ??
          t(
            "Une erreur est survenue. Réessayez.",
            "Something went wrong. Try again.",
          ),
      );
    } catch {
      setMessage(
        t(
          "Connexion impossible. Vérifiez votre réseau et réessayez.",
          "Cannot connect. Check your network and try again.",
        ),
      );
    }
    setPending(false);
  }

  return (
    <form
      method="post"
      onSubmit={submit}
      className="card flex flex-col gap-4"
      noValidate
    >
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="acceptTerms"
          required
          aria-describedby="terms-links"
          className="mt-0.5 h-6 w-6 shrink-0 accent-accent"
        />
        <span>
          {t(
            "J'accepte les conditions d'utilisation et la politique de confidentialité de CornerGood.",
            "I accept the CornerGood terms of use and privacy policy.",
          )}
        </span>
      </label>
      <p id="terms-links" className="pl-9 text-sm">
        <Link
          href="/conditions"
          target="_blank"
          className="text-accent underline"
        >
          {t("Lire les conditions", "Read the terms")}
        </Link>
        {" · "}
        <Link
          href="/confidentialite"
          target="_blank"
          className="text-accent underline"
        >
          {t("Lire la politique de confidentialité", "Read the privacy policy")}
        </Link>
      </p>
      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending
          ? t("Enregistrement…", "Saving…")
          : t("Accepter et continuer", "Accept and continue")}
      </button>
    </form>
  );
}
