/*
 * The words of the screens a visitor sees (ADR-066, ADR-067), in French and
 * English, the same shape for both (UiText): the components never hold a
 * sentence, they ask this file. Ewe will be one more object of this shape.
 * Short words on purpose: each sits next to an icon that already says most
 * of it. The professionals' space and the back-office are bilingual too
 * (ADR-070): their sentences sit where they are used, as t("…", "…") pairs
 * (translator below). The API writes its messages in French (ADR-056) and
 * translates them when the language cookie asks for English.
 */

import type { Day } from "./listings";

export type Lang = "fr" | "en";
export const LANGS: Lang[] = ["fr", "en"];
/** The visitor's choice, read by the server to write the page in it. */
export const LANG_COOKIE = "cornergood-lang";

export function isLang(value: unknown): value is Lang {
  return value === "fr" || value === "en";
}

export const fr = {
  lang: "fr" as Lang,
  home: {
    where: "Grand Lomé",
    greeting: "Que cherchez-vous aujourd'hui ?",
    searchLabel: "Que cherchez-vous ?",
    searchPlaceholder: "Un nom, un service, une activité…",
    searchButton: "Chercher",
    suggestions: "Activités",
    locating: "Recherche de votre position…",
    allCommunes: "Choisir une commune",
    categories: "Activités et services",
    community: "Structures du quartier",
    tabActivities: "Activités",
    tabPlaces: "Lieux du quartier",
    discover: "À découvrir",
    discoverEmpty: "Les premières fiches arrivent bientôt.",
    seeAll: "Tout voir",
    mapTitle: "La carte",
    mapHint: "Voir les activités sur la carte",
    proTitle: "Vous avez une activité ?",
    proText:
      "Créez sa fiche gratuitement : elle sera visible après vérification par l'équipe.",
    proSignUp: "Créer un compte pro",
    proFree: "Inscrivez-la, c'est gratuit",
    proCta: "Inscrire",
    proSpace: "Espace pro",
  },
  nav: {
    label: "Navigation principale",
    home: "Accueil",
    explore: "Explorer",
    map: "Carte",
    profile: "Profil",
  },
  prefs: {
    button: "Réglages",
    title: "Réglages",
    language: "Langue",
    theme: "Thème",
    light: "Clair",
    dark: "Sombre",
    system: "Système",
    systemHint: "Suit le réglage du téléphone.",
    close: "Fermer",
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
  search: {
    label: "Que cherchez-vous ?",
    placeholder: "Couturière, écran de téléphone, pharmacie…",
    activity: "Activité",
    allActivities: "Toutes",
    wholeCategory: (name: string) => `Toute la catégorie ${name}`,
    commune: "Commune",
    allCommunes: "Tout le Grand Lomé",
    service: "Service",
    allServices: "Tous les services",
    aroundPosition: "Autour de ma position",
    remove: "Retirer",
    submit: "Rechercher",
    locating: "Position…",
    needCriterion:
      "Tapez au moins 2 lettres, ou choisissez une activité ou une commune.",
    pickActivity: "Choisir une activité",
    pickCommune: "Choisir une commune",
    pickService: "Choisir un service",
    anyActivity: "Toutes les activités",
    close: "Fermer",
    back: "Retour aux activités",
    choices: (count: number) => `${count} choix`,
  },
  results: {
    count: (total: number) =>
      total <= 1 ? `${total} résultat` : `${total} résultats`,
    loading: "Recherche en cours…",
    none: "Aucune activité trouvée.",
    noneHint: "Essayez un autre mot, une autre commune, ou retirez un critère.",
    failed: "La recherche n'a pas abouti. Réessayez dans un instant.",
    offline: "Pas de connexion. Vérifiez le réseau, puis réessayez.",
    previous: "Page précédente",
    next: "Page suivante",
    page: (page: number, last: number) => `Page ${page} sur ${last}`,
    savedCopy: (when: string) => `Hors ligne : résultats enregistrés ${when}.`,
  },
  map: {
    label: "Carte des résultats",
    loading: "Recherche dans la zone…",
    none: "Aucune activité dans cette zone. Déplacez la carte ou dézoomez.",
    partial: (shown: number, total: number) =>
      `Les ${shown} premières sur ${total} : zoomez pour voir les autres.`,
    all: (count: string) => `${count} dans cette zone.`,
    legend:
      "Dessin de l'activité : lieu fixe. Cercle : activité à domicile, montrée par son secteur. Les activités qui se déplacent n'apparaissent que dans la liste.",
    failed:
      "La carte ne peut pas s'afficher sur cet appareil ou sans réseau. Utilisez la liste.",
    see: "Voir la fiche",
    homeSector: "À domicile (secteur)",
    locate: "Me situer",
    locateHint: "Touchez « Me situer » pour voir où vous êtes.",
    hereYouAre: (precision: string) =>
      `Vous êtes au point bleu, à ${precision} près. Touchez une activité pour voir sa distance.`,
    away: (distance: string) => `À ${distance} de vous, à vol d'oiseau`,
    awayAbout: (distance: string) => `À environ ${distance} de vous`,
    osmUnverified: "Lieu OpenStreetMap, non vérifié par CornerGood.",
    osmClaim: "Votre activité ? Créez sa fiche",
    osmLegend:
      "Petit rond blanc, en zoomant : lieu connu d'OpenStreetMap, pas encore sur CornerGood. Touchez-le pour l'itinéraire.",
    legendTitle: "Légende",
    closeCard: "Fermer la carte",
  },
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
    shareText: (name: string, category: string) =>
      `${name} · ${category} sur CornerGood`,
    directions: "Itinéraire",
    openUntil: (time: string) => `Ouvert · ferme à ${time}`,
    closedOpensAt: (time: string) => `Fermé · ouvre à ${time}`,
    closedToday: "Fermé aujourd'hui",
    midnight: "minuit",
    community: "Lieu communautaire",
    verified: "Informations vérifiées par CornerGood",
    verifiedOn: (date: string) =>
      `Informations vérifiées par CornerGood le ${date}`,
    mapTitle: "Localisation",
    servicesTitle: "Services",
    hoursTitle: "Horaires",
    practical: "Infos pratiques",
    wholeWeek: "Toute la semaine",
    nearbyTitle: "Près d'ici",
    area: "Grand Lomé",
    homeBased: "À domicile : l'adresse exacte se demande par téléphone.",
    mobile: "Se déplace chez ses clients.",
    sectorOf: (name: string) => `Secteur de ${name}`,
    placeOf: (name: string) => `Emplacement de ${name}`,
    photo: (name: string) => `Photo : ${name}`,
    photoN: (n: number, name: string) => `Photo ${n} : ${name}`,
    gallery: "carrousel",
    galleryOf: (name: string) => `Photos de ${name}`,
    enlarge: (n: number, total: number) =>
      `Agrandir la photo ${n} sur ${total}`,
    tapToEnlarge: "Touchez pour agrandir",
    previousPhoto: "Photo précédente",
    nextPhoto: "Photo suivante",
    showPhoto: (n: number) => `Voir la photo ${n}`,
    photoOf: (n: number, total: number) => `photo ${n} sur ${total}`,
    closePhotos: "Fermer les photos",
    website: "Site web",
    openLink: (where: string, what: string) =>
      `${where} : ${what} (s'ouvre dans un nouvel onglet)`,
    updated: (date: string) => `Mise à jour le ${date}`,
    notFoundTitle: "Fiche introuvable · CornerGood",
    metaDescription: (category: string, where: string) =>
      `${category}${where ? ` à ${where}` : ""}. Sur CornerGood, les activités du Grand Lomé.`,
    mapFailed:
      "La carte ne peut pas s'afficher sur cet appareil ou sans réseau.",
  },
  days: {
    mon: "Lundi",
    tue: "Mardi",
    wed: "Mercredi",
    thu: "Jeudi",
    fri: "Vendredi",
    sat: "Samedi",
    sun: "Dimanche",
  } as Record<Day, string>,
  hoursCaption: "Horaires d'ouverture",
  closedDay: "Fermé",
  today: "Aujourd'hui",
  hoursUnknown: "Non précisé",
  report: {
    open: "Signaler une erreur sur cette fiche",
    title: "Signaler une erreur",
    reasonLegend: "Qu'est-ce qui ne va pas ?",
    reasons: {
      WRONG_INFO: "Une information est fausse (téléphone, description…)",
      CLOSED: "L'activité a fermé",
      WRONG_LOCATION: "Le lieu est mal placé",
      DUPLICATE: "Cette activité a déjà une autre fiche",
      INAPPROPRIATE: "Le contenu est inapproprié",
      OTHER: "Autre chose",
    } as Record<string, string>,
    describe: "Expliquez en quelques mots",
    contact: "Votre téléphone ou e-mail (facultatif)",
    contactHint:
      "Seulement si vous acceptez que l'équipe vous recontacte. Il n'est jamais affiché.",
    send: "Envoyer le signalement",
    sending: "Envoi…",
    thanks: "Merci. L'équipe CornerGood va vérifier cette fiche.",
    failed: "Une erreur est survenue. Réessayez.",
    offline: "Connexion impossible. Vérifiez votre réseau et réessayez.",
  },
  voice: {
    start: "Parler",
    startLabel: "Dire ce que vous cherchez",
    listening: "Je vous écoute… parlez maintenant.",
    stop: "Arrêter",
    privacy:
      "Votre voix est transcrite par le service de votre navigateur (Google sur Chrome), puis la recherche part.",
    refused:
      "Le micro est refusé. Autorisez-le dans les réglages du navigateur, ou écrivez votre recherche.",
    noSpeech: "Je n'ai rien entendu. Touchez le micro et parlez.",
    network:
      "La recherche vocale demande une connexion. Écrivez votre recherche.",
    failed: "La recherche vocale n'a pas marché. Écrivez votre recherche.",
  },
  geo: {
    unsupported:
      "Ce navigateur ne donne pas la position. Choisissez la commune dans la liste.",
    refused:
      "L'accès à la position est refusé. Autorisez-le dans les réglages du navigateur, puis réessayez.",
    timeout:
      "La position n'a pas été trouvée à temps. Placez-vous dehors, à découvert, puis réessayez.",
    unavailable:
      "La position n'est pas disponible. Vérifiez que la localisation du téléphone est activée.",
  },
  offline: {
    page: (when: string) =>
      `Hors ligne : page enregistrée ${when}. Elle a pu changer depuis.`,
    when: (day: string, month: string, hour: string, minute: string) =>
      `le ${day}/${month} à ${hour}:${minute}`,
  },
  /** "8 h", "14 h 30", as written in Lomé. */
  time: (time: string) => {
    const [hours, minutes] = time.split(":");
    return `${Number(hours)} h${minutes === "00" ? "" : ` ${minutes}`}`;
  },
  /** "650 m", "1,2 km", "12 km". */
  distance: (metres: number) => {
    if (metres < 1000) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
    const km = metres / 1000;
    return km < 10
      ? `${km.toFixed(1).replace(".", ",")} km`
      : `${Math.round(km)} km`;
  },
  /** First-level categories by slug; the API gives the French names. */
  legal: {
    nav: "Informations légales",
    notice: "Mentions légales",
    privacy: "Confidentialité",
    terms: "Conditions d'utilisation",
    updated: "Mise à jour le",
    frenchOnly: "",
  },
  categories: {} as Record<string, string>,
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

export const en: UiText = {
  lang: "en",
  home: {
    where: "Greater Lomé",
    greeting: "What are you looking for today?",
    searchLabel: "What are you looking for?",
    searchPlaceholder: "A name, a service, an activity…",
    searchButton: "Search",
    suggestions: "Activities",
    locating: "Finding your position…",
    allCommunes: "Choose a district",
    categories: "Activities and services",
    community: "Neighbourhood places",
    tabActivities: "Activities",
    tabPlaces: "Neighbourhood",
    discover: "To discover",
    discoverEmpty: "The first listings are coming soon.",
    seeAll: "See all",
    mapTitle: "The map",
    mapHint: "See the activities on the map",
    proTitle: "Do you run a business?",
    proText:
      "Create its listing for free: it will be visible once the team has checked it.",
    proSignUp: "Create a pro account",
    proFree: "List it, it's free",
    proCta: "List it",
    proSpace: "Pro space",
  },
  nav: {
    label: "Main navigation",
    home: "Home",
    explore: "Explore",
    map: "Map",
    profile: "Profile",
  },
  prefs: {
    button: "Settings",
    title: "Settings",
    language: "Language",
    theme: "Theme",
    light: "Light",
    dark: "Dark",
    system: "System",
    systemHint: "Follows the phone's setting.",
    close: "Close",
  },
  card: {
    open: "Open",
    closed: "Closed",
    verified: "Verified",
    see: "View",
    mobile: "Travels",
    homeBased: "Home-based",
  },
  filters: {
    label: "Filters",
    openNow: "Open now",
    nearest: "Nearest",
    services: "Services",
    allServices: "All services",
  },
  views: { label: "Show results as", list: "List", map: "Map" },
  explore: { title: "Explore", results: "Search" },
  search: {
    label: "What are you looking for?",
    placeholder: "Tailor, phone screen, pharmacy…",
    activity: "Activity",
    allActivities: "All",
    wholeCategory: (name: string) => `All of ${name}`,
    commune: "District",
    allCommunes: "All of Greater Lomé",
    service: "Service",
    allServices: "All services",
    aroundPosition: "Around my position",
    remove: "Remove",
    submit: "Search",
    locating: "Locating…",
    needCriterion:
      "Type at least 2 letters, or choose an activity or a district.",
    pickActivity: "Choose an activity",
    pickCommune: "Choose a district",
    pickService: "Choose a service",
    anyActivity: "All activities",
    close: "Close",
    back: "Back to activities",
    choices: (count: number) => (count === 1 ? "1 choice" : `${count} choices`),
  },
  results: {
    count: (total: number) => (total === 1 ? "1 result" : `${total} results`),
    loading: "Searching…",
    none: "No activity found.",
    noneHint: "Try another word, another district, or remove a filter.",
    failed: "The search did not work. Try again in a moment.",
    offline: "No connection. Check the network, then try again.",
    previous: "Previous page",
    next: "Next page",
    page: (page: number, last: number) => `Page ${page} of ${last}`,
    savedCopy: (when: string) => `Offline: results saved ${when}.`,
  },
  map: {
    label: "Map of the results",
    loading: "Searching this area…",
    none: "No activity in this area. Move the map or zoom out.",
    partial: (shown: number, total: number) =>
      `The first ${shown} of ${total}: zoom in to see the others.`,
    all: (count: string) => `${count} in this area.`,
    legend:
      "Activity drawing: fixed place. Circle: home-based activity, shown by its area. Activities that travel only appear in the list.",
    failed:
      "The map cannot be shown on this device or without network. Use the list.",
    see: "View listing",
    homeSector: "Home-based (area)",
    locate: "Locate me",
    locateHint: "Tap “Locate me” to see where you are.",
    hereYouAre: (precision: string) =>
      `You are at the blue dot, within ${precision}. Tap an activity to see how far it is.`,
    away: (distance: string) => `${distance} from you, in a straight line`,
    awayAbout: (distance: string) => `About ${distance} from you`,
    osmUnverified: "OpenStreetMap place, not checked by CornerGood.",
    osmClaim: "Your business? Create its listing",
    osmLegend:
      "Small white circle, when zoomed in: a place known by OpenStreetMap, not on CornerGood yet. Tap it for directions.",
    legendTitle: "Legend",
    closeCard: "Close the card",
  },
  listing: {
    back: "Back",
    welcome: "Welcome to",
    locatedIn: "Located in",
    readMore: "Read more",
    readLess: "Show less",
    allServices: (count: number) => `See all ${count} services`,
    fewerServices: "Fewer services",
    call: "Call",
    whatsapp: "WhatsApp",
    location: "Where?",
    hours: "Hours",
    photos: "Photos",
    share: "Share",
    shareCopied: "Link copied",
    shareText: (name: string, category: string) =>
      `${name} · ${category} on CornerGood`,
    directions: "Directions",
    openUntil: (time: string) => `Open · closes at ${time}`,
    closedOpensAt: (time: string) => `Closed · opens at ${time}`,
    closedToday: "Closed today",
    midnight: "midnight",
    community: "Community place",
    verified: "Information checked by CornerGood",
    verifiedOn: (date: string) =>
      `Information checked by CornerGood on ${date}`,
    mapTitle: "Location",
    servicesTitle: "Services",
    hoursTitle: "Opening hours",
    practical: "Practical info",
    wholeWeek: "Whole week",
    nearbyTitle: "Nearby",
    area: "Greater Lomé",
    homeBased: "Home-based: ask for the exact address by phone.",
    mobile: "Travels to its customers.",
    sectorOf: (name: string) => `Area of ${name}`,
    placeOf: (name: string) => `Location of ${name}`,
    photo: (name: string) => `Photo: ${name}`,
    photoN: (n: number, name: string) => `Photo ${n}: ${name}`,
    gallery: "carousel",
    galleryOf: (name: string) => `Photos of ${name}`,
    enlarge: (n: number, total: number) => `Enlarge photo ${n} of ${total}`,
    tapToEnlarge: "Tap to enlarge",
    previousPhoto: "Previous photo",
    nextPhoto: "Next photo",
    showPhoto: (n: number) => `Show photo ${n}`,
    photoOf: (n: number, total: number) => `photo ${n} of ${total}`,
    closePhotos: "Close photos",
    website: "Website",
    openLink: (where: string, what: string) =>
      `${where}: ${what} (opens in a new tab)`,
    updated: (date: string) => `Updated on ${date}`,
    notFoundTitle: "Listing not found · CornerGood",
    metaDescription: (category: string, where: string) =>
      `${category}${where ? ` in ${where}` : ""}. On CornerGood, the activities of Greater Lomé.`,
    mapFailed: "The map cannot be shown on this device or without network.",
  },
  days: {
    mon: "Monday",
    tue: "Tuesday",
    wed: "Wednesday",
    thu: "Thursday",
    fri: "Friday",
    sat: "Saturday",
    sun: "Sunday",
  },
  hoursCaption: "Opening hours",
  closedDay: "Closed",
  today: "Today",
  hoursUnknown: "Not given",
  report: {
    open: "Report a mistake on this listing",
    title: "Report a mistake",
    reasonLegend: "What is wrong?",
    reasons: {
      WRONG_INFO: "Some information is wrong (phone, description…)",
      CLOSED: "The activity has closed",
      WRONG_LOCATION: "The place is in the wrong spot",
      DUPLICATE: "This activity already has another listing",
      INAPPROPRIATE: "The content is inappropriate",
      OTHER: "Something else",
    },
    describe: "Explain in a few words",
    contact: "Your phone or email (optional)",
    contactHint:
      "Only if you agree that the team contacts you. It is never shown.",
    send: "Send the report",
    sending: "Sending…",
    thanks: "Thank you. The CornerGood team will check this listing.",
    failed: "Something went wrong. Try again.",
    offline: "No connection. Check your network and try again.",
  },
  voice: {
    start: "Speak",
    startLabel: "Say what you are looking for",
    listening: "Listening… speak now.",
    stop: "Stop",
    privacy:
      "Your voice is turned into text by your browser's service (Google on Chrome), then the search starts.",
    refused:
      "The microphone is refused. Allow it in the browser settings, or type your search.",
    noSpeech: "I heard nothing. Tap the microphone and speak.",
    network: "Voice search needs a connection. Type your search.",
    failed: "Voice search did not work. Type your search.",
  },
  geo: {
    unsupported:
      "This browser does not give the position. Choose the district in the list.",
    refused:
      "Access to the position is refused. Allow it in the browser settings, then try again.",
    timeout:
      "The position was not found in time. Go outside, in the open, then try again.",
    unavailable:
      "The position is not available. Check that the phone's location is on.",
  },
  offline: {
    page: (when: string) =>
      `Offline: page saved ${when}. It may have changed since.`,
    when: (day: string, month: string, hour: string, minute: string) =>
      `on ${day}/${month} at ${hour}:${minute}`,
  },
  /** "08:00", "14:30". */
  time: (time: string) => time,
  /** "650 m", "1.2 km", "12 km". */
  distance: (metres: number) => {
    if (metres < 1000) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
    const km = metres / 1000;
    return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
  },
  legal: {
    nav: "Legal information",
    notice: "Legal notice",
    privacy: "Privacy",
    terms: "Terms of use",
    updated: "Updated on",
    frenchOnly:
      "This English version is given for information: the French version is the one that applies.",
  },
  categories: {
    commerce: "Shops",
    restauration: "Food and drink",
    artisanat: "Crafts",
    reparation: "Repairs",
    "services-professionnels": "Professional services",
    transport: "Transport",
    formation: "Training",
    sante: "Health",
    "autre-activite": "Other activity",
    "etablissement-scolaire": "Schools",
    "centre-de-sante": "Health centre / clinic",
    marche: "Market",
    bibliotheque: "Library",
    "equipement-sportif": "Sports ground",
    "centre-culturel": "Cultural centre",
    "association-ong": "Association / NGO",
    "service-public": "Public service",
    "lieu-de-culte": "Place of worship",
    "autre-structure": "Other place",
  },
  onboarding: {
    label: "Welcome to CornerGood",
    steps: [
      {
        title: "Discover",
        text: "Find the activities and services around you.",
      },
      {
        title: "Explore",
        text: "Tap a picture to see the places of that activity.",
      },
      {
        title: "Contact",
        text: "Call or write on WhatsApp, directly.",
      },
    ],
    next: "Next",
    start: "Start",
    skip: "Skip",
  },
};

const DICTIONARIES: Record<Lang, UiText> = { fr, en };

export function uiFor(lang: Lang): UiText {
  return DICTIONARIES[lang];
}

/**
 * A text in the language, French and English side by side where it is used:
 * `t("Enregistrer", "Save")`. Also for pieces of a page (ADR-070).
 */
export type Translate = <T>(fr: T, en: T) => T;

export function translator(lang: Lang): Translate {
  return (fr, en) => (lang === "en" ? en : fr);
}

/**
 * A category's name in the language: the English name of a first-level
 * category; otherwise the name the API gives (French; subcategory and
 * service names are data, not yet translated).
 */
export function categoryName(
  t: UiText,
  category: { slug: string; name: string },
): string {
  return t.categories[category.slug] ?? category.name;
}

/** French, for code that has no language yet (tests, the pro space). */
export const ui: UiText = fr;
