"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Category, OwnListing } from "@/lib/listings";
import { CategoryField } from "@/components/category-field";
import { HoursEditor, hoursState, openingHours } from "./hours-editor";

const field = "field";

/**
 * Completes one's own draft and sends it for validation (S4). Sending saves
 * first, so what is on the screen is what gets reviewed.
 */
export function DetailsForm({
  listing,
  categories,
  published = false,
}: {
  listing: OwnListing;
  categories: Category[];
  /** A published listing: the change waits for the administrator. */
  published?: boolean;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState<"save" | "send" | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [hours, setHours] = useState(() => hoursState(listing.openingHours));
  const url = `/api/v1/pro/listings/${listing.id}`;

  /** True when the API accepted; otherwise shows why. */
  async function call(path: string, init: RequestInit): Promise<boolean> {
    const response = await fetch(path, init);
    if (response.ok) return true;
    const body = (await response.json().catch(() => ({}))) as {
      message?: string;
      fields?: Record<string, string>;
    };
    setMessage(body.message ?? "Une erreur est survenue. Réessayez.");
    setErrors(body.fields ?? {});
    return false;
  }

  async function run(action: "save" | "send") {
    if (!form.current) return;
    const data = new FormData(form.current);
    const text = (name: string) => String(data.get(name) ?? "");
    setPending(action);
    setErrors({});
    setMessage(null);
    setSaved(false);
    try {
      const done =
        (await call(url, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            categoryId: text("categoryId"),
            name: text("name"),
            description: text("description"),
            phone: text("phone"),
            whatsapp: text("whatsapp"),
            email: text("email"),
            openingHours: openingHours(hours),
          }),
        })) &&
        (action === "save" ||
          (await call(`${url}/submit`, { method: "POST" })));
      if (done && action === "save") setSaved(true);
      // The status may have changed even when sending was refused.
      router.refresh();
    } catch {
      setMessage("Connexion impossible. Vérifiez votre réseau et réessayez.");
    }
    setPending(null);
  }

  const error = (name: string) =>
    errors[name] ? (
      <span className="text-sm text-danger">{errors[name]}</span>
    ) : null;

  return (
    <form
      method="post"
      ref={form}
      onSubmit={(event) => {
        event.preventDefault();
        void run("save");
      }}
      onChange={() => setSaved(false)}
      className="flex flex-col gap-4"
      noValidate
    >
      <h2 className="text-lg font-semibold">Informations</h2>
      <label className="flex flex-col gap-1">
        <span className="font-medium">Nom</span>
        <input
          name="name"
          defaultValue={listing.name}
          maxLength={120}
          className={field}
        />
        {error("name")}
      </label>
      <CategoryField
        name="categoryId"
        categories={categories}
        defaultValue={listing.category.id}
        error={error("categoryId")}
      />
      <label className="flex flex-col gap-1">
        <span className="font-medium">Description</span>
        <textarea
          name="description"
          defaultValue={listing.description ?? ""}
          rows={4}
          maxLength={2000}
          className={field}
        />
        {error("description")}
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1">
          <span className="font-medium">Téléphone</span>
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            defaultValue={listing.phone ?? ""}
            placeholder="90 12 34 56"
            className={field}
          />
          {error("phone")}
        </label>
        <label className="flex min-w-0 flex-col gap-1">
          <span className="font-medium">WhatsApp</span>
          <input
            name="whatsapp"
            type="tel"
            inputMode="tel"
            defaultValue={listing.whatsapp ?? ""}
            className={field}
          />
          {error("whatsapp")}
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className="font-medium">E-mail (facultatif)</span>
        <input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          defaultValue={listing.email ?? ""}
          className={field}
        />
        {error("email")}
      </label>
      <div>
        <HoursEditor
          value={hours}
          onChange={(next) => {
            setHours(next);
            setSaved(false);
          }}
        />
        {error("openingHours")}
      </div>
      {error("location")}

      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      {saved && (
        <p role="status" className="notice-success">
          {published
            ? "Envoyé pour validation. Le public voit votre fiche actuelle en attendant."
            : "Modifications enregistrées."}
        </p>
      )}

      {published ? (
        <button
          type="submit"
          disabled={pending !== null}
          className="btn-primary"
        >
          {pending === "save" ? "Envoi…" : "Envoyer pour validation"}
        </button>
      ) : (
        <>
          <button
            type="submit"
            disabled={pending !== null}
            className="btn-secondary"
          >
            {pending === "save" ? "Enregistrement…" : "Enregistrer"}
          </button>
          <DraftSend pending={pending} onSend={() => void run("send")} />
        </>
      )}
    </form>
  );
}

/** Sending a draft for its first validation. */
function DraftSend({
  pending,
  onSend,
}: {
  pending: "save" | "send" | null;
  onSend: () => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={onSend}
        disabled={pending !== null}
        className="btn-primary"
      >
        {pending === "send" ? "Envoi…" : "Envoyer pour validation"}
      </button>
      <p className="text-sm text-muted">
        Après l&apos;envoi, la fiche et ses photos ne peuvent plus être
        modifiées jusqu&apos;à la décision.
      </p>
    </>
  );
}
