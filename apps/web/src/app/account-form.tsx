"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { PasswordInput } from "@/components/password-input";
import { requestSmsCode } from "@/lib/sms-code";

type Field =
  "fullName" | "phone" | "email" | "password" | "code" | "acceptTerms";

interface AccountFormProps {
  mode: "register" | "login";
  /** Page to open once signed in (already checked by safeNextPath). */
  next: string;
}

const LABELS: Record<Exclude<Field, "acceptTerms">, [string, string]> = {
  fullName: ["Nom complet", "Full name"],
  phone: ["Numéro de téléphone", "Phone number"],
  email: ["E-mail (facultatif)", "Email (optional)"],
  password: ["Mot de passe", "Password"],
  code: ["Code reçu par SMS", "Code received by SMS"],
};

/**
 * Sign-up and sign-in form; both post to the API through /api/v1. When a
 * number is blocked after too many failures, the sign-in form offers a code
 * by SMS: with it, the owner of the number gets in without waiting.
 */
export function AccountForm({ mode, next }: AccountFormProps) {
  const router = useRouter();
  const t = useT();
  const form = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<Field, string>>
  >({});
  const [pending, setPending] = useState(false);
  /** "offer": blocked, a code may be sent; "code": a code was sent. */
  const [unlock, setUnlock] = useState<"none" | "offer" | "code">("none");

  const fields: Exclude<Field, "acceptTerms">[] =
    mode === "register"
      ? ["fullName", "phone", "email", "password"]
      : unlock === "code"
        ? ["phone", "password", "code"]
        : ["phone", "password"];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    setInfo(null);
    setFieldErrors({});

    const data: Record<string, unknown> = Object.fromEntries(
      new FormData(event.currentTarget),
    );
    // A ticked box sends "on"; the API wants an explicit true (ADR-031).
    if (mode === "register") data.acceptTerms = data.acceptTerms === "on";
    try {
      const response = await fetch(`/api/v1/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (response.ok) {
        router.replace(next);
        router.refresh();
        return;
      }
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
        field?: Field;
        fields?: Partial<Record<Field, string>>;
        unlockBySms?: boolean;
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
      if (body.unlockBySms && unlock === "none") setUnlock("offer");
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

  async function sendUnlockCode() {
    const phone = String(
      new FormData(form.current ?? undefined).get("phone") ?? "",
    );
    setPending(true);
    const result = await requestSmsCode(phone, "LOGIN_UNLOCK", t);
    setPending(false);
    if (result.ok) {
      setMessage(null);
      setInfo(result.message);
      setUnlock("code");
    } else {
      setMessage(result.message);
    }
  }

  return (
    <form
      method="post"
      ref={form}
      onSubmit={submit}
      className="card flex flex-col gap-4"
      noValidate
    >
      {fields.map((field) =>
        field === "password" && mode === "login" ? (
          // « Mot de passe oublié ? » beside the label, where one looks when
          // stuck (ADR-116); a link cannot sit inside a label.
          <div key={field} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="login-password" className="font-medium">
                {t(...LABELS.password)}
              </label>
              <Link
                href="/mot-de-passe-oublie"
                className="text-sm font-semibold text-accent"
              >
                {t("Mot de passe oublié ?", "Forgotten password?")}
              </Link>
            </div>
            <span className="relative block">
              <Icon
                name="lock"
                size={18}
                className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-accent"
              />
              <PasswordInput
                id="login-password"
                name="password"
                autoComplete="current-password"
                required
                aria-invalid={fieldErrors.password ? true : undefined}
                className="field pl-11"
              />
            </span>
            {fieldErrors.password && (
              <span className="text-sm text-danger">
                {fieldErrors.password}
              </span>
            )}
          </div>
        ) : field === "phone" && mode === "login" ? (
          <div key={field} className="flex flex-col gap-1">
            <label htmlFor="login-phone" className="font-medium">
              {t(...LABELS.phone)}
            </label>
            {/*
              A Togolese number of 8 digits: « +228 » is only shown, outside
              the label; the number sent is what is typed (ADR-116).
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
                id="login-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                placeholder="90 12 34 56"
                autoComplete="tel"
                required
                aria-invalid={fieldErrors.phone ? true : undefined}
                className="field pl-24"
              />
            </span>
            {fieldErrors.phone && (
              <span className="text-sm text-danger">{fieldErrors.phone}</span>
            )}
          </div>
        ) : (
          <label key={field} className="flex flex-col gap-1">
            <span className="font-medium">{t(...LABELS[field])}</span>
            {field === "password" ? (
              <PasswordInput
                name="password"
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                required
                aria-invalid={fieldErrors.password ? true : undefined}
              />
            ) : (
              <input
                name={field}
                type={
                  field === "phone"
                    ? "tel"
                    : field === "email"
                      ? "email"
                      : "text"
                }
                inputMode={
                  field === "phone"
                    ? "tel"
                    : field === "code"
                      ? "numeric"
                      : undefined
                }
                placeholder={
                  field === "phone"
                    ? "90 12 34 56"
                    : field === "code"
                      ? t("6 chiffres", "6 digits")
                      : undefined
                }
                autoComplete={
                  field === "fullName"
                    ? "name"
                    : field === "phone"
                      ? "tel"
                      : field === "code"
                        ? "one-time-code"
                        : "email"
                }
                required={field !== "email"}
                aria-invalid={fieldErrors[field] ? true : undefined}
                className="field"
              />
            )}
            {fieldErrors[field] && (
              <span className="text-sm text-danger">{fieldErrors[field]}</span>
            )}
            {field === "password" && mode === "register" && (
              <span className="text-sm text-muted">
                {t("8 caractères au moins.", "At least 8 characters.")}
              </span>
            )}
          </label>
        ),
      )}

      {mode === "register" && (
        <div className="flex flex-col gap-1">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              name="acceptTerms"
              required
              aria-invalid={fieldErrors.acceptTerms ? true : undefined}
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
          {/* A new tab: the form keeps what was typed. */}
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
              {t(
                "Lire la politique de confidentialité",
                "Read the privacy policy",
              )}
            </Link>
          </p>
          {fieldErrors.acceptTerms && (
            <span className="pl-9 text-sm text-danger">
              {fieldErrors.acceptTerms}
            </span>
          )}
        </div>
      )}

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

      {unlock === "offer" && (
        <button
          type="button"
          onClick={sendUnlockCode}
          disabled={pending}
          className="rounded-2xl border border-accent px-4 py-3 font-semibold text-accent disabled:opacity-60"
        >
          {t(
            "Recevoir un code par SMS pour me connecter",
            "Get a code by SMS to sign in",
          )}
        </button>
      )}

      <button type="submit" disabled={pending} className="btn-primary">
        {pending
          ? t("Patientez…", "Please wait…")
          : mode === "register"
            ? t("Créer mon compte", "Create my account")
            : t("Se connecter", "Sign in")}
      </button>
    </form>
  );
}
