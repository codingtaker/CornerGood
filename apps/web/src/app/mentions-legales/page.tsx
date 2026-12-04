import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  LegalPage,
  LegalSection,
  PublisherContact,
} from "@/components/legal-page";
import { readPublisher } from "@/lib/legal";

export const metadata: Metadata = { title: "Mentions légales · CornerGood" };

const SOURCE_URL = "https://github.com/codingtaker/CornerGood";

export default async function LegalNoticePage() {
  // Read on each visit: the publisher comes from the server's settings.
  await connection();
  const publisher = readPublisher();
  return (
    <LegalPage
      title="Mentions légales"
      current="notice"
      intro={<p>Qui publie CornerGood, et qui l&apos;héberge.</p>}
    >
      <LegalSection title="Le service">
        <p>
          CornerGood est un annuaire gratuit des activités et des lieux de
          quartier du Grand Lomé (Togo). Il est développé dans le cadre
          d&apos;un mémoire de fin d&apos;études et fonctionne aujourd&apos;hui
          comme un prototype.
        </p>
      </LegalSection>

      <LegalSection title="Éditeur et responsable de la publication">
        <p>{publisher.name}</p>
        {publisher.address && <p>{publisher.address}</p>}
        <PublisherContact publisher={publisher} />
      </LegalSection>

      <LegalSection title="Hébergement">
        <p>
          {publisher.hosting ??
            "L'hébergeur sera indiqué ici à la mise en ligne du service."}
        </p>
      </LegalSection>

      <LegalSection title="Contenu des fiches">
        <p>
          Chaque fiche est rédigée par le professionnel qui la publie, puis
          vérifiée par l&apos;équipe CornerGood avant d&apos;être visible. Cette
          vérification ne garantit pas que tout reste exact : une activité peut
          changer d&apos;horaires, de numéro ou fermer.
        </p>
        <p>
          Une erreur ? Touchez « Signaler une erreur » en bas de la fiche, sans
          avoir besoin de compte.
        </p>
      </LegalSection>

      <LegalSection title="Propriété">
        <ul>
          <li>
            Le code de CornerGood est libre, sous licence MIT :{" "}
            <a href={SOURCE_URL} className="text-accent underline">
              voir le code source
            </a>
            .
          </li>
          <li>
            Le nom, le logo et les dessins de CornerGood ne peuvent pas être
            repris sans accord.
          </li>
          <li>
            Les textes et les photos d&apos;une fiche restent à leur auteur
            (voir les{" "}
            <Link href="/conditions" className="text-accent underline">
              conditions d&apos;utilisation
            </Link>
            ).
          </li>
          <li>
            Fond de carte : © les contributeurs d&apos;OpenStreetMap, sous
            licence ODbL.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Données personnelles">
        <p>
          Ce que CornerGood recueille, pourquoi, et combien de temps : voir la{" "}
          <Link href="/confidentialite" className="text-accent underline">
            politique de confidentialité
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
