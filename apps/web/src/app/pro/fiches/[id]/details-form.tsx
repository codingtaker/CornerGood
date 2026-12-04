"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import type { Category, OwnListing } from "@/lib/listings";
import {
  LINK_FIELDS,
  LINK_KINDS,
  presentLinks,
  type ListingLinks,
} from "@/lib/links";
import { CategoryField } from "@/components/category-field";
import { Icon } from "@/components/icon";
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
            links: Object.fromEntries(
              LINK_KINDS.map((kind) => [kind, text(`links.${kind}`)]),
            ),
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
      <LinksFields links={listing.links} error={error} />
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

/**
 * The website and social networks, all optional: folded away until opened,
 * open when one is already filled in or wrong.
 */
function LinksFields({
  links,
  error,
}: {
  links: ListingLinks | null;
  error: (name: string) => ReactNode;
}) {
  const filled = presentLinks(links).length;
  const wrong = LINK_KINDS.some((kind) => error(`links.${kind}`) !== null);
  return (
    <details
      open={filled > 0 || wrong || undefined}
      className="group rounded-xl border border-line"
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3 [&::-webkit-details-marker]:hidden">
        <Icon name="globe" size={20} className="shrink-0 text-accent" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">Site web et réseaux sociaux</span>
          <span className="text-sm text-muted">
            {filled > 0
              ? `${filled} lien${filled > 1 ? "s" : ""} · facultatif`
              : "Facultatif · Facebook, Instagram, TikTok…"}
          </span>
        </span>
        <Icon
          name="chevronDown"
          size={20}
          className="shrink-0 text-muted transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-3 border-t border-line p-3">
        <p className="text-sm text-muted">
          Collez l&apos;adresse de la page, ou seulement le nom du compte.
          Laissez vide ce que vous n&apos;avez pas.
        </p>
        {LINK_KINDS.map((kind) => (
          <label key={kind} className="flex flex-col gap-1">
            <span className="flex items-center gap-2 font-medium">
              <Icon name={LINK_FIELDS[kind].icon} size={18} />
              {LINK_FIELDS[kind].label}
            </span>
            <input
              name={`links.${kind}`}
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              defaultValue={links?.[kind] ?? ""}
              placeholder={LINK_FIELDS[kind].placeholder}
              maxLength={300}
              className={field}
            />
            {error(`links.${kind}`)}
          </label>
        ))}
      </div>
    </details>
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
