/*
 * The API writes its messages in French (ADR-056). A visitor who chose
 * English on the site sends the cookie "cornergood-lang=en" with every
 * request (the browser reaches the API through the site's /api/v1, and the
 * site's server forwards the cookie too): the answer's `message` and the
 * values of `fields` are then given in English (ADR-070). The French text
 * stays the reference: a message missing here is simply left in French.
 */

/** The language cookie set by the site's preferences panel. */
export const LANG_COOKIE = 'cornergood-lang';

/** Messages without a variable part. */
const EXACT: Record<string, string> = {
  // Accounts and sign-in.
  'Vérifiez les champs indiqués.': 'Check the fields shown.',
  // The moderation team (ADR-076).
  "Aucun compte actif ne porte ce numéro : la personne doit d'abord s'inscrire sur CornerGood.":
    'No active account has this number: the person must first sign up on CornerGood.',
  'Ce compte est administrateur.': 'This account is an administrator.',
  'Ce compte est déjà modérateur.': 'This account is already a moderator.',
  "Ce compte n'est pas modérateur.": 'This account is not a moderator.',
  'Numéro invalide. Exemple : 90 12 34 56.':
    'Invalid number. Example: 90 12 34 56.',
  'Les codes sont envoyés aux numéros togolais (+228) uniquement.':
    'Codes are sent to Togolese numbers (+228) only.',
  'Le code reçu par SMS compte 6 chiffres.':
    'The code received by SMS has 6 digits.',
  'Indiquez votre nom (2 à 120 caractères).':
    'Enter your name (2 to 120 characters).',
  'Numéro ou mot de passe incorrect.': 'Wrong number or password.',
  'Code incorrect ou expiré.': 'Wrong or expired code.',
  'Vous êtes le seul administrateur actif : nommez-en un autre avant de supprimer votre compte.':
    'You are the only active administrator: appoint another one before deleting your account.',
  'Ce numéro a déjà un compte. Connectez-vous.':
    'This number already has an account. Sign in.',
  'Cette adresse e-mail a déjà un compte.':
    'This email address already has an account.',
  'Aucun compte professionnel actif ne porte ce numéro.':
    'No active professional account has this number.',
  'Demande inconnue.': 'Unknown request.',
  'Adresse e-mail invalide.': 'Invalid email address.',
  'Mot de passe incorrect.': 'Wrong password.',
  'Ces informations ne permettent pas de vous connecter.':
    'These details do not let you sign in.',
  'Cette étape a expiré. Recommencez la connexion depuis le début.':
    'This step has expired. Start signing in again from the beginning.',
  'Choisissez l’e-mail ou le SMS.': 'Choose e-mail or SMS.',
  // A professional's sign-in code (ADR-121).
  'Cette étape a expiré. Reconnectez-vous avec votre numéro et votre mot de passe.':
    'This step has expired. Sign in again with your number and password.',
  'Choisissez WhatsApp ou le SMS.': 'Choose WhatsApp or SMS.',
  'Le code n’a pas pu partir par WhatsApp. Essayez par SMS.':
    'The code could not be sent by WhatsApp. Try by SMS.',
  'Le code n’a pas pu partir par SMS. Réessayez dans un instant.':
    'The code could not be sent by SMS. Try again in a moment.',
  'Choisissez d’abord votre phrase secrète dans « Mon compte ».':
    'First choose your secret phrase in “My account”.',
  'Utilisez seulement des lettres, des chiffres et des signes.':
    'Use only letters, digits and signs.',
  'Entrez votre mot de passe pour confirmer.':
    'Enter your password to confirm.',
  'Votre phrase ne doit pas contenir votre mot de passe.':
    'Your phrase must not contain your password.',
  'Connectez-vous pour continuer.': 'Sign in to continue.',
  "Acceptez les conditions d'utilisation et la politique de confidentialité pour créer un compte.":
    'Accept the terms of use and the privacy policy to create an account.',
  "Vous n'avez pas accès à cet espace.":
    'You do not have access to this space.',
  "Acceptez les conditions d'utilisation et la politique de confidentialité pour continuer.":
    'Accept the terms of use and the privacy policy to continue.',

  // Listings.
  'Icône inconnue.': 'Unknown icon.',
  'Choisissez une catégorie.': 'Choose a category.',
  'Indiquez le nom (2 à 120 caractères).':
    'Enter the name (2 to 120 characters).',
  'La description compte au plus 2 000 caractères.':
    'The description has at most 2,000 characters.',
  'Adresse e-mail invalide. Exemple : nom@exemple.tg.':
    'Invalid email address. Example: name@example.tg.',
  'Choisissez le type de lieu.': 'Choose the kind of place.',
  'Choisissez la commune.': 'Choose the commune.',
  'Position invalide.': 'Invalid position.',
  'Indiquez comment la position a été relevée.':
    'Say how the position was taken.',
  'Précision invalide.': 'Invalid accuracy.',
  'Date de relevé invalide.': 'Invalid reading date.',
  "L'indication compte au plus 200 caractères.":
    'The landmark has at most 200 characters.',
  'Communes desservies invalides.': 'Invalid served communes.',
  'Relevez la position devant votre activité, ou placez-la sur la carte.':
    'Take the position in front of your activity, or place it on the map.',
  "Une activité mobile n'a pas d'adresse fixe : pas de position.":
    'A mobile activity has no fixed address: no position.',
  'Choisissez au moins une commune où vous intervenez.':
    'Choose at least one commune where you work.',
  'Les communes desservies concernent les activités mobiles.':
    'Served communes are for mobile activities.',
  'Choisissez une activité ou un lieu communautaire.':
    'Choose an activity or a community place.',
  'Liste de services attendue.': 'A list of services is expected.',
  'Service invalide ou en double.': 'Invalid or duplicate service.',
  'Adresse de site invalide. Exemple : www.monsite.tg.':
    'Invalid website address. Example: www.mysite.tg.',
  'Page Facebook invalide. Exemple : facebook.com/votrepage.':
    'Invalid Facebook page. Example: facebook.com/yourpage.',
  'Compte Instagram invalide. Exemple : @votrecompte.':
    'Invalid Instagram account. Example: @youraccount.',
  'Compte TikTok invalide. Exemple : @votrecompte.':
    'Invalid TikTok account. Example: @youraccount.',
  'Liens invalides.': 'Invalid links.',
  'Horaires illisibles.': 'Unreadable opening hours.',
  'Une heure est mal écrite (exemple : 08:30).':
    'A time is badly written (example: 08:30).',
  "Une plage doit finir après l'heure d'ouverture.":
    'A range must end after the opening time.',
  'Les plages d’un jour doivent se suivre sans se chevaucher.':
    "A day's ranges must follow each other without overlapping.",
  "Cette catégorie n'est plus proposée.": 'This category is no longer offered.',
  'Décrivez en quelques mots ce que vous proposez.':
    'Describe in a few words what you offer.',
  'Indiquez un numéro de téléphone ou WhatsApp.':
    'Give a phone or WhatsApp number.',
  'Indiquez où se trouve votre activité.': 'Say where your activity is.',
  'Relevez la position de votre activité.':
    'Take the position of your activity.',
  'Fiche introuvable.': 'Listing not found.',
  'Commune inconnue.': 'Unknown commune.',
  // The list of all listings (ADR-077).
  'Statut inconnu.': 'Unknown status.',
  'Nom trop long : 100 caractères au plus.':
    'Name too long: 100 characters at most.',
  'Catégorie inconnue.': 'Unknown category.',
  'Page invalide.': 'Invalid page.',
  'Compte inconnu.': 'Unknown account.',
  // Professional accounts (ADR-078).
  'Compte introuvable.': 'Account not found.',
  'Ce compte est déjà désactivé.': 'This account is already deactivated.',
  'Ce compte est déjà actif.': 'This account is already active.',
  'Recherche trop longue : 100 caractères au plus.':
    'Search too long: 100 characters at most.',
  'Expliquez la désactivation en 1 à 500 caractères.':
    'Explain the deactivation in 1 to 500 characters.',
  'Motif trop long : 500 caractères au plus.':
    'Reason too long: 500 characters at most.',
  'Motif trop long.': 'Reason too long.',
  // Statistics (ADR-079).
  'Période inconnue : 30, 90 ou all.': 'Unknown period: 30, 90 or all.',
  'Nombre de semaines : 4, 12 ou 52.': 'Number of weeks: 4, 12 or 52.',
  'Introduction : 280 caractères au plus.':
    'Introduction: 280 characters at most.',
  'Choisissez au plus 5 fiches.': 'Choose 5 listings at most.',
  'Choisissez des fiches publiées, chacune une fois.':
    'Choose published listings, each once.',
  'Le mot sur une fiche : 140 caractères au plus.':
    'The note on a listing: 140 characters at most.',
  'Au plus 5 actualités.': '5 news items at most.',
  'Chaque actualité a un titre de 1 à 120 caractères.':
    'Each news item has a title of 1 to 120 characters.',
  'Le texte d’une actualité : 400 caractères au plus.':
    'The text of a news item: 400 characters at most.',
  'Chaque actualité nomme sa source et donne son adresse (https://…).':
    'Each news item names its source and gives its address (https://…).',
  'La rubrique d’une actualité : 30 caractères au plus.':
    'The section of a news item: 30 characters at most.',
  'Envoyez de nouveau la photo de cette actualité.':
    'Send the photo of this news item again.',
  'Choisissez un lundi, au format AAAA-MM-JJ.':
    'Choose a Monday, as YYYY-MM-DD.',
  'Rien n’est écrit pour cette semaine.': 'Nothing is written for this week.',
  'Ajoutez au moins une fiche, une actualité ou une introduction.':
    'Add at least a listing, a news item or an introduction.',
  'Un titre de 1 à 80 caractères.': 'A title of 1 to 80 characters.',
  'Un message de 1 à 500 caractères.': 'A message of 1 to 500 characters.',
  'Un lien complet, qui commence par https://.':
    'A full link, starting with https://.',
  "Compte du professionnel désactivé par l'administrateur.":
    "The professional's account was deactivated by the administrator.",
  "Cette catégorie n'existe pas pour ce type de fiche.":
    'This category does not exist for this kind of listing.',
  "Un service choisi n'existe pas pour la catégorie de cette fiche.":
    "A chosen service does not exist for this listing's category.",
  'Cette fiche ne peut pas être modifiée dans son état actuel.':
    'This listing cannot be changed in its current state.',
  'Cette fiche ne peut pas être supprimée dans son état actuel.':
    'This listing cannot be deleted in its current state.',
  'Cette fiche ne peut pas être envoyée dans son état actuel.':
    'This listing cannot be sent in its current state.',
  'Cette fiche est déjà en attente de validation.':
    'This listing is already awaiting approval.',
  'Corrigez la fiche avant de la renvoyer.':
    'Correct the listing before sending it again.',
  "Complétez la fiche avant de l'envoyer.":
    'Complete the listing before sending it.',
  'Votre fiche est en cours de vérification. Attendez la décision pour la supprimer.':
    'Your listing is being checked. Wait for the decision to delete it.',
  'Votre demande de suppression est en attente. Annulez-la pour modifier votre fiche.':
    'Your deletion request is pending. Cancel it to change your listing.',
  'Aucune modification en attente pour cette fiche.':
    'No pending change for this listing.',
  'Cette position est hors du Grand Lomé. Vérifiez les coordonnées : la latitude (environ 6), puis la longitude (environ 1).':
    'This position is outside Greater Lomé. Check the coordinates: the latitude (about 6), then the longitude (about 1).',
  'Seul un lieu fixe se corrige ici : une activité à domicile ou mobile indique elle-même où elle est.':
    'Only a fixed place is corrected here: a home-based or mobile activity says itself where it is.',
  'Cette position est hors du Grand Lomé. Relevez-la devant votre activité.':
    'This position is outside Greater Lomé. Take it in front of your activity.',
  "Ajoutez d'abord une photo pour l'utiliser comme icône.":
    'First add a photo to use it as the icon.',
  "Importez d'abord une image pour l'utiliser comme icône.":
    'First import an image to use it as the icon.',

  // Photos.
  'Photo introuvable.': 'Photo not found.',
  'Cette photo dépasse 5 Mo.': 'This photo is over 5 MB.',
  'Envoyez une seule photo, dans le champ « file ».':
    'Send a single photo, in the “file” field.',
  'Cette photo est illisible. Choisissez une image JPEG, PNG ou WebP.':
    'This photo cannot be read. Choose a JPEG, PNG or WebP image.',
  'Les photos de cette fiche ne peuvent pas être modifiées dans son état actuel.':
    "This listing's photos cannot be changed in its current state.",

  // Moderation.
  'Motif requis.': 'Reason required.',
  'Une décision a déjà été prise sur cette photo.':
    'A decision has already been made on this photo.',
  "Cette fiche n'est plus en attente de validation : une décision a déjà été prise.":
    'This listing is no longer awaiting approval: a decision has already been made.',
  "Seule une fiche publiée peut être suspendue : celle-ci n'est pas en ligne.":
    'Only a published listing can be suspended: this one is not online.',
  'Fiche créée pour un acteur sans compte, qui a accepté que ses informations soient publiées sur CornerGood.':
    'Listing created for an actor without an account, who agreed that their details be published on CornerGood.',
  'Méthode multicriteria ou keyword.': 'Method multicriteria or keyword.',
  'Cette fiche est déjà archivée.': 'This listing is already archived.',
  'Seule une fiche publiée, suspendue ou refusée peut être archivée. Celle-ci attend son professionnel ou une décision.':
    'Only a published, suspended or refused listing can be archived. This one is waiting for its professional or for a decision.',
  'Tapez les mots de la requête de référence.':
    'Type the words of the reference query.',
  'Les requêtes de référence sont illisibles. Vérifiez apps/api/evaluation/reference-queries.json.':
    'The reference queries cannot be read. Check apps/api/evaluation/reference-queries.json.',
  "Seul l'administrateur crée une fiche pour un acteur sans compte.":
    'Only the administrator creates a listing for an actor without an account.',
  "Cochez l'accord de l'acteur : sans lui, sa fiche ne peut pas être publiée.":
    'Tick the actor’s consent: without it, their listing cannot be published.',
  'Seule une fiche publiée ou suspendue se corrige ici : les autres sont entre les mains de leur professionnel.':
    'Only a published or suspended listing is corrected here: the others are in their professional’s hands.',
  'Le professionnel attend une décision sur cette fiche : validez ou refusez sa demande avant de la corriger.':
    'The professional is waiting for a decision on this listing: approve or refuse their request before correcting it.',
  "Cette fiche n'est pas suspendue : rien à remettre en ligne.":
    'This listing is not suspended: nothing to put back online.',
  "La catégorie de cette fiche n'est plus proposée. Corrigez d'abord sa catégorie, puis remettez la fiche en ligne.":
    'The category of this listing is no longer offered. Correct its category first, then put the listing back online.',
  "Aucune modification n'attend de décision sur cette fiche : elle a été retirée ou déjà décidée.":
    'No change awaits a decision on this listing: it was withdrawn or already decided.',
  "Cette photo n'est pas envoyée pour validation : sa fiche est en cours de modification.":
    'This photo is not sent for approval: its listing is being changed.',

  // Reports.
  'Choisissez ce qui ne va pas.': 'Choose what is wrong.',
  'Signalement introuvable.': 'Report not found.',
  'Note requise.': 'Note required.',
  'Ce signalement est déjà pris en charge ou clos.':
    'This report is already being handled or closed.',
  'Ce signalement est déjà clos.': 'This report is already closed.',

  // Search and territory.
  'Vérifiez votre recherche.': 'Check your search.',
  'Précisez ce que vous cherchez.': 'Say what you are looking for.',
  'Dites ce que vous cherchez ou où.':
    'Say what you are looking for, or where.',
  'Valeur inconnue.': 'Unknown value.',
  'BUSINESS ou COMMUNITY.': 'BUSINESS or COMMUNITY.',
  'Position invalide : lat et lng sont attendus en degrés.':
    'Invalid position: lat and lng are expected in degrees.',
  'Le rayon demande une position (lat et lng).':
    'The radius needs a position (lat and lng).',
  'Zone invalide : minLng,minLat,maxLng,maxLat.':
    'Invalid area: minLng,minLat,maxLng,maxLat.',
  'Une zone de carte ne se combine pas avec un rayon.':
    'A map area cannot be combined with a radius.',
  'Seule valeur : now.': 'Only value: now.',
  'Seule valeur : distance.': 'Only value: distance.',
  'Le tri par distance demande une position (lat et lng).':
    'Sorting by distance needs a position (lat and lng).',
  'Indiquez la catégorie : ?category=reparation.':
    'Give the category: ?category=reparation.',

  // Checking a listing (ADR-080).
  'Choisissez : visite sur place ou appel.':
    'Choose: a visit on the spot or a call.',
  '500 caractères au plus.': '500 characters at most.',
  "Dites ce qui n'a pas pu être confirmé.": 'Say what could not be confirmed.',
  'Seule une fiche en attente, publiée ou suspendue se vérifie : celle-ci est encore entre les mains de son professionnel.':
    'Only a listing awaiting approval, published or suspended can be checked: this one is still in the hands of its professional.',
  'Cette fiche est déjà marquée non vérifiée.':
    'This listing is already marked not verified.',

  // Handing over to the administrator (UC24, ADR-083).
  "Rien n'attend de décision sur cette fiche : il n'y a rien à transmettre.":
    'Nothing awaits a decision on this listing: there is nothing to hand over.',
  "Cette fiche a déjà été transmise à l'administrateur.":
    'This listing has already been handed to the administrator.',

  // The catalogue (UC12, ADR-083).
  'Catégorie parente introuvable.': 'Parent category not found.',
  'Choisissez : activités économiques ou structures communautaires.':
    'Choose: economic activities or community structures.',
  'Valeur invalide.': 'Invalid value.',
  'Rien à modifier.': 'Nothing to change.',
  'Choisissez : monter ou descendre.': 'Choose: up or down.',
  'Catégorie introuvable.': 'Category not found.',
  "Une sous-catégorie ne peut pas en contenir d'autres : choisissez une catégorie du premier niveau.":
    'A subcategory cannot contain others: choose a first-level category.',
  'Catégorie du premier niveau requise.': 'First-level category required.',
  'Les services appartiennent aux catégories du premier niveau ; une sous-catégorie propose ceux de sa catégorie.':
    'Services belong to first-level categories; a subcategory offers those of its category.',
  'Service introuvable.': 'Service not found.',
  'Ce nom existe déjà à cet endroit du catalogue.':
    'This name already exists at this place in the catalogue.',
  'Nom déjà utilisé.': 'Name already used.',

  // Requests refused before reaching a route.
  'Requête refusée : elle ne vient pas de CornerGood.':
    'Request refused: it does not come from CornerGood.',
  'Le corps de la requête doit être du JSON.': 'The request body must be JSON.',
};

