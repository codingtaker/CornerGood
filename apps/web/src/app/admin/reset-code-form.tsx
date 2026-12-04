"use client";

import { useState, type FormEvent } from "react";
import { useT, useUi } from "@/components/lang-provider";
import { formatDate } from "@/lib/listings";

interface Issued {
  code: string;
  expiresAt: string;
  fullName: string;
}

const inputClass = "field";

/**
 * A password reset code for a professional who cannot receive the SMS
 * (ADR-037). The administrator checks who is calling first, then reads the
 * code to them; it is shown once.
 */
export function ResetCodeForm() {
  const t = useT();
  const { lang } = useUi();
  const [phone, setPhone] = useState("");
  const [issued, setIssued] = useState<Issued | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    setIssued(null);
    try {
      const response = await fetch("/api/v1/admin/password-reset-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const body = (await response.json().catch(() => ({}))) as Partial<
        Issued & { message: string; fields: { phone?: string } }
      >;
      if (response.ok && body.code && body.expiresAt && body.fullName) {
        setIssued({
          code: body.code,
          expiresAt: body.expiresAt,
          fullName: body.fullName,
        });
      } else {
        setMessage(
          body.fields?.phone ??
            body.message ??
            t(
              "Une erreur est survenue. Réessayez.",
              "Something went wrong. Try again.",
            ),
        );
      }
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
    <section className="card flex flex-col gap-3">
      <h2 className="text-lg font-semibold">
        {t("Mot de passe oublié sans SMS", "Forgotten password without SMS")}
      </h2>
      <p className="text-sm text-muted">
        {t(
          "Vérifiez d'abord qui vous appelle (nom, activité, fiche). Le code remplace tout code précédent et vaut une heure.",
          "First check who is calling you (name, activity, listing). The code replaces any earlier code and is valid for one hour.",
        )}
      </p>
      <form
        method="post"
        onSubmit={submit}
        className="flex flex-col gap-3"
        noValidate
      >
        <label className="flex flex-col gap-1">
          <span className="font-medium">
            {t("Numéro du professionnel", "The professional's number")}
          </span>
          <input
            type="tel"
            inputMode="tel"
            placeholder="90 12 34 56"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className={inputClass}
          />
        </label>
        <button type="submit" disabled={pending} className="btn-secondary">
          {pending
            ? t("Patientez…", "Please wait…")
            : t("Créer un code", "Create a code")}
        </button>
      </form>
      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      {issued && (
        <div role="status" className="flex flex-col gap-1 notice-success">
          <p>
            {t(
              `Code pour ${issued.fullName} :`,
              `Code for ${issued.fullName}:`,
            )}
          </p>
          <p className="font-mono text-2xl font-semibold tracking-widest">
            {issued.code}
          </p>
          <p className="text-sm">
            {t(
              `Valable jusqu'au ${formatDate(issued.expiresAt, lang)}. Lisez-le à la personne : il ne sera plus affiché. Elle le saisit sur « Mot de passe oublié ».`,
              `Valid until ${formatDate(issued.expiresAt, lang)}. Read it to the person: it will not be shown again. They enter it on “Forgotten password”.`,
            )}
          </p>
        </div>
      )}
    </section>
  );
}
