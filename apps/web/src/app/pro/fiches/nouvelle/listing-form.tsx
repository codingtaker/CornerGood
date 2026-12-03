"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import type {
  Category,
  Commune,
  EntityType,
  LocationType,
} from "@/lib/listings";
import { CategoryField } from "@/components/category-field";
import { Icon, type IconName } from "@/components/icon";
import { PositionCapture, type LocatedPosition } from "./position-capture";

interface ListingFormProps {
  communes: Commune[];
  categories: Category[];
}

const CHOICES: {
  type: LocationType;
  icon: IconName;
  title: string;
  text: string;
}[] = [
  {
    type: "FIXED",
    icon: "store",
    title: "Je suis devant mon activité",
    text: "Boutique, atelier, kiosque, étal",
  },
  {
    type: "HOME_BASED",
    icon: "home",
    title: "Je travaille à domicile",
    text: "Votre adresse reste cachée",
  },
  {
    type: "MOBILE",
    icon: "route",
    title: "Je me déplace chez mes clients",
    text: "Pas d'adresse fixe",
  },
];

const KINDS: { type: EntityType; title: string; text: string }[] = [
  { type: "BUSINESS", title: "Activité", text: "Commerce, artisan, service" },
  {
    type: "COMMUNITY",
    title: "Lieu communautaire",
    text: "École, santé, association",
  },
];

const field = "field";

/**
 * The listing form (S3): first where the activity happens, with the screen
 * "Je suis devant mon activité" for a fixed place, then what it is. It saves
 * a draft; publishing comes later, after moderation.
 */
