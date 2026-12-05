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
import { useT } from "@/components/lang-provider";
import { PositionCapture, type LocatedPosition } from "./position-capture";

interface ListingFormProps {
  communes: Commune[];
  categories: Category[];
  /**
   * The administrator may create it for an actor without an account
   * (ADR-012), with their consent; the API checks the role again.
   */
  canAssist?: boolean;
  /** Opened from the back-office: for an actor without an account at first. */
  forActor?: boolean;
}

const CHOICES: {
  type: LocationType;
  icon: IconName;
  title: [string, string];
  text: [string, string];
}[] = [
  {
    type: "FIXED",
    icon: "store",
    title: ["Je suis devant mon activité", "I am at my activity"],
    text: ["Boutique, atelier, kiosque, étal", "Shop, workshop, kiosk, stall"],
  },
  {
    type: "HOME_BASED",
    icon: "home",
    title: ["Je travaille à domicile", "I work from home"],
    text: ["Votre adresse reste cachée", "Your address stays hidden"],
  },
  {
    type: "MOBILE",
    icon: "route",
    title: ["Je me déplace chez mes clients", "I go to my customers"],
    text: ["Pas d'adresse fixe", "No fixed address"],
  },
];

const KINDS: {
  type: EntityType;
  title: [string, string];
  text: [string, string];
}[] = [
  {
    type: "BUSINESS",
    title: ["Activité", "Activity"],
    text: ["Commerce, artisan, service", "Shop, craftsperson, service"],
  },
  {
    type: "COMMUNITY",
    title: ["Lieu communautaire", "Community place"],
    text: ["École, santé, association", "School, health, association"],
  },
];

const field = "field";

/**
 * The listing form (S3): first where the activity happens, with the screen
 * "Je suis devant mon activité" for a fixed place, then what it is. It saves
 * a draft; publishing comes later, after moderation.
 */
