import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  LegalPage,
  LegalSection,
  PublisherContact,
} from "@/components/legal-page";
import { readPublisher } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Confidentialité · CornerGood",
};

/*
 * Every duration and every recipient below is what the code does (ADR-031):
 * change this page with the code. Durations: sessions 30 days
 * (session.service.ts), SMS codes 10 minutes then erased a day later
 * (otp.service.ts), sign-in counters erased after 2 days (throttle.service.ts),
 * report contacts after 12 months (maintenance.service.ts), backups 6 monthly
 * copies (deploy/backup.sh).
 */
export default async function PrivacyPage() {
  await connection();
  const publisher = readPublisher();
  return (
    <LegalPage
      title="Politique de confidentialité"
      current="privacy"
      intro={
        <p>
          Ce que CornerGood sait de vous, pourquoi, et combien de temps. Cette
          page applique la loi togolaise n° 2019-014 du 29 octobre 2019 relative
          à la protection des données à caractère personnel.
        </p>
      }
    >
      <LegalSection title="En bref">
        <ul>
          <li>Pour chercher une activité, aucun compte n&apos;est demandé.</li>
          <li>
            Aucune publicité, aucun outil de suivi, rien n&apos;est vendu.
          </li>
          <li>
            L&apos;adresse d&apos;une personne qui travaille chez elle
            n&apos;est jamais montrée.
          </li>
          <li>Vous pouvez supprimer votre compte vous-même, à tout moment.</li>
        </ul>
      </LegalSection>

      <LegalSection title="1. Qui est responsable">
        <p>{publisher.name}</p>
        {publisher.address && <p>{publisher.address}</p>}
        <PublisherContact publisher={publisher} />
      </LegalSection>

      <LegalSection title="2. Si vous cherchez une activité">
        <ul>
          <li>
            <strong>Autour de moi</strong> : si vous l&apos;acceptez, votre
            téléphone donne votre position. Elle sert à calculer les distances,
            puis elle est oubliée : elle n&apos;est pas enregistrée.
          </li>
          <li>
            <strong>Recherche à la voix</strong> : votre voix est transformée en
            texte par le service de votre navigateur (Google sur Chrome, Apple
            sur Safari). CornerGood ne reçoit que le texte.
          </li>
          <li>
            <strong>Signaler une erreur</strong> : nous gardons votre message
            et, seulement si vous le donnez, votre téléphone ou e-mail pour vous
            recontacter. Ce contact n&apos;est jamais affiché, et il est effacé
            au bout de 12 mois.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Si vous créez un compte professionnel">
        <ul>
          <li>
            <strong>Votre compte</strong> : nom, numéro de téléphone, e-mail si
            vous le donnez, et la date à laquelle vous avez accepté ces règles.
            Votre mot de passe est enregistré brouillé : personne, même
            l&apos;équipe, ne peut le lire.
          </li>
          <li>
            <strong>Vos fiches</strong> : nom de l&apos;activité, description,
            services, horaires, numéros et e-mail de contact, lieu et photos.
            Une fois la fiche publiée, ces informations sont visibles par tous :
            c&apos;est le but du service.
          </li>
          <li>
            <strong>Le lieu</strong> : pour une boutique ou un atelier, le point
            exact est public. Pour une activité à domicile, le public ne voit
            qu&apos;une zone d&apos;environ 550 mètres, jamais votre maison.
          </li>
          <li>
            <strong>Les photos</strong> : la position enregistrée dans la photo
            par le téléphone est retirée avant l&apos;envoi.
          </li>
          <li>
            <strong>Codes par SMS</strong> : pour débloquer un compte ou changer
            de mot de passe, un code vous est envoyé. Il est valable 10 minutes.
          </li>
        </ul>
        <p>
          Ces données servent à faire fonctionner votre compte et à présenter
          votre activité. Vous les confiez en acceptant ces règles à
          l&apos;inscription.
        </p>
      </LegalSection>

      <LegalSection title="4. Pour la sécurité de tous">
        <p>
          Pour bloquer ceux qui essaient de deviner les mots de passe, le
          serveur compte les essais par numéro et par adresse internet (IP). Ces
          compteurs sont effacés 2 jours après le dernier essai.
        </p>
      </LegalSection>

      <LegalSection title="5. Qui voit vos données">
        <ul>
          <li>Le public : seulement ce qu&apos;affiche une fiche publiée.</li>
          <li>
            L&apos;équipe CornerGood (modérateurs et administrateurs) : ce
            qu&apos;il faut pour vérifier les fiches et traiter les
            signalements, dont le point exact et votre numéro.
          </li>
          <li>
            Des prestataires techniques, uniquement pour ce qui suit. Certains
            sont hors du Togo.
            <ul className="mt-1">
              <li>
                L&apos;hébergeur du site
                {publisher.hosting ? ` (${publisher.hosting})` : ""}, qui garde
                le serveur et la base de données.
              </li>
              <li>
                Brevo (France), qui envoie les SMS : il reçoit votre numéro et
                le message.
              </li>
              <li>
                Cloudflare, qui garde les sauvegardes, chiffrées : il ne peut
                pas les lire.
              </li>
              <li>
                OpenStreetMap, qui fournit le fond de carte : il voit
                l&apos;adresse internet du téléphone et la zone affichée. Aucune
                carte n&apos;est montrée pour une activité à domicile.
              </li>
            </ul>
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="6. Combien de temps">
        <ul>
          <li>
            Compte : tant que vous le gardez. Quand vous le supprimez, votre
            nom, votre numéro et votre e-mail sont effacés tout de suite, et vos
            fiches retirées du site.
          </li>
          <li>Connexion sur un téléphone : 30 jours au plus.</li>
          <li>Codes SMS : effacés un jour après leur fin de validité.</li>
          <li>Contact laissé dans un signalement : 12 mois.</li>
          <li>
            Journal des décisions de l&apos;équipe (fiche publiée, refusée,
            supprimée) : gardé comme preuve. Après la suppression d&apos;un
            compte, il ne contient plus ni nom ni numéro.
          </li>
          <li>
            Sauvegardes chiffrées : une donnée effacée peut y rester
            jusqu&apos;à 6 mois, le temps que les anciennes copies soient
            remplacées.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="7. Cookies et mémoire du téléphone">
        <ul>
          <li>
            Un cookie de connexion, seulement si vous êtes connecté. Il ne
            contient qu&apos;un numéro tiré au hasard.
          </li>
          <li>Un cookie qui retient la langue choisie.</li>
          <li>
            Dans la mémoire du téléphone : le thème clair ou sombre, et le fait
            d&apos;avoir vu l&apos;accueil.
          </li>
        </ul>
        <p>
          Aucun cookie de publicité ni de mesure d&apos;audience : rien à
          accepter.
        </p>
      </LegalSection>

      <LegalSection title="8. Vos droits">
        <p>
          Vous pouvez demander à voir vos données, les corriger, vous opposer à
          leur utilisation ou les faire effacer.
        </p>
        <ul>
          <li>
            Corriger une fiche : depuis votre{" "}
            <Link href="/pro" className="text-accent underline">
              espace pro
            </Link>
            .
          </li>
          <li>
            Tout effacer :{" "}
            <Link href="/pro/compte" className="text-accent underline">
              Mon compte et mes données
            </Link>
            , puis « Supprimer définitivement mon compte ».
          </li>
          <li>
            Pour le reste, écrivez au responsable (point 1). Une réponse vous
            est donnée dans un délai d&apos;un mois.
          </li>
        </ul>
        <p>
          Si la réponse ne vous satisfait pas, vous pouvez saisir
          l&apos;Instance de protection des données à caractère personnel
          (IPDCP) du Togo.
        </p>
      </LegalSection>

      <LegalSection title="9. Changements">
        <p>
          La date en haut de cette page change à chaque modification. En cas de
          changement important, les professionnels inscrits en sont informés.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
