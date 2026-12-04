import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { getT } from "@/lib/lang";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t(
      "Conditions d'utilisation · CornerGood",
      "Terms of use · CornerGood",
    ),
  };
}

/** The rules accepted at sign-up (ADR-031), in the words of the site. */
export default async function TermsPage() {
  const t = await getT();
  return (
    <LegalPage
      title={t("Conditions d'utilisation", "Terms of use")}
      current="terms"
      intro={
        <p>
          {t(
            "Les règles pour utiliser CornerGood et y présenter une activité. En créant un compte, vous les acceptez.",
            "The rules for using CornerGood and presenting an activity on it. By creating an account, you accept them.",
          )}
        </p>
      }
    >
      <LegalSection title={t("1. Le service", "1. The service")}>
        <p>
          {t(
            "CornerGood aide à trouver les activités et les lieux de quartier du Grand Lomé. Le service est gratuit, pour les visiteurs comme pour les professionnels. Chercher ne demande pas de compte.",
            "CornerGood helps people find the activities and neighbourhood places of Greater Lomé. The service is free, for visitors and professionals alike. Searching needs no account.",
          )}
        </p>
      </LegalSection>

      <LegalSection title={t("2. Votre compte", "2. Your account")}>
        <ul>
          <li>
            {t(
              "Donnez votre vrai nom et un numéro qui est le vôtre.",
              "Give your real name and a number that is yours.",
            )}
          </li>
          <li>
            {t(
              "Gardez votre mot de passe pour vous : ce qui est fait avec votre compte est fait en votre nom.",
              "Keep your password to yourself: whatever is done with your account is done in your name.",
            )}
          </li>
          <li>
            {t(
              "Vous pouvez supprimer votre compte à tout moment.",
              "You can delete your account at any time.",
            )}
          </li>
        </ul>
      </LegalSection>

      <LegalSection title={t("3. Ce que vous publiez", "3. What you publish")}>
        <p>
          {t(
            "Vous ne présentez que des activités que vous exercez, ou que vous avez le droit de présenter. Une fiche doit être :",
            "Only present activities you carry out, or that you have the right to present. A listing must be:",
          )}
        </p>
        <ul>
          <li>
            {t(
              "vraie : nom, services, horaires, numéros et lieu exacts ;",
              "true: accurate name, services, opening hours, numbers and place;",
            )}
          </li>
          <li>
            {t(
              "à jour : corrigez-la quand quelque chose change ;",
              "up to date: correct it when something changes;",
            )}
          </li>
          <li>
            {t(
              "respectueuse : ni insulte, ni contenu choquant, ni activité interdite par la loi.",
              "respectful: no insults, no shocking content, no activity forbidden by law.",
            )}
          </li>
        </ul>
        <p>{t("Pour les photos :", "For photos:")}</p>
        <ul>
          <li>
            {t(
              "publiez seulement des photos que vous avez le droit d'utiliser ;",
              "only publish photos you have the right to use;",
            )}
          </li>
          <li>
            {t(
              "ne montrez le visage de personne sans son accord, surtout pas celui d'un enfant ;",
              "do not show anyone's face without their consent, above all not a child's;",
            )}
          </li>
          <li>
            {t(
              "si vous travaillez chez vous, ne montrez ni votre façade, ni le numéro de votre maison.",
              "if you work from home, show neither the front of your house nor its number.",
            )}
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        title={t("4. La vérification par l'équipe", "4. Checking by the team")}
      >
        <ul>
          <li>
            {t(
              "Chaque fiche, chaque photo et chaque modification d'une fiche publiée est vérifiée par l'équipe CornerGood avant d'être visible.",
              "Every listing, every photo and every change to a published listing is checked by the CornerGood team before it is visible.",
            )}
          </li>
          <li>
            {t(
              "L'équipe peut refuser une fiche ou une modification : elle en donne toujours la raison.",
              "The team may refuse a listing or a change: it always gives the reason.",
            )}
          </li>
          <li>
            {t(
              "Elle peut suspendre ou retirer une fiche qui ne respecte pas ces règles, par exemple après un signalement.",
              "It may suspend or remove a listing that breaks these rules, for example after a report.",
            )}
          </li>
          <li>
            {t(
              "La suppression d'une fiche publiée est validée par un administrateur.",
              "Deleting a published listing is approved by an administrator.",
            )}
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        title={t("5. Vos textes et vos photos", "5. Your texts and photos")}
      >
        <p>
          {t(
            "Ils restent à vous. En les publiant, vous permettez à CornerGood de les afficher gratuitement sur le site, tant que la fiche est publiée.",
            "They remain yours. By publishing them, you allow CornerGood to show them free of charge on the site, as long as the listing is published.",
          )}
        </p>
      </LegalSection>

      <LegalSection title={t("6. Les signalements", "6. Reports")}>
        <p>
          {t(
            "Toute personne peut signaler une erreur sur une fiche, sans compte. L'équipe vérifie chaque signalement.",
            "Anyone can report a mistake on a listing, without an account. The team checks every report.",
          )}
        </p>
      </LegalSection>

      <LegalSection
        title={t(
          "7. Ce que CornerGood ne garantit pas",
          "7. What CornerGood does not guarantee",
        )}
      >
        <ul>
          <li>
            {t(
              "CornerGood met en relation : il ne participe pas aux échanges entre un visiteur et un professionnel, et ne garantit ni la qualité ni le prix d'un service.",
              "CornerGood puts people in touch: it takes no part in dealings between a visitor and a professional, and guarantees neither the quality nor the price of a service.",
            )}
          </li>
          <li>
            {t(
              "Le service est un prototype : il peut être interrompu ou changer.",
              "The service is a prototype: it may be interrupted or change.",
            )}
          </li>
        </ul>
      </LegalSection>

      <LegalSection title={t("8. Vos données", "8. Your data")}>
        <p>
          {t(
            "Ce que nous recueillons et combien de temps : voir la ",
            "What we collect and for how long: see the ",
          )}
          <Link href="/confidentialite" className="text-accent underline">
            {t("politique de confidentialité", "privacy policy")}
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection
        title={t(
          "9. Changements et loi applicable",
          "9. Changes and applicable law",
        )}
      >
        <p>
          {t(
            "La date en haut de cette page change à chaque modification. Ces règles relèvent de la loi togolaise. En cas de désaccord, cherchons d'abord une solution à l'amiable ; à défaut, les tribunaux de Lomé sont compétents.",
            "The date at the top of this page changes with every update. These rules are governed by Togolese law. In case of disagreement, let us first look for an amicable solution; failing that, the courts of Lomé have jurisdiction.",
          )}
        </p>
      </LegalSection>
    </LegalPage>
  );
}
