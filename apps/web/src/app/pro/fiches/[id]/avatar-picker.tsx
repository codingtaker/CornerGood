"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ART_KEYS,
  ART_LABELS,
  ArtDrawing,
  artFor,
} from "@/components/category-art";
import { Icon } from "@/components/icon";
import { ListingIcon } from "@/components/listing-icon";
import { PickerRow, PickerSheet } from "@/components/picker-sheet";

/**
 * The icon beside the listing's name, which its professional may change at
 * any time: automatic (the drawing of its category, what a new listing
 * gets), one of the CornerGood drawings, or its cover photo.
 */
export function AvatarPicker({
  listingId,
  avatar: initial,
  category,
  photoUrl,
}: {
  listingId: string;
  avatar: string | null;
  category: { slug: string; parentSlug: string | null };
  /** The cover photo, if the listing has one. */
  photoUrl: string | null;
}) {
  const router = useRouter();
  const [avatar, setAvatar] = useState(initial);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(next: string | null) {
    if (next === avatar) {
      setOpen(false);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/pro/listings/${listingId}/avatar`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar: next }),
      });
      if (response.ok) {
        setAvatar(next);
        setOpen(false);
        router.refresh();
      } else {
        const body = (await response.json().catch(() => ({}))) as {
          message?: string;
          fields?: Record<string, string>;
        };
        setError(
          body.fields?.avatar ??
            body.message ??
            "Une erreur est survenue. Réessayez.",
        );
      }
    } catch {
      setError("Connexion impossible. Vérifiez votre réseau et réessayez.");
    }
    setPending(false);
  }

  const automatic = artFor(category.slug, category.parentSlug);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-label="Changer l'icône de la fiche"
        className="relative shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-accent"
      >
        <ListingIcon
          avatar={avatar}
          category={category}
          photoUrl={photoUrl}
          size={56}
        />
        <span className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-accent text-on-accent">
          <Icon name="pencil" size={12} />
        </span>
      </button>

      {open && (
        <PickerSheet
          title="Icône de la fiche"
          closeLabel="Fermer"
          onClose={() => setOpen(false)}
        >
          <ul className="border-b border-line">
            <PickerRow
              picture={<ArtDrawing art={automatic} size={40} />}
              label="Automatique"
              hint="Le dessin de votre catégorie"
              selected={avatar === null}
              onClick={() => choose(null)}
            />
            {photoUrl ? (
              <PickerRow
                picture={
                  <ListingIcon
                    avatar="photo"
                    category={category}
                    photoUrl={photoUrl}
                    size={40}
                  />
                }
                label="Ma photo"
                hint="Votre photo de couverture, visible une fois validée"
                selected={avatar === "photo"}
                onClick={() => choose("photo")}
              />
            ) : (
              <li className="flex min-h-14 items-center gap-3 px-4 py-2 text-sm text-muted">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cream text-accent">
                  <Icon name="photo" size={20} />
                </span>
                Ajoutez une photo pour pouvoir l&apos;utiliser comme icône.
              </li>
            )}
          </ul>

          <p className="px-4 pt-3 text-sm font-medium text-muted">
            Ou choisissez un dessin
          </p>
          <ul className="grid grid-cols-4 gap-1 p-2">
            {ART_KEYS.map((key) => {
              const selected = avatar === `art:${key}`;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => choose(`art:${key}`)}
                    disabled={pending}
                    aria-pressed={selected}
                    className={`flex w-full flex-col items-center gap-1 rounded-xl p-2 text-center text-xs ${
                      selected
                        ? "bg-brand/10 font-semibold text-accent ring-2 ring-accent"
                        : "text-brown active:bg-brand/10"
                    }`}
                  >
                    <ArtDrawing art={key} size={48} />
                    <span className="line-clamp-2">{ART_LABELS[key]}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          {error && (
            <p role="alert" className="notice-error mx-4 mb-3">
              {error}
            </p>
          )}
        </PickerSheet>
      )}
    </>
  );
}
