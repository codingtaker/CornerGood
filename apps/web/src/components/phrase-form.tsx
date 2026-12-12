"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { useT, useUi } from "@/components/lang-provider";
import { PasswordInput } from "@/components/password-input";

/** Lengths checked again by the API (ADR-100). */
const MIN = 8;
const MAX = 60;

/**
 * The team member chooses the secret phrase that opens every security
 * message of CornerGood (ADR-100), confirmed by their password. The phrase is
 * never shown again: only the date it was saved. First time: the back-office
 * opens once it is saved.
 */
export function PhraseForm({
  setAt,
  first = false,
}: {
  setAt: string | null;
  first?: boolean;
}) {
  const t = useT();
  const ui = useUi();
  const router = useRouter();
  const id = useId();
  const [phrase, setPhrase] = useState("");
  const [password, setPassword] = useState("");
  const [savedAt, setSavedAt] = useState(setAt);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setErrors({});
    setDone(false);
    const length = Array.from(phrase.trim().replace(/\s+/g, " ")).length;
    if (length < MIN || length > MAX) {
      setErrors({
        phrase: t(
          `Écrivez une phrase de ${MIN} à ${MAX} caractères.`,
          `Write a phrase of ${MIN} to ${MAX} characters.`,
        ),
      });
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/v1/auth/me/security-phrase", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phrase, password }),
      });
      if (response.ok) {
        setPhrase("");
        setPassword("");
        if (first) {
          router.replace("/admin");
          router.refresh();
          return;
        }
        setSavedAt(new Date().toISOString());
        setDone(true);
        setPending(false);
        return;
      }
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
        field?: string;
        fields?: Record<string, string>;
      };
      if (body.field && body.message) {
        setErrors({ [body.field]: body.message });
      } else {
        setErrors(body.fields ?? {});
        setMessage(
          body.fields
            ? null
            : (body.message ??
                t(
                  "Une erreur est survenue. Réessayez.",
                  "Something went wrong. Try again.",
                )),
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

  const error = (name: string) =>
    errors[name] ? (
      <span className="text-sm text-danger">{errors[name]}</span>
    ) : null;

  return (
    <form
      method="post"
      onSubmit={submit}
      className="flex flex-col gap-4"
      noValidate
    >
      <div className="flex flex-col gap-2 text-sm">
        <p>
          {t(
            "Elle ouvrira chaque message de sécurité de CornerGood : code de connexion, alerte, nouvelle connexion. Un message sans elle ne vient pas de nous.",
            "It will open every security message from CornerGood: sign-in code, alert, new sign-in. A message without it does not come from us.",
          )}
        </p>
        <p className="font-medium text-brown">
          {t(
            "CornerGood ne vous demandera jamais de code, de mot de passe ou de clé, ni par téléphone, ni par message.",
            "CornerGood will never ask you for a code, a password or a key, neither by phone nor by message.",
          )}
        </p>
      </div>
      {savedAt && (
        <p className="text-sm text-muted">
          {t("Phrase enregistrée le ", "Phrase saved on ")}
          {new Date(savedAt).toLocaleDateString(
            ui.lang === "en" ? "en-GB" : "fr-FR",
            { day: "numeric", month: "long", year: "numeric" },
          )}
          {t(". Vous pouvez la changer :", ". You can change it:")}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-phrase`} className="font-medium">
          {savedAt
            ? t("Nouvelle phrase secrète", "New secret phrase")
            : t("Votre phrase secrète", "Your secret phrase")}
        </label>
        <input
          id={`${id}-phrase`}
          aria-describedby={`${id}-hint`}
          value={phrase}
          onChange={(event) => setPhrase(event.target.value)}
          maxLength={MAX + 20}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={t(
            "Ex. : Bonjour, gardien du marché",
            "E.g. Hello, keeper of the market",
          )}
          className="field"
        />
        <span id={`${id}-hint`} className="text-sm text-muted">
          {t(
            `De ${MIN} à ${MAX} caractères, facile à reconnaître pour vous seul. Pas votre mot de passe.`,
            `${MIN} to ${MAX} characters, easy for you alone to recognise. Not your password.`,
          )}
        </span>
        {error("phrase")}
      </div>
      <label className="flex flex-col gap-1">
        <span className="font-medium">
          {t("Votre mot de passe", "Your password")}
        </span>
        <PasswordInput
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
        />
        {error("password")}
      </label>
      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      {done && (
        <p role="status" className="notice-success">
          {t("Phrase enregistrée.", "Phrase saved.")}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending
          ? t("Enregistrement…", "Saving…")
          : t("Enregistrer la phrase", "Save the phrase")}
      </button>
    </form>
  );
}
