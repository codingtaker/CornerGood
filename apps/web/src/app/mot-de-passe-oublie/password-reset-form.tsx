"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "@/components/lang-provider";
import { PasswordInput } from "@/components/password-input";
import { requestSmsCode } from "@/lib/sms-code";

type Field = "phone" | "code" | "password";

const inputClass = "field";

/** Step 1: the number receives a code. Step 2: code and new password. */
export function PasswordResetForm() {
  const router = useRouter();
  const t = useT();
  const [step, setStep] = useState<"phone" | "reset">("phone");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<Field, string>>
  >({});
  const [pending, setPending] = useState(false);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const result = await requestSmsCode(phone, "PASSWORD_RESET", t);
    setPending(false);
    if (result.ok) {
      setInfo(result.message);
      setStep("reset");
    } else {
      setMessage(result.message);
    }
  }

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    setFieldErrors({});
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch("/api/v1/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, phone }),
      });
      if (response.ok) {
        const done = (await response.json().catch(() => ({}))) as {
          user?: unknown;
        };
        // No session for a team member, who signs in with a code (ADR-101);
        // nothing here says which page, nor that the account is the team's.
        if (!done.user) {
          setPending(false);
          setInfo(
            t(
              "Votre mot de passe est changé. Vous pouvez vous connecter.",
              "Your password is changed. You can sign in.",
            ),
          );
          return;
        }
        router.replace("/pro");
        router.refresh();
        return;
      }
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
        field?: Field;
        fields?: Partial<Record<Field, string>>;
      };
      setMessage(
        body.message ??
          t(
            "Une erreur est survenue. Réessayez.",
            "Something went wrong. Try again.",
          ),
      );
      if (body.fields) setFieldErrors(body.fields);
      else if (body.field && body.message)
        setFieldErrors({ [body.field]: body.message });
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

  const alerts = (
    <>
      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      {info && (
        <p role="status" className="notice-success">
          {info}
        </p>
      )}
    </>
  );

  if (step === "phone") {
    return (
      <form
        method="post"
        onSubmit={sendCode}
        className="card flex flex-col gap-4"
        noValidate
      >
        <label className="flex flex-col gap-1">
          <span className="font-medium">
            {t("Numéro de téléphone", "Phone number")}
          </span>
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="90 12 34 56"
            required
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className={inputClass}
          />
        </label>
        {alerts}
        <button type="submit" disabled={pending} className="btn-primary">
          {pending
            ? t("Patientez…", "Please wait…")
            : t("Recevoir un code par SMS", "Get a code by SMS")}
        </button>
        <button
          type="button"
          onClick={() => {
            if (phone.trim() === "") {
              setMessage(
                t(
                  "Indiquez d'abord votre numéro de téléphone.",
                  "Enter your phone number first.",
                ),
              );
              return;
            }
            setMessage(null);
            setInfo(null);
            setStep("reset");
          }}
          className="text-accent underline"
        >
          {t("J'ai déjà un code", "I already have a code")}
        </button>
        <p className="text-sm text-muted">
          {t(
            "Pas de SMS ? Appelez l'équipe CornerGood : après avoir vérifié qui vous êtes, elle vous donne un code.",
            "No SMS? Call the CornerGood team: once they have checked who you are, they give you a code.",
          )}
        </p>
      </form>
    );
  }

  return (
    <form
      method="post"
      onSubmit={reset}
      className="card flex flex-col gap-4"
      noValidate
    >
      <p>
        {t("Numéro :", "Number:")} <strong>{phone}</strong>{" "}
        <button
          type="button"
          onClick={() => {
            setStep("phone");
            setInfo(null);
          }}
          className="text-accent underline"
        >
          {t("Changer", "Change")}
        </button>
      </p>
      <label className="flex flex-col gap-1">
        <span className="font-medium">
          {t(
            "Code reçu par SMS ou donné par l'équipe",
            "Code received by SMS or given by the team",
          )}
        </span>
        <input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder={t("6 chiffres", "6 digits")}
          required
          aria-invalid={fieldErrors.code ? true : undefined}
          className={inputClass}
        />
        {fieldErrors.code && (
          <span className="text-sm text-danger">{fieldErrors.code}</span>
        )}
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">
          {t("Nouveau mot de passe", "New password")}
        </span>
        <PasswordInput
          name="password"
          autoComplete="new-password"
          required
          aria-invalid={fieldErrors.password ? true : undefined}
          className={inputClass}
        />
        {fieldErrors.password ? (
          <span className="text-sm text-danger">{fieldErrors.password}</span>
        ) : (
          <span className="text-sm text-muted">
            {t("8 caractères au moins.", "At least 8 characters.")}
          </span>
        )}
      </label>
      {alerts}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending
          ? t("Patientez…", "Please wait…")
          : t("Changer mon mot de passe", "Change my password")}
      </button>
    </form>
  );
}
