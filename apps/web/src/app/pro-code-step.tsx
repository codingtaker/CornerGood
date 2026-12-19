"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";

export type ProChannel = "WHATSAPP" | "SMS";
export type ProChannels = Record<ProChannel, string | null>;

interface ApiAnswer {
  message?: string;
  code?: string;
}

interface ProCodeStepProps {
  /** The masked number for each way offered; null when not offered. */
  channels: ProChannels;
  /** Page to open once signed in. */
  next: string;
  /** The 10 minutes are over: back to the number and password. */
  onExpired: (message: string) => void;
}

/**
 * The second step of a professional's sign-in on a new device (ADR-121):
 * the code is received by WhatsApp or SMS, as the person chooses. When
 * WhatsApp fails, the SMS is offered at once. Once the code is right, this
 * device asks for none again for 30 days.
 */
export function ProCodeStep({ channels, next, onExpired }: ProCodeStepProps) {
  const t = useT();
  const router = useRouter();
  const id = useId();
  const [channel, setChannel] = useState<ProChannel | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const failed = t(
    "Une erreur est survenue. Réessayez.",
    "Something went wrong. Try again.",
  );
  const offered = (["WHATSAPP", "SMS"] as const).filter((c) => channels[c]);

  async function call(
    path: "code" | "verify",
    body: unknown,
  ): Promise<{ ok: boolean; body: ApiAnswer } | null> {
    setPending(true);
    setMessage(null);
    setInfo(null);
    try {
      const response = await fetch(`/api/v1/auth/login/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const answer = (await response.json().catch(() => ({}))) as ApiAnswer;
      setPending(false);
      if (answer.code === "PRO_STEP_EXPIRED") {
        onExpired(answer.message ?? failed);
        return null;
      }
      return { ok: response.ok, body: answer };
    } catch {
      setPending(false);
      setMessage(
        t(
          "Connexion impossible. Vérifiez votre réseau et réessayez.",
          "Cannot connect. Check your network and try again.",
        ),
      );
      return null;
    }
  }

  async function askCode(way: ProChannel) {
    const result = await call("code", { channel: way });
    if (!result) return;
    if (result.ok) {
      setChannel(way);
      setInfo(result.body.message ?? null);
    } else {
      // WhatsApp failed: the choice stays on screen, the SMS just below.
      setChannel(null);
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
  const warning = (
    <p className="text-sm text-muted">
      {t(
        "CornerGood ne vous demandera jamais ce code, ni par téléphone, ni par message.",
        "CornerGood will never ask you for this code, neither by phone nor by message.",
      )}
    </p>
  );

  if (!channel) {
    return (
      <div className="card flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-brown">
            {t("Recevoir un code", "Get a code")}
          </h2>
          <p className="text-sm text-muted">
            {t(
              "C’est la première fois que vous vous connectez sur cet appareil. Un code confirme que c’est bien vous ; il ne sera plus demandé ici pendant 30 jours.",
              "This is the first time you sign in on this device. A code confirms it is you; it will not be asked here again for 30 days.",
            )}
          </p>
        </div>
        {offered.map((way) => (
          <button
            key={way}
            type="button"
            disabled={pending}
            onClick={() => askCode(way)}
            className="flex items-center gap-3 rounded-2xl border border-accent px-4 py-3 text-left disabled:opacity-60"
          >
            <span
              aria-hidden="true"
              className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
                way === "WHATSAPP" ? "bg-ok-bg text-ok" : "bg-cream text-accent"
              }`}
            >
              <Icon name={way === "WHATSAPP" ? "whatsapp" : "phone"} />
            </span>
            <span className="flex flex-col">
              <span className="font-semibold text-accent">
                {way === "WHATSAPP"
                  ? t("Par WhatsApp", "By WhatsApp")
                  : t("Par SMS", "By SMS")}
              </span>
              <span className="text-sm text-muted">{channels[way]}</span>
            </span>
          </button>
        ))}
        {notices}
        {warning}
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
          {channel === "WHATSAPP"
            ? t("Code reçu sur WhatsApp", "Code received on WhatsApp")
            : t("Code reçu par SMS", "Code received by SMS")}
        </label>
        <input
          id={`${id}-code`}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder={t("6 chiffres", "6 digits")}
          required
          className="field text-center text-2xl tracking-[0.3em]"
        />
      </div>
      {warning}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending
          ? t("Patientez…", "Please wait…")
          : t("Se connecter", "Sign in")}
      </button>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => askCode(channel)}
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
              setChannel(null);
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
