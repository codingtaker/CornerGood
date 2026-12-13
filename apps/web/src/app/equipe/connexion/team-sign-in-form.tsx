"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { useT } from "@/components/lang-provider";
import { PasswordInput } from "@/components/password-input";

type Channel = "EMAIL" | "SMS";
type Channels = Record<Channel, string | null>;
type Stage =
  | { name: "elements" }
  | { name: "channel"; channels: Channels }
  | { name: "code"; channels: Channels; channel: Channel };

interface ApiAnswer {
  message?: string;
  code?: string;
  field?: string;
  channels?: Channels;
}

/**
 * The sign-in of the team in four elements (ADR-101): e-mail, phone and
 * password, then a code received by e-mail or SMS, which opens the session.
 * Each answer of the API is read as it comes; nothing is kept but the step
 * cookie, which only the API reads.
 */
export function TeamSignInForm({ next }: { next: string }) {
  const t = useT();
  const router = useRouter();
  const id = useId();
  const [stage, setStage] = useState<Stage>({ name: "elements" });
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const failed = t(
    "Une erreur est survenue. Réessayez.",
    "Something went wrong. Try again.",
  );
  const offline = t(
    "Connexion impossible. Vérifiez votre réseau et réessayez.",
    "Cannot connect. Check your network and try again.",
  );

  async function call(
    path: string,
    body: unknown,
  ): Promise<{ ok: boolean; body: ApiAnswer } | null> {
    setPending(true);
    setMessage(null);
    setInfo(null);
    try {
      const response = await fetch(`/api/v1/auth/team/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const answer = (await response.json().catch(() => ({}))) as ApiAnswer;
      setPending(false);
      // The 10 minutes are over: back to the start.
      if (answer.code === "TEAM_STEP_EXPIRED") {
        setStage({ name: "elements" });
        setMessage(answer.message ?? failed);
        return null;
      }
      return { ok: response.ok, body: answer };
    } catch {
      setPending(false);
      setMessage(offline);
      return null;
    }
  }

  async function sendElements(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const result = await call("login", data);
    if (!result) return;
    if (result.ok && result.body.channels) {
      setStage({ name: "channel", channels: result.body.channels });
    } else {
      setMessage(result.body.message ?? failed);
    }
  }

  async function askCode(channels: Channels, channel: Channel) {
    const result = await call("code", { channel });
    if (!result) return;
    if (result.ok) {
      setStage({ name: "code", channels, channel });
      setInfo(result.body.message ?? null);
    } else {
      setMessage(result.body.message ?? failed);
    }
  }

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    const result = await call("verify", { code: code.replace(/\D/g, "") });
    if (!result) return;
    if (result.ok) {
      router.replace(next);
      router.refresh();
      return;
    }
    setMessage(result.body.message ?? failed);
  }

  const notices = (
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

  if (stage.name === "elements") {
    return (
      <form
        method="post"
        onSubmit={sendElements}
        className="card flex flex-col gap-4"
        noValidate
      >
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t("E-mail", "Email")}</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            className="field"
          />
        </label>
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
            className="field"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t("Mot de passe", "Password")}</span>
          <PasswordInput
            name="password"
            autoComplete="current-password"
            required
          />
        </label>
        {notices}
        <button type="submit" disabled={pending} className="btn-primary">
          {pending
            ? t("Patientez…", "Please wait…")
            : t("Continuer", "Continue")}
        </button>
        <Link href="/mot-de-passe-oublie" className="text-accent underline">
          {t("Mot de passe oublié ?", "Forgotten password?")}
        </Link>
      </form>
    );
  }

  const golden = (
    <p className="text-sm font-medium text-brown">
      {t(
        "Le message commencera par votre phrase secrète. CornerGood ne vous demandera jamais ce code, ni par téléphone, ni par message.",
        "The message will start with your secret phrase. CornerGood will never ask you for this code, neither by phone nor by message.",
      )}
    </p>
  );
  const { channels } = stage;
  const offered = (["EMAIL", "SMS"] as const).filter((c) => channels[c]);

  if (stage.name === "channel") {
    return (
      <div className="card flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-brown">
          {t("Recevoir un code", "Get a code")}
        </h2>
        {golden}
        {offered.map((channel) => (
          <button
            key={channel}
            type="button"
            disabled={pending}
            onClick={() => askCode(channels, channel)}
            className="flex flex-col items-start rounded-2xl border border-accent px-4 py-3 text-left disabled:opacity-60"
          >
            <span className="font-semibold text-accent">
              {channel === "EMAIL"
                ? t("Par e-mail", "By email")
                : t("Par SMS", "By SMS")}
            </span>
            <span className="text-sm text-muted">{channels[channel]}</span>
          </button>
        ))}
        {notices}
        {/* A code printed on the server (npm run admin:code), last resort. */}
        <button
          type="button"
          onClick={() =>
            setStage({ name: "code", channels, channel: offered[0] ?? "SMS" })
          }
          className="self-start text-sm text-muted underline"
        >
          {t("J'ai déjà un code", "I already have a code")}
        </button>
      </div>
    );
  }

  return (
    <form
      method="post"
      onSubmit={sendCode}
      className="card flex flex-col gap-4"
      noValidate
    >
      {notices}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-code`} className="font-medium">
          {stage.channel === "EMAIL"
            ? t("Code reçu par e-mail", "Code received by email")
            : t("Code reçu par SMS", "Code received by SMS")}
        </label>
        <input
          id={`${id}-code`}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder={t("6 chiffres", "6 digits")}
          required
          className="field"
        />
      </div>
      {golden}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending
          ? t("Patientez…", "Please wait…")
          : t("Se connecter", "Sign in")}
      </button>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => askCode(channels, stage.channel)}
          className="text-accent underline disabled:opacity-60"
        >
          {t("Renvoyer un code", "Send a new code")}
        </button>
        {offered.length > 1 && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setMessage(null);
              setInfo(null);
              setStage({ name: "channel", channels });
            }}
            className="text-accent underline disabled:opacity-60"
          >
            {t("Choisir un autre moyen", "Choose another way")}
          </button>
        )}
      </div>
    </form>
  );
}