/** Messages with a number or a word inside: the same sentence, in English. */
const PATTERNS: [RegExp, (...parts: string[]) => string][] = [
  [
    /^Un code vient d’être envoyé à (\S+)\.$/,
    (email) => `A code has just been sent to ${email}.`,
  ],
  [
    /^Un code vient d’être envoyé par SMS au (.+)\.$/,
    (phone) => `A code has just been sent by SMS to ${phone}.`,
  ],
  [
    /^Un code vient d’être envoyé sur WhatsApp au (.+)\.$/,
    (phone) => `A code has just been sent on WhatsApp to ${phone}.`,
  ],
  [
    /^Écrivez une phrase de (\d+) à (\d+) caractères\.$/,
    (min, max) => `Write a phrase of ${min} to ${max} characters.`,
  ],
  [
    /^Le mot de passe doit contenir au moins (\d+) caractères\.$/,
    (n) => `The password must have at least ${n} characters.`,
  ],
  [
    /^Le mot de passe doit contenir au plus (\d+) caractères\.$/,
    (n) => `The password must have at most ${n} characters.`,
  ],
  [
    /^Si ce numéro a un compte, un code vient de lui être envoyé par SMS\. Il est valable (\d+) minutes\.$/,
    (n) =>
      `If this number has an account, a code has just been sent to it by SMS. It is valid for ${n} minutes.`,
  ],
  [
    /^Trop de tentatives\. Réessayez dans (\d+) minutes?\.$/,
    (n) =>
      `Too many attempts. Try again in ${n} minute${n === '1' ? '' : 's'}.`,
  ],
  [
    /^Vous avez déjà (\d+) fiches non publiées : terminez-les avant d'en créer une autre\.$/,
    (n) =>
      `You already have ${n} unpublished listings: finish them before creating another.`,
  ],
  [
    /^Les précisions comptent au plus (\d+) caractères\.$/,
    (n) => `Details have at most ${n} characters.`,
  ],
  [
    /^Choisissez au plus (\d+) services\.$/,
    (n) => `Choose at most ${n} services.`,
  ],
  [
    /^Indiquez fermé ou au plus (\d+) plages par jour\.$/,
    (n) => `Say closed or at most ${n} ranges per day.`,
  ],
  [/^Jour inconnu : (.+)\.$/, (day) => `Unknown day: ${day}.`],
  [
    /^Une fiche compte au plus (\d+) photos\.$/,
    (n) => `A listing has at most ${n} photos.`,
  ],
  [
    /^Expliquez la décision en 1 à (\d+) caractères : le professionnel la lira\.$/,
    (n) =>
      `Explain the decision in 1 to ${n} characters: the professional will read it.`,
  ],
  [
    /^Expliquez le problème en 1 à (\d+) caractères\.$/,
    (n) => `Explain the problem in 1 to ${n} characters.`,
  ],
  [
    /^Le contact compte au plus (\d+) caractères\.$/,
    (n) => `The contact has at most ${n} characters.`,
  ],
  [
    /^Notez ce qui a été constaté ou fait, en 1 à (\d+) caractères\.$/,
    (n) => `Note what was found or done, in 1 to ${n} characters.`,
  ],
  [
    /^Tapez de (\d+) à (\d+) caractères\.$/,
    (min, max) => `Type ${min} to ${max} characters.`,
  ],
  [
    /^Rayon de (\d+) à (\d+) mètres\.$/,
    (min, max) => `Radius of ${min} to ${max} metres.`,
  ],
  [
    /^Dites à l'administrateur ce qu'il doit regarder, en 1 à (\d+) caractères\.$/,
    (n) => `Tell the administrator what to look at, in 1 to ${n} characters.`,
  ],
  [
    /^Indiquez un nom de 2 à (\d+) caractères\.$/,
    (n) => `Give a name of 2 to ${n} characters.`,
  ],
  [
    /^Fiches publiées, suspendues ou en attente qui utilisent encore (cette catégorie|ce service) : (\d+)\. Changez d'abord leur catégorie ou leurs services\.$/,
    (what, n) =>
      `Published, suspended or pending listings still using ${what === 'ce service' ? 'this service' : 'this category'}: ${n}. Change their category or services first.`,
  ],
  [/^Page de 1 à (\d+)\.$/, (n) => `Page 1 to ${n}.`],
  [/^De 1 à (\d+) résultats par page\.$/, (n) => `1 to ${n} results per page.`],
];