export function ListingForm({ communes, categories }: ListingFormProps) {
  const router = useRouter();
  const [locationType, setLocationType] = useState<LocationType | null>(null);
  const [position, setPosition] = useState<LocatedPosition | null>(null);
  const [communeId, setCommuneId] = useState("");
  const [served, setServed] = useState<string[]>([]);
  const [entityType, setEntityType] = useState<EntityType>("BUSINESS");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function choose(type: LocationType) {
    setLocationType(type);
    setPosition(null);
    setCommuneId("");
    setServed([]);
    setErrors({});
    setMessage(null);
  }

  function positionChanged(located: LocatedPosition) {
    setPosition(located);
    // Proposed once, not imposed: the list stays editable (ADR-044), and
    // confirming the pin does not undo a choice made in it.
    if (
      located.proposedCommuneId &&
      located.proposedCommuneId !== position?.proposedCommuneId
    ) {
      setCommuneId(located.proposedCommuneId);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!locationType) return;
    // The pin is always checked on the map (ADR-041).
    if (position && !position.confirmed) {
      setMessage("Vérifiez les champs indiqués.");
      setErrors({
        "location.point":
          "Vérifiez l'épingle sur la carte, puis touchez « Oui, c'est ici ».",
      });
      return;
    }
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "");

    setPending(true);
    setErrors({});
    setMessage(null);
    try {
      const response = await fetch("/api/v1/pro/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType,
          categoryId: text("categoryId"),
          name: text("name"),
          description: text("description"),
          phone: text("phone"),
          whatsapp: text("whatsapp"),
          location: {
            type: locationType,
            communeId,
            point: position ? { lat: position.lat, lng: position.lng } : null,
            source: position?.source ?? null,
            accuracyM: position?.accuracyM ?? null,
            capturedAt: position?.capturedAt ?? null,
            addressHint: text("addressHint"),
            servedCommuneIds: locationType === "MOBILE" ? served : [],
          },
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        listing?: { id: string };
        message?: string;
        fields?: Record<string, string>;
      };
      if (response.ok && body.listing) {
        router.replace(`/pro/fiches/${body.listing.id}`);
        router.refresh();
        return;
      }
      setMessage(body.message ?? "Une erreur est survenue. Réessayez.");
      setErrors(body.fields ?? {});
    } catch {
      setMessage("Connexion impossible. Vérifiez votre réseau et réessayez.");
    }
    setPending(false);
  }

  if (!locationType) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="font-semibold">Où exercez-vous ?</h2>
        {CHOICES.map((choice) => (
          <button
            key={choice.type}
            type="button"
            onClick={() => choose(choice.type)}
            className="card flex items-center gap-3 p-3 text-left hover:border-accent"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cream text-accent">
              <Icon name={choice.icon} size={20} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium text-brown">{choice.title}</span>
              <span className="text-sm text-muted">{choice.text}</span>
            </span>
            <Icon name="arrowRight" size={18} />
          </button>
        ))}
      </div>
    );
  }

  const choice = CHOICES.find((c) => c.type === locationType);
  const error = (name: string) =>
    errors[name] ? (
      <span className="text-sm text-danger">{errors[name]}</span>
    ) : null;
  const shownCategories = categories.filter(
    (category) =>
      category.applicableTo === null || category.applicableTo === entityType,
  );

  return (
    <form
      method="post"
      onSubmit={submit}
      className="flex flex-col gap-4"
      noValidate
    >
      <div className="flex items-center gap-3 rounded-xl bg-cream px-3 py-2">
        {choice && <Icon name={choice.icon} size={20} />}
        <h2 className="min-w-0 flex-1 truncate font-medium text-brown">
          {choice?.title}
        </h2>
        <button
          type="button"
          onClick={() => setLocationType(null)}
          className="min-h-10 text-sm font-medium text-accent"
        >
          Changer
        </button>
      </div>

      <Step number={1} title="Emplacement">
        {locationType !== "MOBILE" && (
          <div className="flex flex-col gap-2">
            {locationType === "HOME_BASED" && (
              <p className="text-sm text-muted">
                Facultatif. Le public ne voit qu&apos;un secteur d&apos;environ
                500 m.
              </p>
            )}
            <PositionCapture
              position={position}
              onChange={positionChanged}
              withMap={locationType === "FIXED"}
              communes={communes}
              buttonLabel={
                locationType === "FIXED"
                  ? "Relever ma position ici"
                  : "Relever la position de mon domicile"
              }
            />
            {error("location.point")}
          </div>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">
            {locationType === "MOBILE"
              ? "Commune où vous êtes basé"
              : "Commune"}
          </span>
          <select
            name="communeId"
            value={communeId}
            onChange={(event) => setCommuneId(event.target.value)}
            className={field}
          >
            <option value="">Choisissez…</option>
            {communes.map((commune) => (
              <option key={commune.id} value={commune.id}>
                {commune.name}
              </option>
            ))}
          </select>
          {error("location.communeId")}
        </label>

        {locationType === "MOBILE" && (
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium">
              Communes où vous intervenez
            </legend>
            <div className="flex flex-wrap gap-2">
              {communes.map((commune) => (
                <label
                  key={commune.id}
                  className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 text-sm has-checked:border-accent has-checked:bg-cream has-checked:font-medium has-checked:text-accent has-focus-visible:outline-2 has-focus-visible:outline-accent"
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={served.includes(commune.id)}
                    onChange={(event) =>
                      setServed((current) =>
                        event.target.checked
                          ? [...current, commune.id]
                          : current.filter((id) => id !== commune.id),
                      )
                    }
                  />
                  {served.includes(commune.id) && (
                    <Icon name="check" size={14} />
                  )}
                  {commune.name}
                </label>
              ))}
            </div>
            {error("location.servedCommuneIds")}
          </fieldset>
        )}

        {locationType === "FIXED" && (
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Repère (facultatif)</span>
            <input
              name="addressHint"
              placeholder="Ex. : en face de la pharmacie"
              maxLength={200}
              className={field}
            />
            {error("location.addressHint")}
          </label>
        )}
      </Step>

      <Step number={2} title="Votre activité">
        <fieldset>
          <legend className="sr-only">Type de fiche</legend>
          <div className="grid grid-cols-2 gap-2">
            {KINDS.map((kind) => (
              <label
                key={kind.type}
                className="flex cursor-pointer flex-col rounded-xl border border-line px-3 py-2 has-checked:border-accent has-checked:bg-cream has-focus-visible:outline-2 has-focus-visible:outline-accent"
              >
                <input
                  type="radio"
                  name="entityType"
                  className="sr-only"
                  checked={entityType === kind.type}
                  onChange={() => setEntityType(kind.type)}
                />
                <span className="text-sm font-medium text-brown">
                  {kind.title}
                </span>
                <span className="text-xs text-muted">{kind.text}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <CategoryField
          name="categoryId"
          categories={shownCategories}
          error={error("categoryId")}
        />

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Nom</span>
          <input
            name="name"
            maxLength={120}
            placeholder="Ex. : Atelier Koffi"
            className={field}
          />
          {error("name")}
        </label>
      </Step>

      <Step number={3} title="Contact" hint="Facultatif pour l'instant">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Téléphone</span>
            <input
              name="phone"
              type="tel"
              inputMode="tel"
              placeholder="90 12 34 56"
              className={field}
            />
            {error("phone")}
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">WhatsApp</span>
            <input
              name="whatsapp"
              type="tel"
              inputMode="tel"
              className={field}
            />
            {error("whatsapp")}
          </label>
        </div>
      </Step>

      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Enregistrement…" : "Enregistrer le brouillon"}
      </button>
      <p className="-mt-2 text-center text-xs text-muted">
        La description, les horaires et les photos se complètent ensuite.
      </p>
    </form>
  );
}

/** One numbered part of the form, in a card. */
function Step({
  number,
  title,
  hint,
  children,
}: {
  number: number;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="card flex flex-col gap-3">
      <h3 className="flex items-center gap-2 font-semibold">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs text-on-accent">
          {number}
        </span>
        {title}
        {hint && (
          <span className="ml-auto text-xs font-normal text-muted">{hint}</span>
        )}
      </h3>
      {children}
    </section>
  );
}
