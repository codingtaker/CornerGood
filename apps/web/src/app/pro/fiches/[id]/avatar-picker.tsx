"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import {
  ART_KEYS,
  ART_LABELS,
  ART_LABELS_EN,
  ArtDrawing,
  artFor,
} from "@/components/category-art";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { ListingIcon } from "@/components/listing-icon";
import { PickerRow, PickerSheet } from "@/components/picker-sheet";
import { preparePhoto } from "@/lib/photo";

/** The image imported for the icon, as its owner sees it. */
export interface IconImage {
  url: string;
  status: string;
  rejectionReason: string | null;
}

const IMAGE_HINTS: Record<string, [string, string]> = {
  PENDING: ["En attente de validation", "Awaiting approval"],
  APPROVED: ["Validée", "Approved"],
};

/**
 * The icon beside the listing's name, which its professional may change at
 * any time: automatic (the drawing of its category, what a new listing
 * gets), one of the CornerGood drawings, its cover photo, or an image
 * imported from the phone.
 */
export function AvatarPicker({
  listingId,
  avatar: initialAvatar,
  category,
  photoUrl,
  image: initialImage,
}: {
  listingId: string;
  avatar: string | null;
  category: { slug: string; parentSlug: string | null };
  /** The cover photo, if the listing has one. */
  photoUrl: string | null;
  /** The image imported for the icon, if any. */
  image: IconImage | null;
}) {
  const router = useRouter();
  const t = useT();
  const [avatar, setAvatar] = useState(initialAvatar);
  const [image, setImage] = useState(initialImage);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function failure(response: Response) {
    const body = (await response.json().catch(() => ({}))) as {
      message?: string;
      fields?: Record<string, string>;
    };
    setError(
      body.fields?.avatar ??
        body.message ??
        t(
          "Une erreur est survenue. Réessayez.",
          "Something went wrong. Try again.",
        ),
    );
  }

  async function choose(next: string | null) {
    if (next === avatar) {
      setOpen(false);
      return;
    }
    setPending(t("Enregistrement…", "Saving…"));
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
        await failure(response);
      }
    } catch {
      setError(
        t(
          "Connexion impossible. Vérifiez votre réseau et réessayez.",
          "Cannot connect. Check your network and try again.",
        ),
      );
    }
    setPending(null);
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setError(null);
    setPending(t("Préparation de l'image…", "Preparing the image…"));
    try {
      const prepared = await preparePhoto(file, t);
      setPending(t("Envoi de l'image…", "Sending the image…"));
      const form = new FormData();
      // The original name can say where or who: it is not sent.
      form.append("file", prepared, "icon");
      const response = await fetch(
        `/api/v1/pro/listings/${listingId}/media/icon`,
        { method: "POST", body: form },
      );
      if (response.ok) {
        const body = (await response.json()) as {
          icon: { id: string; status: string };
        };
        setImage({
          url: `/api/v1/pro/listings/${listingId}/media/${body.icon.id}`,
          status: body.icon.status,
          rejectionReason: null,
        });
        setAvatar("image");
        setOpen(false);
        router.refresh();
      } else {
        await failure(response);
      }
    } catch (problem) {
      setError(
        problem instanceof TypeError
          ? t(
              "Connexion impossible. Vérifiez votre réseau et réessayez.",
              "Cannot connect. Check your network and try again.",
            )
          : (problem as Error).message,
      );
    }
    // The same file can be chosen again after a failure.
    input.value = "";
    setPending(null);
  }

  const automatic = artFor(category.slug, category.parentSlug);
  const usableImage = image && image.status !== "REJECTED" ? image : null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-label={t(
          "Changer l'icône de la fiche",
          "Change the listing's icon",
        )}
        className="relative shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-accent"
      >
        <ListingIcon
          avatar={avatar}
          category={category}
          photoUrl={photoUrl}
          imageUrl={usableImage?.url ?? null}
          size={56}
        />
        <span className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-accent text-on-accent">
          <Icon name="pencil" size={12} />
        </span>
      </button>

      {open && (
        <PickerSheet
          title={t("Icône de la fiche", "Listing icon")}
          closeLabel={t("Fermer", "Close")}
          onClose={() => setOpen(false)}
        >
          <ul className="border-b border-line">
            <PickerRow
              picture={<ArtDrawing art={automatic} size={40} />}
              label={t("Automatique", "Automatic")}
              hint={t(
                "Le dessin de votre catégorie",
                "Your category's drawing",
              )}
              selected={avatar === null}
              onClick={() => choose(null)}
            />
            {photoUrl && (
              <PickerRow
                picture={
                  <ListingIcon
                    avatar="photo"
                    category={category}
                    photoUrl={photoUrl}
                    size={40}
                  />
                }
                label={t("Ma photo de couverture", "My cover photo")}
                hint={t(
                  "Visible par le public une fois validée",
                  "Visible to the public once approved",
                )}
                selected={avatar === "photo"}
                onClick={() => choose("photo")}
              />
            )}
            {usableImage && (
              <PickerRow
                picture={
                  <ListingIcon
                    avatar="image"
                    category={category}
                    imageUrl={usableImage.url}
                    size={40}
                  />
                }
                label={t("Mon image", "My image")}
                hint={
                  IMAGE_HINTS[usableImage.status]
                    ? t(...IMAGE_HINTS[usableImage.status])
                    : usableImage.status
                }
                selected={avatar === "image"}
                onClick={() => choose("image")}
              />
            )}
            <li>
              <label className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 focus-within:ring-2 focus-within:ring-accent focus-within:ring-inset active:bg-brand/10">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-accent text-accent">
                  <Icon name="photo" size={20} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-base text-foreground">
                    {pending ??
                      (usableImage
                        ? t("Importer une autre image", "Import another image")
                        : t("Importer une image", "Import an image"))}
                  </span>
                  <span className="text-sm text-muted">
                    {t(
                      "Depuis votre téléphone : logo, photo, dessin",
                      "From your phone: logo, photo, drawing",
                    )}
                  </span>
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={upload}
                  disabled={pending !== null}
                  aria-label={t(
                    "Importer une image pour l'icône",
                    "Import an image for the icon",
                  )}
                  className="sr-only"
                />
              </label>
            </li>
          </ul>

          <p className="px-4 pt-3 text-sm font-medium text-muted">
            {t("Ou choisissez un dessin", "Or choose a drawing")}
          </p>
          <ul className="grid grid-cols-4 gap-1 p-2">
            {ART_KEYS.map((key) => {
              const selected = avatar === `art:${key}`;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => choose(`art:${key}`)}
                    disabled={pending !== null}
                    aria-pressed={selected}
                    className={`flex w-full flex-col items-center gap-1 rounded-xl p-2 text-center text-xs ${
                      selected
                        ? "bg-brand/10 font-semibold text-accent ring-2 ring-accent"
                        : "text-brown active:bg-brand/10"
                    }`}
                  >
                    <ArtDrawing art={key} size={48} />
                    <span className="line-clamp-2">
                      {t(ART_LABELS, ART_LABELS_EN)[key]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <p className="px-4 pb-3 text-xs text-muted">
            {t(
              "Une image importée est vérifiée avant d'être publique ; la position enregistrée dans le fichier est toujours retirée.",
              "An imported image is checked before it is public; the position stored in the file is always removed.",
            )}
          </p>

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
