"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { useT, useUi } from "@/components/lang-provider";
import { PharmacyPhoto } from "@/components/pharmacy-photo";
import { callLink, directionsLink, displayPhone } from "@/lib/contact-links";
import { capturePosition, positionMessage } from "@/lib/geolocation";
import type { MapPoint } from "@/lib/map-shapes";
import {
  listPharmacies,
  pharmacyAnchor,
  pharmacySearchLink,
  rosterEnded,
  type OnDutyRoster,
} from "@/lib/pharmacies";

/**
 * The list: a word to narrow it, the visitor's position to sort it. The
 * position stays in the phone, where the distances are worked out.
 */
export function PharmacyList({ roster }: { roster: OnDutyRoster }) {
  const t = useT();
  const ui = useUi();
  const [typed, setTyped] = useState("");
  const [here, setHere] = useState<MapPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState("");
  const [ended, setEnded] = useState(false);

  // The page may stay open, or come from the phone's offline copy.
  useEffect(() => {
    const check = () => setEnded(rosterEnded(roster.to, new Date()));
    check();
    const timer = setInterval(check, 60_000);
    return () => clearInterval(timer);
  }, [roster.to]);

  async function sortByDistance() {
    setLocating(true);
    setProblem("");
    try {
      const { lat, lng } = await capturePosition();
      setHere({ lat, lng });
    } catch (error) {
      setProblem(
        positionMessage(error, {
          unsupported: t(
            "Ce navigateur ne donne pas la position.",
            "This browser does not give the position.",
          ),
          refused: t(
            "L'accès à la position est refusé. Autorisez-le dans les réglages du navigateur.",
            "Access to the position is refused. Allow it in the browser settings.",
          ),
          timeout: t(
            "La position n'a pas été trouvée à temps. Réessayez dehors.",
            "The position was not found in time. Try again outside.",
          ),
          unavailable: t(
            "La position n'est pas disponible. Vérifiez que la localisation est activée.",
            "The position is unavailable. Check that location is turned on.",
          ),
        }),
      );
    } finally {
      setLocating(false);
    }
  }

  const listed = listPharmacies(roster.pharmacies, typed, here);
  const action =
    "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <>
      {ended && (
        <p className="notice-error" role="alert">
          {t(
            "Cette liste est terminée : ces pharmacies ne sont plus de garde. Rechargez la page avec une connexion.",
            "This list has ended: these pharmacies are no longer on duty. Reload the page with a connection.",
          )}
        </p>
      )}
      <button
        type="button"
        onClick={sortByDistance}
        disabled={locating}
        className="btn-primary flex items-center justify-center gap-2"
      >
        <Icon name="locate" size={20} />
        {locating
          ? t("Recherche de votre position…", "Finding your position…")
          : t("Les plus proches de moi", "Nearest to me")}
      </button>
      {problem && (
        <p className="notice-error" role="alert">
          {problem}
        </p>
      )}
      <input
        type="search"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        maxLength={80}
        aria-label={t("Nom ou quartier", "Name or neighbourhood")}
        placeholder={t("Nom ou quartier", "Name or neighbourhood")}
        className="field"
      />
      <p className="text-sm text-muted" role="status">
        {listed.length === 0
          ? t(
              "Aucune pharmacie de garde ne correspond.",
              "No on-duty pharmacy matches.",
            )
          : `${listed.length} ${t(
              listed.length > 1 ? "pharmacies" : "pharmacie",
              listed.length > 1 ? "pharmacies" : "pharmacy",
            )}${here ? t(", la plus proche d'abord", ", nearest first") : ""}`}
      </p>
      <ul
        className="flex flex-col gap-3"
        aria-label={t("Pharmacies de garde", "On-duty pharmacies")}
      >
        {listed.map((pharmacy) => (
          <li
            key={`${pharmacy.name}|${pharmacy.address}`}
            id={pharmacyAnchor(pharmacy)}
            className="card flex scroll-mt-4 flex-col gap-3 p-4"
          >
            <div className="flex gap-3">
              <PharmacyPhoto
                url={pharmacy.photoUrl}
                className="h-20 w-24 shrink-0"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-semibold text-brown">{pharmacy.name}</h2>
                  {pharmacy.metres !== null && (
                    <span className="shrink-0 text-sm font-medium text-accent">
                      {ui.distance(pharmacy.metres)}
                    </span>
                  )}
                </div>
                <p className="text-sm text-muted">
                  {[pharmacy.address, pharmacy.city]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {pharmacy.phones.map((phone) => (
                <a
                  key={phone}
                  href={callLink(phone)}
                  aria-label={t(
                    `Appeler ${pharmacy.name} au ${displayPhone(phone)}`,
                    `Call ${pharmacy.name} on ${displayPhone(phone)}`,
                  )}
                  className={`${action} bg-ok-bg whitespace-nowrap text-ok`}
                >
                  <Icon name="phone" size={18} />
                  {displayPhone(phone)}
                </a>
              ))}
              <a
                href={
                  pharmacy.position
                    ? directionsLink(pharmacy.position)
                    : pharmacySearchLink(pharmacy)
                }
                target="_blank"
                rel="noopener noreferrer"
                aria-label={
                  pharmacy.position
                    ? t(
                        `Itinéraire vers ${pharmacy.name}`,
                        `Directions to ${pharmacy.name}`,
                      )
                    : t(
                        `Chercher ${pharmacy.name} sur la carte`,
                        `Find ${pharmacy.name} on the map`,
                      )
                }
                className={`${action} border border-line whitespace-nowrap text-brown`}
              >
                <Icon name={pharmacy.position ? "route" : "map"} size={18} />
                {pharmacy.position
                  ? t("Itinéraire", "Directions")
                  : t("Chercher", "Find")}
              </a>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">
        {t(
          "Appelez avant de vous déplacer : la liste peut changer.",
          "Call before you go: the list may change.",
        )}
      </p>
    </>
  );
}
