"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { PasswordInput } from "@/components/password-input";
import { requestSmsCode } from "@/lib/sms-code";

type Field = "phone" | "code" | "password";

const inputClass = "field";

/** The shortest password the API takes. */
const MIN_PASSWORD = 8;

/** Where one is in the two steps, with a small bar (ADR-118). */
function StepHeader({ step, title }: { step: 1 | 2; title: string }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-accent">
        {t(`Étape ${step} sur 2`, `Step ${step} of 2`)} · {title}
      </p>
      <div aria-hidden="true" className="flex gap-1.5">
        <span className="h-1.5 flex-1 rounded-full bg-accent" />
        <span
          className={`h-1.5 flex-1 rounded-full ${step === 2 ? "bg-accent" : "bg-line"}`}
        />
      </div>
    </div>
  );
}

/** The number as it will be read: +228 in front unless already typed. */
function shownNumber(phone: string): string {
  const typed = phone.trim();
  return typed.startsWith("+") ? typed : `+228 ${typed}`;
}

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
  const [passwordLength, setPasswordLength] = useState(0);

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
        <StepHeader step={1} title={t("Votre numéro", "Your number")} />
        <div className="flex flex-col gap-1">
          <label htmlFor="reset-phone" className="font-medium">
            {t("Numéro de téléphone", "Phone number")}
          </label>
          {/*
            As on the sign-in page: « +228 » is only shown, hidden from the
            label; the number sent is what is typed (ADR-118).
          */}
          <span className="relative block">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center gap-2 text-accent"
            >
              <Icon name="phone" size={18} />
              <span className="font-medium text-brown">+228</span>
              <span className="h-5 w-px bg-line" />
            </span>
            <input
              id="reset-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="90 12 34 56"
              required
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className={`${inputClass} pl-24`}
            />
          </span>
        </div>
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
      <StepHeader step={2} title={t("Nouveau mot de passe", "New password")} />
      <div className="flex items-center gap-2 rounded-xl bg-cream px-3 py-2 text-brown">
        <Icon name="phone" size={18} className="shrink-0 text-accent" />
        <p className="flex-1 font-medium">
          <span className="sr-only">{t("Numéro :", "Number:")} </span>
          {shownNumber(phone)}
        </p>
        <button
          type="button"
          onClick={() => {
            setStep("phone");
            setInfo(null);
          }}
          className="min-h-11 px-1 font-semibold text-accent"
        >
          {t("Changer", "Change")}
        </button>
      </div>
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
          // Large and spaced, to copy it from the SMS without a slip (ADR-118).
          className={`${inputClass} text-center text-2xl font-semibold tracking-[0.4em] placeholder:text-base placeholder:font-normal placeholder:tracking-normal`}
        />
        {fieldErrors.code && (
          <span className="text-sm text-danger">{fieldErrors.code}</span>
        )}
      </label>
      <div className="flex flex-col gap-1">
        <label htmlFor="reset-password" className="font-medium">
          {t("Nouveau mot de passe", "New password")}
        </label>
        <span className="relative block">
          <Icon
            name="lock"
            size={18}
            className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-accent"
          />
          <PasswordInput
            id="reset-password"
            name="password"
            autoComplete="new-password"
            required
            aria-invalid={fieldErrors.password ? true : undefined}
            aria-describedby="reset-password-length"
            onChange={(event) => setPasswordLength(event.target.value.length)}
            className={`${inputClass} pl-11`}
          />
        </span>
        {fieldErrors.password ? (
          <span id="reset-password-length" className="text-sm text-danger">
            {fieldErrors.password}
          </span>
        ) : (
          // Counted while typing, as on the sign-up page (ADR-118).
          <span
            id="reset-password-length"
            className={`flex items-center gap-1.5 text-sm ${
              passwordLength >= MIN_PASSWORD
                ? "font-medium text-ok"
                : "text-muted"
            }`}
          >
            {passwordLength >= MIN_PASSWORD && (
              <Icon name="checkCircle" size={16} />
            )}
            {t("8 caractères au moins", "At least 8 characters")}
            {passwordLength < MIN_PASSWORD && (
              <span aria-hidden="true">
                ({passwordLength} / {MIN_PASSWORD})
              </span>
            )}
          </span>
        )}
      </div>
      {alerts}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending
          ? t("Patientez…", "Please wait…")
          : t("Changer mon mot de passe", "Change my password")}
      </button>
    </form>
  );
}
