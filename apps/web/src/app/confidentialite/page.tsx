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
  return { title: t("Confidentialité · CornerGood", "Privacy · CornerGood") };
}

/*
 * Every duration and every recipient below is what the code does (ADR-031):
 * change this page with the code, in both languages. Durations: sessions 30
 * days (session.service.ts), SMS codes 10 minutes then erased a day later
 * (otp.service.ts), sign-in counters erased after 2 days (throttle.service.ts),
 * report contacts after 12 months (maintenance.service.ts), backups 6 monthly
 * copies (deploy/backup.sh). The team (ADR-100 to ADR-102): sessions 12 hours,
 * the phrase sealed and erased with the account. The measure of use
 * (ADR-104): the words searched 90 days (usage-input.ts), then weekly totals. Never the address of the
 * team sign-in here. A change that concerns only the team keeps the date: the
 * date is the version the professionals accept (ADR-089).
 */
export default async function PrivacyPage() {
  await connection();
  const t = await getT();
  const publisher = readPublisher();
  const link = "text-accent underline";
  return (
    <LegalPage
      title={t("Politique de confidentialité", "Privacy policy")}
      current="privacy"
      intro={
        <p>
          {t(
            "Ce que CornerGood sait de vous, pourquoi, et combien de temps. Cette page applique la loi togolaise n° 2019-014 du 29 octobre 2019 relative à la protection des données à caractère personnel.",
            "What CornerGood knows about you, why, and for how long. This page applies Togolese law no. 2019-014 of 29 October 2019 on the protection of personal data.",
          )}
        </p>
      }
    >
      <LegalSection title={t("En bref", "In short")}>
        <ul>
          <li>
            {t(
              "Pour chercher une activité, aucun compte n'est demandé.",
              "No account is needed to search for an activity.",
            )}
          </li>
          <li>
            {t(
              "Aucune publicité, aucun outil de suivi d'une autre entreprise, rien n'est vendu.",
              "No advertising, no tracking tool from another company, nothing is sold.",
            )}
          </li>
          <li>
            {t(
              "L'adresse d'une personne qui travaille chez elle n'est jamais montrée.",
              "The address of someone who works from home is never shown.",
            )}
          </li>
          <li>
            {t(
              "Vous pouvez supprimer votre compte vous-même, à tout moment.",
              "You can delete your account yourself, at any time.",
            )}
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        title={t("1. Qui est responsable", "1. Who is responsible")}
      >
        <PublisherName publisher={publisher} t={t} />
        {publisher.address && <p>{publisher.address}</p>}
        <PublisherContact publisher={publisher} t={t} />
      </LegalSection>

      <LegalSection
        title={t(
          "2. Si vous cherchez une activité",
          "2. If you search for an activity",
        )}
      >
        <ul>
          <li>
            {t(
              <>
                <strong>Autour de moi</strong> : si vous l&apos;acceptez, votre
                téléphone donne votre position. Elle sert à calculer les
                distances, puis elle est oubliée : elle n&apos;est pas
                enregistrée. Sur la carte, le point bleu « vous êtes ici » et
                les distances sont calculés dans votre téléphone : votre
                position exacte n&apos;en sort pas.
              </>,
              <>
                <strong>Around me</strong>: if you allow it, your phone gives
                your position. It is used to work out distances, then forgotten:
                it is not stored. On the map, the blue “you are here” dot and
                the distances are worked out in your phone: your exact position
                does not leave it.
              </>,
            )}
          </li>
          <li>
            {t(
              <>
                <strong>Recherche à la voix</strong> : votre voix est
                transformée en texte par le service de votre navigateur (Google
                sur Chrome, Apple sur Safari). CornerGood ne reçoit que le
                texte.
              </>,
              <>
                <strong>Voice search</strong>: your voice is turned into text by
                your browser&apos;s service (Google on Chrome, Apple on Safari).
                CornerGood only receives the text.
              </>,
            )}
          </li>
          <li>
            {t(
              <>
                <strong>Mesure anonyme de l&apos;usage</strong> : pour savoir ce
                qui est cherché et quels acteurs manquent, CornerGood compte,
                sans savoir qui vous êtes : les mots cherchés (les chiffres
                masqués), la catégorie et la commune choisies, le nombre de
                résultats, les boutons de contact touchés sur une fiche
                (appeler, WhatsApp, itinéraire, site), et une visite par semaine
                avec sa provenance (affiche, lien partagé, moteur de recherche).
                Aucun compte, aucune adresse internet, aucune position :
                seulement le jour.
              </>,
              <>
                <strong>Anonymous measure of use</strong>: to know what is
                searched and which actors are missing, CornerGood counts,
                without knowing who you are: the words searched (digits masked),
                the category and commune chosen, the number of results, the
                contact buttons tapped on a listing (call, WhatsApp, directions,
                website), and one visit a week with where it comes from (poster,
                shared link, search engine). No account, no internet address, no
                position: only the day.
              </>,
            )}
          </li>
          <li>
            {t(
              <>
                <strong>Signaler une erreur</strong> : nous gardons votre
                message et, seulement si vous le donnez, votre téléphone ou
                e-mail pour vous recontacter. Ce contact n&apos;est jamais
                affiché, et il est effacé au bout de 12 mois.
              </>,
              <>
                <strong>Reporting a mistake</strong>: we keep your message and,
                only if you give it, your phone number or e-mail to get back to
                you. This contact is never shown, and it is erased after 12
                months.
              </>,
            )}
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        title={t(
          "3. Si vous créez un compte professionnel",
          "3. If you create a professional account",
        )}
      >
        <ul>
          <li>
            {t(
              <>
                <strong>Votre compte</strong> : nom, numéro de téléphone, e-mail
                si vous le donnez, et la date à laquelle vous avez accepté ces
                règles. Votre mot de passe est enregistré brouillé : personne,
                même l&apos;équipe, ne peut le lire.
              </>,
              <>
                <strong>Your account</strong>: name, phone number, e-mail if you
                give it, and the date you accepted these rules. Your password is
                stored scrambled: nobody, not even the team, can read it.
              </>,
            )}
          </li>
          <li>
            {t(
              <>
                <strong>Vos fiches</strong> : nom de l&apos;activité,
                description, services, horaires, numéros, e-mail et liens de
                contact, lieu et photos. Une fois la fiche publiée, ces
                informations sont visibles par tous : c&apos;est le but du
                service.
              </>,
              <>
                <strong>Your listings</strong>: name of the activity,
                description, services, opening hours, contact numbers, e-mail
                and links, place and photos. Once the listing is published, this
                information is visible to everyone: that is what the service is
                for.
              </>,
            )}
          </li>
          <li>
            {t(
              <>
                <strong>Le lieu</strong> : pour une boutique ou un atelier, le
                point exact est public. Pour une activité à domicile, le public
                ne voit qu&apos;une zone d&apos;environ 550 mètres, jamais votre
                maison.
              </>,
              <>
                <strong>The place</strong>: for a shop or a workshop, the exact
                point is public. For an activity run from home, the public only
                sees an area of about 550 metres, never your house.
              </>,
            )}
          </li>
          <li>
            {t(
              <>
                <strong>Les photos</strong> : la position enregistrée dans la
                photo par le téléphone est retirée avant l&apos;envoi.
              </>,
              <>
                <strong>Photos</strong>: the position the phone saves in the
                photo is removed before it is sent.
              </>,
            )}
          </li>
          <li>
            {t(
              <>
                <strong>Codes par SMS</strong> : pour débloquer un compte ou
                changer de mot de passe, un code vous est envoyé. Il est valable
                10 minutes.
              </>,
              <>
                <strong>SMS codes</strong>: to unlock an account or change your
                password, a code is sent to you. It is valid for 10 minutes.
              </>,
            )}
          </li>
        </ul>
        <p>
          {t(
            "Ces données servent à faire fonctionner votre compte et à présenter votre activité. Vous les confiez en acceptant ces règles à l'inscription.",
            "This data is used to run your account and to present your activity. You entrust it to us by accepting these rules when you sign up.",
          )}
        </p>
      </LegalSection>

      <LegalSection
        title={t("4. Pour la sécurité de tous", "4. For everyone's safety")}
      >
        <p>
          {t(
            "Pour bloquer ceux qui essaient de deviner les mots de passe, le serveur compte les essais par numéro et par adresse internet (IP). Ces compteurs sont effacés 2 jours après le dernier essai.",
            "To block people trying to guess passwords, the server counts attempts per number and per internet address (IP). These counters are erased 2 days after the last attempt.",
          )}
        </p>
        <p>
          {t(
            "Les comptes de l'équipe CornerGood (modérateurs et administrateurs) sont mieux protégés : pour se connecter, il faut aussi un code reçu par e-mail ou par SMS. Chaque membre choisit une phrase secrète, gardée chiffrée, qui ouvre chaque message de sécurité qu'il reçoit : le code, une alerte quand quelqu'un essaie d'entrer dans son compte, et un avis après chaque connexion. Les essais visant son compte sont comptés, sans jamais le bloquer.",
            "The accounts of the CornerGood team (moderators and administrators) are better protected: signing in also takes a code received by e-mail or SMS. Each member chooses a secret phrase, kept encrypted, that opens every security message they receive: the code, an alert when someone tries to enter their account, and a notice after each sign-in. Attempts aimed at their account are counted, without ever blocking it.",
          )}
        </p>
      </LegalSection>

      <LegalSection
        title={t("5. Qui voit vos données", "5. Who sees your data")}
      >
        <ul>
          <li>
            {t(
              "Le public : seulement ce qu'affiche une fiche publiée.",
              "The public: only what a published listing shows.",
            )}
          </li>
          <li>
            {t(
              "La mesure de l'usage reste sur le serveur de CornerGood : aucun service d'une autre entreprise ne la reçoit, et l'équipe n'en voit que des totaux.",
              "The measure of use stays on CornerGood's server: no service of another company receives it, and the team only sees totals.",
            )}
          </li>
          <li>
            {t(
              "L'équipe CornerGood (modérateurs et administrateurs) : ce qu'il faut pour vérifier les fiches et traiter les signalements, dont le point exact et votre numéro.",
              "The CornerGood team (moderators and administrators): what is needed to check listings and handle reports, including the exact point and your number.",
            )}
          </li>
          <li>
            {t(
              "Des prestataires techniques, uniquement pour ce qui suit. Certains sont hors du Togo.",
              "Technical providers, only for what follows. Some are outside Togo.",
            )}
            <ul className="mt-1">
              <li>
                {t(
                  `L'hébergeur du site${publisher.hosting ? ` (${publisher.hosting})` : ""}, qui garde le serveur et la base de données.`,
                  `The site's host${publisher.hosting ? ` (${publisher.hosting})` : ""}, which keeps the server and the database.`,
                )}
              </li>
              <li>
                {t(
                  "Koonexia, qui envoie les codes par SMS ou par WhatsApp : il reçoit votre numéro et le message. Un code envoyé par WhatsApp passe aussi par WhatsApp (Meta).",
                  "Koonexia, which sends the codes by SMS or WhatsApp: it receives your number and the message. A code sent by WhatsApp also goes through WhatsApp (Meta).",
                )}
              </li>
              <li>
                {t(
                  "Resend (États-Unis), qui envoie les e-mails à l'équipe CornerGood (alertes sur les fiches, codes de connexion, messages de sécurité) : il reçoit l'adresse du membre de l'équipe et le contenu du message.",
                  "Resend (United States), which sends the e-mails to the CornerGood team (alerts about listings, sign-in codes, security messages): it receives the team member's address and the content of the message.",
                )}
              </li>
              <li>
                {t(
                  "Cloudflare, qui garde les sauvegardes, chiffrées : il ne peut pas les lire.",
                  "Cloudflare, which keeps the backups, encrypted: it cannot read them.",
                )}
              </li>
              <li>
                {t(
                  "OpenStreetMap, qui fournit le fond de carte : il voit l'adresse internet du téléphone et la zone affichée. Aucune carte n'est montrée pour une activité à domicile.",
                  "OpenStreetMap, which provides the map: it sees the phone's internet address and the area shown. No map is shown for an activity run from home.",
                )}
              </li>
            </ul>
          </li>
        </ul>
      </LegalSection>

      <LegalSection title={t("6. Combien de temps", "6. How long")}>
        <ul>
          <li>
            {t(
              "Compte : tant que vous le gardez. Quand vous le supprimez, votre nom, votre numéro et votre e-mail sont effacés tout de suite, et vos fiches retirées du site.",
              "Account: as long as you keep it. When you delete it, your name, number and e-mail are erased at once, and your listings are taken off the site.",
            )}
          </li>
          <li>
            {t(
              "Connexion sur un téléphone : 30 jours au plus.",
              "Staying signed in on a phone: 30 days at most.",
            )}
          </li>
          <li>
            {t(
              "Connexion d'un membre de l'équipe : 12 heures au plus. Sa phrase secrète est effacée avec son compte.",
              "A team member staying signed in: 12 hours at most. Their secret phrase is erased with their account.",
            )}
          </li>
          <li>
            {t(
              "Codes reçus par SMS ou par e-mail : effacés un jour après leur fin de validité.",
              "Codes received by SMS or e-mail: erased one day after they expire.",
            )}
          </li>
          <li>
            {t(
              "Contact laissé dans un signalement : 12 mois.",
              "Contact left in a report: 12 months.",
            )}
          </li>
          <li>
            {t(
              "Mots cherchés : 90 jours, puis seulement leur nombre par semaine. Les autres chiffres de l'usage, qui ne disent rien de vous, sont gardés.",
              "Words searched: 90 days, then only their number per week. The other figures of use, which tell nothing about you, are kept.",
            )}
          </li>
          <li>
            {t(
              "Journal des décisions de l'équipe (fiche publiée, refusée, supprimée) : gardé comme preuve. Après la suppression d'un compte, il ne contient plus ni nom ni numéro.",
              "Log of the team's decisions (listing published, refused, deleted): kept as evidence. Once an account is deleted, it no longer holds any name or number.",
            )}
          </li>
          <li>
            {t(
              "Sauvegardes chiffrées : une donnée effacée peut y rester jusqu'à 6 mois, le temps que les anciennes copies soient remplacées.",
              "Encrypted backups: erased data may remain there for up to 6 months, until the old copies are replaced.",
            )}
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        title={t(
          "7. Cookies et mémoire du téléphone",
          "7. Cookies and phone storage",
        )}
      >
        <ul>
          <li>
            {t(
              "Un cookie de connexion, seulement si vous êtes connecté. Il ne contient qu'un numéro tiré au hasard.",
              "A sign-in cookie, only if you are signed in. It only holds a random number.",
            )}
          </li>
          <li>
            {t(
              "Un cookie qui retient la langue choisie.",
              "A cookie that remembers the language you chose.",
            )}
          </li>
          <li>
            {t(
              "Dans la mémoire du téléphone : le thème clair ou sombre, le fait d'avoir vu l'accueil, celui d'avoir fermé la proposition d'installer l'application, et la semaine de votre dernière visite (pour savoir si vous revenez d'une semaine à l'autre, sans que le serveur puisse relier vos visites).",
              "In the phone's storage: the light or dark theme, whether you have seen the welcome screens, whether you closed the offer to install the app, and the week of your last visit (to know whether you come back from one week to the next, without the server being able to link your visits).",
            )}
          </li>
        </ul>
        <p>
          {t(
            "Aucun cookie de publicité ni de mesure d'audience : rien à accepter. La mesure anonyme de l'usage n'utilise aucun cookie.",
            "No advertising or audience measurement cookies: nothing to accept. The anonymous measure of use uses no cookie.",
          )}
        </p>
      </LegalSection>

      <LegalSection title={t("8. Vos droits", "8. Your rights")}>
        <p>
          {t(
            "Vous pouvez demander à voir vos données, les corriger, vous opposer à leur utilisation ou les faire effacer.",
            "You can ask to see your data, correct it, object to its use or have it erased.",
          )}
        </p>
        <ul>
          <li>
            {t(
              "Corriger une fiche : depuis votre ",
              "Correct a listing: from your ",
            )}
            <Link href="/pro" className={link}>
              {t("espace pro", "professional space")}
            </Link>
            .
          </li>
          <li>
            {t("Tout effacer : ", "Erase everything: ")}
            <Link href="/pro/compte" className={link}>
              {t("Mon compte et mes données", "My account and my data")}
            </Link>
            {t(
              ", puis « Supprimer définitivement mon compte ».",
              ", then “Permanently delete my account”.",
            )}
          </li>
          <li>
            {t(
              "Pour le reste, écrivez au responsable (point 1). Une réponse vous est donnée dans un délai d'un mois.",
              "For anything else, write to the person responsible (point 1). You will get an answer within one month.",
            )}
          </li>
        </ul>
        <p>
          {t(
            "Si la réponse ne vous satisfait pas, vous pouvez saisir l'Instance de protection des données à caractère personnel (IPDCP) du Togo.",
            "If the answer does not satisfy you, you can refer the matter to Togo's personal data protection authority (IPDCP).",
          )}
        </p>
      </LegalSection>

      <LegalSection title={t("9. Changements", "9. Changes")}>
        <p>
          {t(
            "La date en haut de cette page change à chaque modification qui concerne les professionnels. En cas de changement important, les professionnels inscrits en sont informés.",
            "The date at the top of this page changes with every update that concerns professionals. In case of a major change, registered professionals are informed.",
          )}
        </p>
      </LegalSection>
    </LegalPage>
  );
}