/** One French message in English; unknown ones are kept as they are. */
export function englishMessage(french: string): string {
  const exact = EXACT[french];
  if (exact !== undefined) return exact;
  for (const [pattern, english] of PATTERNS) {
    const match = pattern.exec(french);
    if (match) return english(...match.slice(1));
  }
  return french;
}

/** The parts of an answer read by people: `message` and `fields` values. */
export function englishBody(body: unknown): unknown {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  const answer = body as Record<string, unknown>;
  const translated: Record<string, unknown> = { ...answer };
  if (typeof answer.message === 'string') {
    translated.message = englishMessage(answer.message);
  }
  if (
    answer.fields &&
    typeof answer.fields === 'object' &&
    !Array.isArray(answer.fields)
  ) {
    translated.fields = Object.fromEntries(
      Object.entries(answer.fields as Record<string, unknown>).map(
        ([name, text]) => [
          name,
          typeof text === 'string' ? englishMessage(text) : text,
        ],
      ),
    );
  }
  return translated;
}

/** True when the request's cookies ask for English. */
export function wantsEnglish(cookieHeader: string | undefined): boolean {
  if (!cookieHeader) return false;
  return cookieHeader
    .split(';')
    .some((part) => part.trim() === `${LANG_COOKIE}=en`);
}
