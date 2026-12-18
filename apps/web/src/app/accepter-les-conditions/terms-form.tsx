"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import { useT } from "@/components/lang-provider";

/**
 * The terms in brief (ADR-120), each point taken from the terms themselves
 * (sections 1, 3, 4 and 8 of /conditions); the full texts stay the ones
 * that count.
 */
const IN_BRIEF: { icon: IconName; text: [string, string] }[] = [
  {
    icon: "gift",
    text: [
      "CornerGood est gratuit, pour vous comme pour les visiteurs.",
      "CornerGood is free, for you as for visitors.",
    ],
  },
  {
    icon: "store",
    text: [
      "Vous ne présentez que des activités vraies, que vous exercez.",
      "You only present true activities that you carry out.",
    ],
  },
  {
    icon: "checkCircle",
    text: [
      "L'équipe vérifie chaque fiche avant sa mise en ligne.",
      "The team checks every listing before it goes online.",
    ],
  },
  {
    icon: "trash",
    text: [
      "Vous pouvez supprimer votre compte à tout moment.",
      "You can delete your account at any time.",
    ],
  },
];

/** The two full texts, as rows easy to tap (ADR-120). */
const FULL_TEXTS: { href: string; icon: IconName; label: [string, string] }[] =
  [
    {
      href: "/conditions",
      icon: "file",
      label: ["Conditions d'utilisation", "Terms of use"],
    },
    {
      href: "/confidentialite",
      icon: "lock",
      label: ["Politique de confidentialité", "Privacy policy"],
    },
  ];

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
      <section aria-labelledby="terms-in-brief" className="flex flex-col gap-3">
        <h2 id="terms-in-brief" className="font-semibold text-brown">
          {t("En bref", "In brief")}
        </h2>
        <ul className="flex flex-col gap-2.5">
          {IN_BRIEF.map((point) => (
            <li key={point.icon} className="flex items-start gap-2.5">
              <Icon
                name={point.icon}
                size={20}
                className="mt-0.5 shrink-0 text-accent"
              />
              <span>{t(...point.text)}</span>
            </li>
          ))}
        </ul>
      </section>

      <div id="terms-links" className="flex flex-col gap-2">
        <p className="text-sm text-muted">
          {t("À lire en entier :", "To read in full:")}
        </p>
        {FULL_TEXTS.map((text) => (
          <Link
            key={text.href}
            href={text.href}
            target="_blank"
            className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 font-medium text-brown hover:border-accent"
          >
            <Icon name={text.icon} size={20} className="shrink-0 text-accent" />
            <span className="flex-1">{t(...text.label)}</span>
            <Icon name="external" size={18} className="shrink-0 text-muted" />
            <span className="sr-only">
              {t("(s'ouvre dans un nouvel onglet)", "(opens in a new tab)")}
            </span>
          </Link>
        ))}
      </div>

      {/*
        A large box to tick, tinted once ticked: easy to tap on a phone, and
        one sees at once that it is done (ADR-120).
      */}
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-line p-3 has-checked:border-accent has-checked:bg-cream has-focus-visible:outline-2 has-focus-visible:outline-accent">
        <input
          type="checkbox"
          name="acceptTerms"
          required
          aria-describedby="terms-links"
          className="mt-0.5 h-6 w-6 shrink-0 accent-accent focus-visible:outline-none"
        />
        <span>
          {t(
            "J'accepte les conditions d'utilisation et la politique de confidentialité de CornerGood.",
            "I accept the CornerGood terms of use and privacy policy.",
          )}
        </span>
      </label>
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
