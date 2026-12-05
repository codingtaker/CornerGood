"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "@/components/lang-provider";

type T = ReturnType<typeof useT>;

function networkError(t: T) {
  return t(
    "Connexion impossible. Vérifiez votre réseau et réessayez.",
    "Cannot connect. Check your network and try again.",
  );
}

/**
 * Names a moderator by phone number (ADR-076). The person signed up first,
 * with their own password; the role applies at once, without a new sign-in.
 * The confirmation stays while the person is in `moderatorIds`.
 */
export function PromoteForm({ moderatorIds }: { moderatorIds: string[] }) {
  const t = useT();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    setDone(null);
    try {
      const response = await fetch("/api/v1/admin/team/moderators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        member?: { id: string; fullName: string };
        message?: string;
        fields?: { phone?: string };
      };
      if (response.ok && body.member) {
        setDone({
          id: body.member.id,
          text: t(
            `${body.member.fullName} est maintenant modérateur.`,
            `${body.member.fullName} is now a moderator.`,
          ),
        });
        setPhone("");
        router.refresh();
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
      setMessage(networkError(t));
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
      <label className="flex flex-col gap-1">
        <span className="font-medium">
          {t("Numéro de la personne", "The person's number")}
        </span>
        <input
          type="tel"
          inputMode="tel"
          placeholder="90 12 34 56"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className="field"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="btn-primary self-start"
      >
        {pending
          ? t("Patientez…", "Please wait…")
          : t("Nommer modérateur", "Make moderator")}
      </button>
      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      {done && moderatorIds.includes(done.id) && (
        <p role="status" className="notice-success">
          {done.text}
        </p>
      )}
    </form>
  );
}

/** Takes the role back, after a confirmation: the account and listings stay. */
export function RemoveModerator({ id, name }: { id: string; name: string }) {
  const t = useT();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/admin/team/moderators/${id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        router.refresh();
        return;
      }
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      setMessage(
        body.message ??
          t(
            "Une erreur est survenue. Réessayez.",
            "Something went wrong. Try again.",
          ),
      );
    } catch {
      setMessage(networkError(t));
    }
    setPending(false);
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      {confirming ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={remove}
            disabled={pending}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-danger px-4 text-[0.9375rem] font-medium text-danger disabled:opacity-60"
          >
            {pending
              ? t("Patientez…", "Please wait…")
              : t(`Retirer le rôle à ${name}`, `Remove ${name}'s role`)}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={pending}
            className="btn-secondary"
          >
            {t("Annuler", "Cancel")}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="btn-secondary"
        >
          {t("Retirer", "Remove")}
        </button>
      )}
      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
    </div>
  );
}
