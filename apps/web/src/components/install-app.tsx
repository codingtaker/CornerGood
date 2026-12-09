"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import {
  askInstall,
  closeInstallCard,
  installCardClosed,
  installWay,
  onInstallChange,
  type InstallWay,
} from "@/lib/install";

/** The server does not know the phone: "other", corrected in the browser. */
function useInstallWay(): InstallWay {
  return useSyncExternalStore(onInstallChange, installWay, () => "other");
}

function InstallButton() {
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => void askInstall()}
      className="btn-primary"
    >
      <Icon name="device" size={18} />
      {t("Installer l'application", "Install the app")}
    </button>
  );
}

/**
 * A discreet card for a visitor on a phone (ADR-091): never in the installed
 * app nor on a computer that cannot install it, and quiet for 30 days once
 * closed. Drawn after the page, so it never delays the search.
 */
export function InstallCard() {
  const t = useT();
  const way = useInstallWay();
  const closedBefore = useSyncExternalStore(
    onInstallChange,
    installCardClosed,
    () => true,
  );
  const [closed, setClosed] = useState(false);
  if (closed || closedBefore || way === "installed" || way === "other") {
    return null;
  }

  return (
    <section
      aria-label={t("Installer l'application", "Install the app")}
      className="card flex flex-col gap-3"
    >
      <div className="flex items-start gap-3">
        <Icon name="device" size={20} className="mt-0.5 shrink-0 text-accent" />
        <p className="flex flex-1 flex-col">
          <span className="text-sm font-semibold text-brown">
            {t("CornerGood sur votre téléphone", "CornerGood on your phone")}
          </span>
          <span className="text-sm text-muted">
            {t(
              "Une icône sur l'écran d'accueil : plus besoin de chercher l'adresse.",
              "An icon on your home screen: no need to look for the address.",
            )}
          </span>
        </p>
        <button
          type="button"
          onClick={() => {
            closeInstallCard();
            setClosed(true);
          }}
          aria-label={t("Fermer", "Close")}
          className="-mt-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-muted"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      {way === "prompt" ? (
        <InstallButton />
      ) : (
        <Link href="/installer" className="btn-secondary">
          {t("Voir comment l'installer", "See how to install it")}
        </Link>
      )}
    </section>
  );
}

function Steps({ title, steps }: { title: string; steps: string[] }) {
  return (
    <section className="card flex flex-col gap-3">
      <h2 className="text-base font-semibold text-brown">{title}</h2>
      <ol className="flex flex-col gap-3">
        {steps.map((step, index) => (
          <li key={step} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-on-accent"
            >
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** What to do on this phone; both ways when it is not known which it is. */
export function InstallGuide() {
  const t = useT();
  const way = useInstallWay();

  if (way === "installed") {
    return (
      <p role="status" className="card flex items-center gap-3">
        <Icon name="checkCircle" size={22} className="shrink-0 text-accent" />
        {t(
          "CornerGood est installée : ouvrez-la depuis votre écran d'accueil.",
          "CornerGood is installed: open it from your home screen.",
        )}
      </p>
    );
  }
  if (way === "prompt") return <InstallButton />;

  return (
    <>
      {way !== "ios" && (
        <Steps
          title={t("Sur un téléphone Android", "On an Android phone")}
          steps={[
            t("Ouvrez cette page dans Chrome.", "Open this page in Chrome."),
            t(
              "Touchez le menu ⋮, en haut à droite.",
              "Tap the ⋮ menu, at the top right.",
            ),
            t(
              "Touchez « Ajouter à l'écran d'accueil », puis « Installer ».",
              "Tap “Add to Home screen”, then “Install”.",
            ),
          ]}
        />
      )}
      {way !== "android" && (
        <Steps
          title={t("Sur un iPhone", "On an iPhone")}
          steps={[
            t("Ouvrez cette page dans Safari.", "Open this page in Safari."),
            t(
              "Touchez « Partager » : le carré avec une flèche vers le haut.",
              "Tap “Share”: the square with an arrow pointing up.",
            ),
            t(
              "Touchez « Sur l'écran d'accueil », puis « Ajouter ».",
              "Tap “Add to Home Screen”, then “Add”.",
            ),
          ]}
        />
      )}
    </>
  );
}
