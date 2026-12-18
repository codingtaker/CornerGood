"use client";

import { useId, useState, type ChangeEvent } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { preparePhoto } from "@/lib/photo";

/**
 * The photo of a news item (ADR-107). It is sent as soon as it is chosen,
 * shrunk and stripped of its EXIF on the phone first (ADR-041); the news
 * item keeps only its id, saved with the week.
 */
export function NewsPhotoField({
  photoId,
  onChange,
}: {
  photoId: string | null;
  onChange: (photoId: string | null) => void;
}) {
  const t = useT();
  const inputId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setError(null);
    setPending(true);
    try {
      const prepared = await preparePhoto(file, t);
      const form = new FormData();
      // The original name can say where or who: it is not sent.
      form.append("file", prepared, "photo");
      const response = await fetch("/api/v1/admin/weekly/photos", {
        method: "POST",
        body: form,
      });
      if (response.ok) {
        const body = (await response.json()) as { photo: { id: string } };
        onChange(body.photo.id);
      } else {
        const answer = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        setError(
          answer.message ??
            t(
              "La photo n'a pas pu être envoyée. Réessayez.",
              "The photo could not be sent. Try again.",
            ),
        );
      }
    } catch (problem) {
      setError(
        problem instanceof TypeError
          ? t(
              "Connexion impossible. Vérifiez votre réseau et réessayez.",
              "Cannot connect. Check your network and try again.",
            )
          : problem instanceof Error
            ? problem.message
            : t("Une erreur est survenue.", "Something went wrong."),
      );
    }
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm">{t("Photo", "Photo")}</span>
      {photoId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/v1/admin/weekly/photos/${photoId}`}
          alt={t("Photo de l'actualité", "Photo of the news item")}
          className="aspect-[16/9] w-full rounded-xl bg-cream object-cover"
        />
      ) : (
        <p className="text-sm text-muted">
          {t(
            "Votre photo ou une photo libre de droits, jamais celle d'un journal.",
            "Your own photo or a royalty-free one, never a newspaper's.",
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={inputId} className="btn-secondary cursor-pointer">
          <Icon name="photo" size={18} />
          {pending
            ? t("Envoi de la photo…", "Sending the photo…")
            : photoId
              ? t("Changer la photo", "Change the photo")
              : t("Choisir une photo", "Choose a photo")}
        </label>
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={upload}
          disabled={pending}
          className="sr-only"
        />
        {photoId && !pending && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex min-h-10 items-center gap-1 text-sm text-danger"
          >
            <Icon name="trash" size={16} />
            {t("Retirer la photo", "Remove the photo")}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
