"use client";

import { useState, type ChangeEvent } from "react";
import { MAX_PHOTOS, type LocationType, type OwnPhoto } from "@/lib/listings";
import { preparePhoto } from "@/lib/photo";
import { Icon } from "@/components/icon";
import { PhotoViewer } from "@/app/fiches/[slug]/photo-gallery";

/** Short enough to sit on a thumbnail. */
const SHORT_STATUS: Record<string, string> = {
  PENDING: "En attente",
  APPROVED: "Validée",
  REJECTED: "Refusée",
};

const STATUS_TONES: Record<string, string> = {
  PENDING: "bg-warn-bg text-warn",
  REJECTED: "bg-danger-bg text-danger",
};

interface PhotoSectionProps {
  listingId: string;
  initialPhotos: OwnPhoto[];
  /** False while the listing is under review, or published and not being changed. */
  editable: boolean;
  /** Published: a new photo waits for its check, a removed one goes at once. */
  published?: boolean;
  locationType: LocationType | null;
}

/** Photos of one's own listing: added one by one, each awaiting approval. */
export function PhotoSection({
  listingId,
  initialPhotos,
  editable,
  published = false,
  locationType,
}: PhotoSectionProps) {
  const [photos, setPhotos] = useState(initialPhotos);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const url = `/api/v1/pro/listings/${listingId}/media`;
  const canAdd = editable && photos.length < MAX_PHOTOS;

  async function send(request: () => Promise<Response>) {
    try {
      const response = await request();
      if (response.ok) return response;
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      setError(body.message ?? "Une erreur est survenue. Réessayez.");
    } catch {
      setError("Connexion impossible. Vérifiez votre réseau et réessayez.");
    }
    return null;
  }

  async function add(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setError(null);
    setPending("Préparation de la photo…");
    try {
      const photo = await preparePhoto(file);
      setPending("Envoi de la photo…");
      const form = new FormData();
      // The original name can say where or who: it is not sent.
      form.append("file", photo, "photo");
      const response = await send(() =>
        fetch(url, { method: "POST", body: form }),
      );
      if (response) {
        const body = (await response.json()) as { photo: OwnPhoto };
        setPhotos((current) => [...current, body.photo]);
      }
    } catch (failure) {
      setError((failure as Error).message);
    }
    // The same file can be chosen again after a failure.
    input.value = "";
    setPending(null);
  }

  async function remove(photo: OwnPhoto) {
    const question = published
      ? "Supprimer cette photo ? Elle disparaîtra tout de suite de votre page publique."
      : "Supprimer cette photo ?";
    if (!window.confirm(question)) return;
    setError(null);
    setPending("Suppression…");
    const response = await send(() =>
      fetch(`${url}/${photo.id}`, { method: "DELETE" }),
    );
    if (response) {
      setPhotos((current) => {
        const left = current.filter((other) => other.id !== photo.id);
        // As the API does: the next photo becomes the cover.
        return photo.isCover
          ? left.map((other, index) => ({ ...other, isCover: index === 0 }))
          : left;
      });
    }
    setPending(null);
  }

  const refused = photos
    .map((photo, index) => ({ photo, index }))
    .filter(({ photo }) => photo.rejectionReason);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Photos</h2>
        <span className="text-sm text-muted">
          {photos.length}/{MAX_PHOTOS}
        </span>
      </div>

      {(photos.length > 0 || canAdd) && (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              className={`relative ${index === 0 ? "col-span-2 row-span-2" : ""}`}
            >
              <button
                type="button"
                onClick={() => setViewing(index)}
                aria-label={`Agrandir la photo ${index + 1}`}
                className="block h-full w-full cursor-zoom-in rounded-xl focus-visible:ring-2 focus-visible:ring-accent"
              >
                {/* Private and never cached: nothing for next/image to optimise. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`${url}/${photo.id}`}
                  alt={`Photo ${index + 1} de la fiche`}
                  className="aspect-square h-full w-full rounded-xl bg-foreground/5 object-cover"
                />
              </button>
              {(photo.status !== "APPROVED" || photo.isCover) && (
                <span
                  className={`absolute bottom-1.5 left-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONES[photo.status] ?? "bg-surface/90 text-brown"}`}
                >
                  {SHORT_STATUS[photo.status] ?? photo.status}
                  {photo.isCover && " · couverture"}
                </span>
              )}
              {editable && (
                <button
                  type="button"
                  onClick={() => remove(photo)}
                  disabled={pending !== null}
                  aria-label={`Supprimer la photo ${index + 1}`}
                  className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white disabled:opacity-60"
                >
                  <Icon name="close" size={16} />
                </button>
              )}
            </li>
          ))}
          {canAdd && (
            <li className={photos.length === 0 ? "col-span-3" : undefined}>
              <label
                className={`flex h-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-center text-sm font-medium text-accent focus-within:ring-2 focus-within:ring-accent ${photos.length === 0 ? "min-h-28" : "aspect-square"}`}
              >
                <Icon name="photo" size={22} />
                {pending ?? "Ajouter"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={add}
                  disabled={pending !== null}
                  aria-label="Ajouter une photo"
                  className="sr-only"
                />
              </label>
            </li>
          )}
        </ul>
      )}

      {refused.map(({ photo, index }) => (
        <p
          key={photo.id}
          className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger"
        >
          Photo {index + 1} refusée : <span>{photo.rejectionReason}</span>
        </p>
      ))}

      {viewing !== null && photos[viewing] && (
        <PhotoViewer
          name="Ma fiche"
          start={viewing}
          photos={photos.map((photo) => ({
            id: photo.id,
            src: `${url}/${photo.id}`,
          }))}
          altOf={(index) => `Photo ${index + 1} de la fiche`}
          onClose={() => setViewing(null)}
        />
      )}

      {editable && published && (
        <p className="text-xs text-muted">
          Une nouvelle photo est vérifiée par l&apos;équipe CornerGood avant
          d&apos;apparaître sur votre page publique. Une photo supprimée en
          disparaît tout de suite.
        </p>
      )}

      {canAdd && (
        <p className="text-xs text-muted">
          La première photo est celle qu&apos;on voit d&apos;abord. La position
          enregistrée dans la photo est toujours retirée, et chaque photo est
          vérifiée avant d&apos;être publique.
          {locationType === "HOME_BASED" &&
            " Ne montrez ni votre façade, ni le numéro de votre maison : la photo révélerait votre adresse."}
        </p>
      )}

      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
    </section>
  );
}