export function ListingForm({
  communes,
  categories,
  canAssist = false,
  forActor: initialForActor = false,
}: ListingFormProps) {
  const router = useRouter();
  const t = useT();
  const [forActor, setForActor] = useState(canAssist && initialForActor);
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
      setMessage(t("Vérifiez les champs indiqués.", "Check the fields shown."));
      setErrors({
        "location.point": t(
          "Vérifiez l'épingle sur la carte, puis touchez « Oui, c'est ici ».",
          "Check the pin on the map, then tap “Yes, it's here”.",
        ),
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
          ...(forActor
            ? {
                forActorWithoutAccount: true,
                actorConsent: data.get("actorConsent") === "on",
              }
            : {}),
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
      setMessage(
        body.message ??
          t(
            "Une erreur est survenue. Réessayez.",
            "Something went wrong. Try again.",
          ),
      );
      setErrors(body.fields ?? {});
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

  if (!locationType) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="font-semibold">
          {t("Où exercez-vous ?", "Where do you work?")}
        </h2>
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
              <span className="font-medium text-brown">
                {t(...choice.title)}
              </span>
              <span className="text-sm text-muted">{t(...choice.text)}</span>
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
          {choice && t(...choice.title)}
        </h2>
        <button
          type="button"
          onClick={() => setLocationType(null)}
          className="min-h-10 text-sm font-medium text-accent"
        >
          {t("Changer", "Change")}
        </button>
      </div>

      {canAssist && (
        <ForWhom forActor={forActor} onChange={setForActor}>
          {error("actorConsent")}
        </ForWhom>
      )}

      <Step number={1} title={t("Emplacement", "Location")}>
        {locationType !== "MOBILE" && (
          <div className="flex flex-col gap-2">
            {locationType === "HOME_BASED" && (
              <p className="text-sm text-muted">
                {t(
                  "Facultatif. Le public ne voit qu'un secteur d'environ 500 m.",
                  "Optional. The public only sees an area of about 500 m.",
                )}
              </p>
            )}
            <PositionCapture
              position={position}
              onChange={positionChanged}
              withMap={locationType === "FIXED"}
              communes={communes}
              buttonLabel={
                locationType === "FIXED"
                  ? t("Relever ma position ici", "Take my position here")
                  : t(
                      "Relever la position de mon domicile",
                      "Take the position of my home",
                    )
              }
            />
            {error("location.point")}
          </div>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">
            {locationType === "MOBILE"
              ? t("Commune où vous êtes basé", "Commune where you are based")
              : t("Commune", "Commune")}
          </span>
          <select
            name="communeId"
            value={communeId}
            onChange={(event) => setCommuneId(event.target.value)}
            className={field}
          >
            <option value="">{t("Choisissez…", "Choose…")}</option>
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
              {t("Communes où vous intervenez", "Communes where you work")}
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
            <span className="text-sm font-medium">
              {t("Repère (facultatif)", "Landmark (optional)")}
            </span>
            <input
              name="addressHint"
              placeholder={t(
                "Ex. : en face de la pharmacie",
                "E.g. opposite the pharmacy",
              )}
              maxLength={200}
              className={field}
            />
            {error("location.addressHint")}
          </label>
        )}
      </Step>

      <Step number={2} title={t("Votre activité", "Your activity")}>
        <fieldset>
          <legend className="sr-only">
            {t("Type de fiche", "Kind of listing")}
          </legend>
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
                  {t(...kind.title)}
                </span>
                <span className="text-xs text-muted">{t(...kind.text)}</span>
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
          <span className="text-sm font-medium">{t("Nom", "Name")}</span>
          <input
            name="name"
            maxLength={120}
            placeholder={t("Ex. : Atelier Koffi", "E.g. Atelier Koffi")}
            className={field}
          />
          {error("name")}
        </label>
      </Step>

      <Step
        number={3}
        title={t("Contact", "Contact")}
        hint={t("Facultatif pour l'instant", "Optional for now")}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">
              {t("Téléphone", "Phone")}
            </span>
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
        {pending
          ? t("Enregistrement…", "Saving…")
          : t("Enregistrer le brouillon", "Save the draft")}
      </button>
      <p className="-mt-2 text-center text-xs text-muted">
        {t(
          "La description, les horaires et les photos se complètent ensuite.",
          "The description, opening hours and photos are added afterwards.",
        )}
      </p>
    </form>
  );
}

/**
 * For the administrator: their own listing, or one for an actor without an
 * account, whose consent is required (ADR-012).
 */
function ForWhom({
  forActor,
  onChange,
  children,
}: {
  forActor: boolean;
  onChange: (forActor: boolean) => void;
  /** The consent's error, if any. */
  children: ReactNode;
}) {
  const t = useT();
  const options: { value: boolean; title: string; text: string }[] = [
    {
      value: false,
      title: t("Pour moi", "For me"),
      text: t("Ma propre activité", "My own activity"),
    },
    {
      value: true,
      title: t("Pour un acteur sans compte", "For an actor without an account"),
      text: t("Création assistée", "Assisted creation"),
    },
  ];
  return (
    <section className="card flex flex-col gap-3">
      <fieldset>
        <legend className="mb-2 font-semibold">
          {t("Pour qui est cette fiche ?", "Who is this listing for?")}
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {options.map((option) => (
            <label
              key={String(option.value)}
              className="flex cursor-pointer flex-col rounded-xl border border-line px-3 py-2 has-checked:border-accent has-checked:bg-cream has-focus-visible:outline-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="forWhom"
                className="sr-only"
                checked={forActor === option.value}
                onChange={() => onChange(option.value)}
              />
              <span className="text-sm font-medium text-brown">
                {option.title}
              </span>
              <span className="text-xs text-muted">{option.text}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {forActor && (
        <div className="flex flex-col gap-1">
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="actorConsent"
              className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
            />
            <span>
              {t(
                "L'acteur a accepté que ses informations (nom, téléphone, lieu, photos) soient publiées sur CornerGood.",
                "The actor agreed that their details (name, phone, place, photos) be published on CornerGood.",
              )}
            </span>
          </label>
          {children}
          <p className="text-xs text-muted">
            {t(
              "La fiche reste dans votre espace pro : vous la complétez, puis l'envoyez pour validation comme les vôtres.",
              "The listing stays in your pro space: you complete it, then send it for approval like your own.",
            )}
          </p>
        </div>
      )}
    </section>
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
