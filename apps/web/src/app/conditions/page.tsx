import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Conditions d'utilisation · CornerGood",
};

/** The rules accepted at sign-up (ADR-031), in the words of the site. */
export default function TermsPage() {
  return (
    <LegalPage
      title="Conditions d'utilisation"
      current="terms"
      intro={
        <p>
          Les règles pour utiliser CornerGood et y présenter une activité. En
          créant un compte, vous les acceptez.
        </p>
      }
    >
      <LegalSection title="1. Le service">
        <p>
          CornerGood aide à trouver les activités et les lieux de quartier du
          Grand Lomé. Le service est gratuit, pour les visiteurs comme pour les
          professionnels. Chercher ne demande pas de compte.
        </p>
      </LegalSection>

      <LegalSection title="2. Votre compte">
        <ul>
          <li>Donnez votre vrai nom et un numéro qui est le vôtre.</li>
          <li>
            Gardez votre mot de passe pour vous : ce qui est fait avec votre
            compte est fait en votre nom.
          </li>
          <li>Vous pouvez supprimer votre compte à tout moment.</li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Ce que vous publiez">
        <p>
          Vous ne présentez que des activités que vous exercez, ou que vous avez
          le droit de présenter. Une fiche doit être :
        </p>
        <ul>
          <li>vraie : nom, services, horaires, numéros et lieu exacts ;</li>
          <li>à jour : corrigez-la quand quelque chose change ;</li>
          <li>
            respectueuse : ni insulte, ni contenu choquant, ni activité
            interdite par la loi.
          </li>
        </ul>
        <p>Pour les photos :</p>
        <ul>
          <li>
            publiez seulement des photos que vous avez le droit d&apos;utiliser
            ;
          </li>
          <li>
            ne montrez le visage de personne sans son accord, surtout pas celui
            d&apos;un enfant ;
          </li>
          <li>
            si vous travaillez chez vous, ne montrez ni votre façade, ni le
            numéro de votre maison.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="4. La vérification par l'équipe">
        <ul>
          <li>
            Chaque fiche, chaque photo et chaque modification d&apos;une fiche
            publiée est vérifiée par l&apos;équipe CornerGood avant d&apos;être
            visible.
          </li>
          <li>
            L&apos;équipe peut refuser une fiche ou une modification : elle en
            donne toujours la raison.
          </li>
          <li>
            Elle peut suspendre ou retirer une fiche qui ne respecte pas ces
            règles, par exemple après un signalement.
          </li>
          <li>
            La suppression d&apos;une fiche publiée est validée par un
            administrateur.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="5. Vos textes et vos photos">
        <p>
          Ils restent à vous. En les publiant, vous permettez à CornerGood de
          les afficher gratuitement sur le site, tant que la fiche est publiée.
        </p>
      </LegalSection>

      <LegalSection title="6. Les signalements">
        <p>
          Toute personne peut signaler une erreur sur une fiche, sans compte.
          L&apos;équipe vérifie chaque signalement.
        </p>
      </LegalSection>

      <LegalSection title="7. Ce que CornerGood ne garantit pas">
        <ul>
          <li>
            CornerGood met en relation : il ne participe pas aux échanges entre
            un visiteur et un professionnel, et ne garantit ni la qualité ni le
            prix d&apos;un service.
          </li>
          <li>
            Le service est un prototype : il peut être interrompu ou changer.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="8. Vos données">
        <p>
          Ce que nous recueillons et combien de temps : voir la{" "}
          <Link href="/confidentialite" className="text-accent underline">
            politique de confidentialité
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="9. Changements et loi applicable">
        <p>
          La date en haut de cette page change à chaque modification. Ces règles
          relèvent de la loi togolaise. En cas de désaccord, cherchons
          d&apos;abord une solution à l&apos;amiable ; à défaut, les tribunaux
          de Lomé sont compétents.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
