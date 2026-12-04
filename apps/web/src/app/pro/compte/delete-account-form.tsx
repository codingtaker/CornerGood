"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "@/components/lang-provider";
import { PasswordInput } from "@/components/password-input";

/** Asks for the password, then a clear confirmation, before deleting. */
export function DeleteAccountForm() {
  const router = useRouter();
  const t = useT();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (data.get("confirm") !== "on") {
      setMessage(
        t(
          "Cochez la case pour confirmer la suppression.",
          "Tick the box to confirm the deletion.",
        ),
      );
      return;
    }
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/v1/auth/me", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: data.get("password") }),
      });
      if (response.ok) {
        router.replace("/compte-supprime");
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
      <label className="flex flex-col gap-1">
        <span className="font-medium">
          {t("Votre mot de passe", "Your password")}
        </span>
        <PasswordInput
          name="password"
          autoComplete="current-password"
          required
        />
      </label>
      <label className="flex items-start gap-2">
        <input name="confirm" type="checkbox" className="mt-1" />
        <span>
          {t(
            "Je comprends que la suppression de mon compte est définitive.",
            "I understand that deleting my account is final.",
          )}
        </span>
      </label>
      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-2xl bg-danger px-4 py-3 font-semibold text-on-danger disabled:opacity-60"
      >
        {pending
          ? t("Patientez…", "Please wait…")
          : t(
              "Supprimer définitivement mon compte",
              "Delete my account for good",
            )}
      </button>
    </form>
  );
}
