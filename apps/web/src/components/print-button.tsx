"use client";

import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";

export function PrintButton() {
  const t = useT();
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-2 print:hidden">
      <button
        type="button"
        onClick={() => window.print()}
        className="btn-primary"
      >
        <Icon name="photo" size={18} />
        {t("Imprimer l'affiche", "Print the poster")}
      </button>
      <p className="text-center text-sm text-muted">
        {t(
          "Sans imprimante : choisissez « Enregistrer au format PDF », puis envoyez le fichier à un centre d'impression.",
          "No printer: choose “Save as PDF”, then send the file to a print shop.",
        )}
      </p>
    </div>
  );
}
