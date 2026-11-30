/*
 * The words of the visual screens (home, navigation, cards, filters,
 * listing actions, first visit), in one place. Only French for now; English
 * and Ewe will be other objects of the same shape (UiText), chosen by the
 * visitor, without touching the components. Short words on purpose: each
 * sits next to an icon that already says most of it.
 */

export const fr = {
  home: {
    where: "Grand Lomé",
    greeting: "Que cherchez-vous aujourd'hui ?",
    searchLabel: "Que cherchez-vous ?",
    searchPlaceholder: "Un nom, un service, une activité…",
    searchButton: "Chercher",
    suggestions: "Activités",
    aroundMe: "Autour de moi",
    aroundMeHint: "Voir ce qui est près de vous",
    locating: "Recherche de votre position…",
    orCommune: "Ou choisissez une commune",
    allCommunes: "Choisir une commune",
    categories: "Activités et services",
    community: "Structures du quartier",
    discover: "À découvrir",
    discoverEmpty: "Les premières fiches arrivent bientôt.",
    mapTitle: "La carte",
    mapHint: "Voir les activités sur la carte",
    proTitle: "Vous avez une activité ?",
    proText:
      "Créez sa fiche gratuitement : elle sera visible après vérification par l'équipe.",
    proSignUp: "Créer un compte pro",
    proSpace: "Espace pro",
  },
  nav: {
    label: "Navigation principale",
    home: "Accueil",
    explore: "Explorer",
    map: "Carte",
    profile: "Profil",
  },
  card: {
    open: "Ouvert",
    closed: "Fermé",
    verified: "Vérifiée",
    see: "Voir",
    mobile: "Se déplace",
    homeBased: "À domicile",
  },
  filters: {
    label: "Filtres",
    openNow: "Ouvert maintenant",
    nearest: "Le plus proche",
    services: "Services",
    allServices: "Tous les services",
  },
  views: { label: "Affichage des résultats", list: "Liste", map: "Carte" },
  explore: { title: "Explorer", results: "Recherche" },
  listing: {
    back: "Retour",
    welcome: "Bienvenue chez",
    locatedIn: "Situé à",
    readMore: "Lire la suite",
    readLess: "Réduire",
    allServices: (count: number) => `Voir les ${count} services`,
    fewerServices: "Moins de services",
    call: "Appeler",
    whatsapp: "WhatsApp",
    location: "Où ?",
    hours: "Horaires",
    photos: "Photos",
    share: "Partager",
    shareCopied: "Lien copié",
    directions: "Itinéraire",
    openUntil: (time: string) => `Ouvert · ferme à ${time}`,
    closedOpensAt: (time: string) => `Fermé · ouvre à ${time}`,
    closedToday: "Fermé aujourd'hui",
    midnight: "minuit",
  },
  onboarding: {
    label: "Bienvenue sur CornerGood",
    steps: [
      {
        title: "Découvrir",
        text: "Trouvez les activités et les services autour de vous.",
      },
      {
        title: "Explorer",
        text: "Touchez une image pour voir les lieux de cette activité.",
      },
      {
        title: "Contacter",
        text: "Appelez ou écrivez sur WhatsApp, directement.",
      },
    ],
    next: "Suivant",
    start: "Commencer",
    skip: "Passer",
  },
};

export type UiText = typeof fr;

/** The words in use. A language choice will pick another object here. */
export const ui: UiText = fr;
