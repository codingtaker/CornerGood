import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  LegalPage,
  LegalSection,
  PublisherContact,
  PublisherName,
} from "@/components/legal-page";
import { getT } from "@/lib/lang";
import { readPublisher } from "@/lib/legal";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("Mentions légales · CornerGood", "Legal notice · CornerGood"),
  };
}

const SOURCE_URL = "https://github.com/codingtaker/CornerGood";

export default async function LegalNoticePage() {
  // Read on each visit: the publisher comes from the server's settings.
  await connection();
  const t = await getT();
  const publisher = readPublisher();
  const link = "text-accent underline";
  return (
    <LegalPage
      title={t("Mentions légales", "Legal notice")}
      current="notice"
      intro={
        <p>
          {t(
            "Qui publie CornerGood, et qui l'héberge.",
            "Who publishes CornerGood, and who hosts it.",
          )}
        </p>
      }
    >
      <LegalSection title={t("Le service", "The service")}>
        <p>
          {t(
            "CornerGood est un annuaire gratuit des activités et des lieux de quartier du Grand Lomé (Togo). Il est développé dans le cadre d'un mémoire de fin d'études et fonctionne aujourd'hui comme un prototype.",
            "CornerGood is a free directory of the activities and neighbourhood places of Greater Lomé (Togo). It is developed as part of a final-year dissertation and currently runs as a prototype.",
          )}
        </p>
      </LegalSection>

      <LegalSection
        title={t(
          "Éditeur et responsable de la publication",
          "Publisher and person responsible for publication",
        )}
      >
        <PublisherName publisher={publisher} t={t} />
        {publisher.address && <p>{publisher.address}</p>}
        <PublisherContact publisher={publisher} t={t} />
      </LegalSection>

      <LegalSection title={t("Hébergement", "Hosting")}>
        <p>
          {publisher.hosting ??
            t(
              "L'hébergeur sera indiqué ici à la mise en ligne du service.",
              "The host will be named here when the service goes live.",
            )}
        </p>
      </LegalSection>

      <LegalSection title={t("Contenu des fiches", "Content of the listings")}>
        <p>
          {t(
            "Chaque fiche est rédigée par le professionnel qui la publie, puis vérifiée par l'équipe CornerGood avant d'être visible. Cette vérification ne garantit pas que tout reste exact : une activité peut changer d'horaires, de numéro ou fermer.",
            "Each listing is written by the professional who publishes it, then checked by the CornerGood team before it is visible. This check does not guarantee that everything stays accurate: an activity may change its hours or number, or close.",
          )}
        </p>
        <p>
          {t(
            "Une erreur ? Touchez « Signaler une erreur » en bas de la fiche, sans avoir besoin de compte.",
            "Spotted a mistake? Tap “Report a mistake” at the bottom of the listing, no account needed.",
          )}
        </p>
      </LegalSection>

      <LegalSection title={t("Propriété", "Ownership")}>
        <ul>
          <li>
            {t(
              "Le code de CornerGood est libre, sous licence MIT : ",
              "CornerGood's code is open source, under the MIT licence: ",
            )}
            <a href={SOURCE_URL} className={link}>
              {t("voir le code source", "see the source code")}
            </a>
            .
          </li>
          <li>
            {t(
              "Le nom, le logo et les dessins de CornerGood ne peuvent pas être repris sans accord.",
              "CornerGood's name, logo and drawings may not be reused without permission.",
            )}
          </li>
          <li>
            {t(
              "Les textes et les photos d'une fiche restent à leur auteur (voir les ",
              "The texts and photos of a listing belong to their author (see the ",
            )}
            <Link href="/conditions" className={link}>
              {t("conditions d'utilisation", "terms of use")}
            </Link>
            ).
          </li>
          <li>
            {t(
              "Fond de carte et lieux non inscrits sur CornerGood : © les contributeurs d'OpenStreetMap, sous licence ODbL. La liste de ces lieux est publiée sous la même licence.",
              "Map and places not listed on CornerGood: © OpenStreetMap contributors, under the ODbL licence. The list of these places is published under the same licence.",
            )}
          </li>
        </ul>
      </LegalSection>

      <LegalSection title={t("Données personnelles", "Personal data")}>
        <p>
          {t(
            "Ce que CornerGood recueille, pourquoi, et combien de temps : voir la ",
            "What CornerGood collects, why, and for how long: see the ",
          )}
          <Link href="/confidentialite" className={link}>
            {t("politique de confidentialité", "privacy policy")}
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
