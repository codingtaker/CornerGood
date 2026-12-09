/*
 * Subcategories (ADR-065, PROVISIONAL). The first level stays the answer
 * lists of the Kobo questionnaires (categories.ts), so that survey answers and
 * listings compare directly; under each, the activities of Google Business
 * Profile and Go Africa Online (registre des sources, consulted on
 * 2026-11-25), translated into French and adapted to Grand Lomé on
 * 2026-11-28:
 * - left out: what is rare or absent in Lomé (motel, camping, borne de
 *   recharge, distributeur automatique, paysagiste…) and duplicates;
 * - added: common local activities (maquis, restauration de rue, friperie,
 *   pagnes, vulcanisation, zémidjan, mobile money, répétiteur…), marked
 *   "local" below;
 * - two levels only: the kinds of cuisine are services of Restauration
 *   (services.ts).
 * To check against the answers of the field survey.
 *
 * A listing chooses a subcategory, or its category alone when none fits.
 * Slugs are unique across all categories.
 */
export interface SubcategorySeed {
  name: string;
  slug: string;
}

export const SUBCATEGORIES: Record<string, SubcategorySeed[]> = {
  commerce: [
    { name: 'Boutique de quartier', slug: 'boutique-de-quartier' }, // local
    { name: 'Supermarché', slug: 'supermarche' },
    { name: 'Fruits et légumes', slug: 'fruits-et-legumes' },
    { name: 'Boucherie', slug: 'boucherie' },
    { name: 'Poissonnerie', slug: 'poissonnerie' }, // local
    { name: 'Dépôt de boissons', slug: 'depot-de-boissons' }, // local
    { name: 'Vente de gaz domestique', slug: 'vente-de-gaz' }, // local
    { name: 'Vêtements et prêt-à-porter', slug: 'vetements' },
    { name: 'Friperie', slug: 'friperie' }, // local
    { name: 'Pagnes et tissus', slug: 'pagnes-et-tissus' }, // local
    { name: 'Chaussures', slug: 'chaussures' },
    { name: 'Bijouterie', slug: 'bijouterie' },
    { name: 'Accessoires de mode', slug: 'accessoires-de-mode' },
    { name: 'Articles pour bébés', slug: 'articles-pour-bebes' },
    { name: 'Cosmétiques et produits de beauté', slug: 'cosmetiques' },
    { name: 'Parfumerie', slug: 'parfumerie' },
    { name: 'Téléphones et accessoires', slug: 'telephones-et-accessoires' },
    { name: 'Électronique et électroménager', slug: 'electronique' },
    { name: 'Librairie', slug: 'librairie' },
    { name: 'Papeterie et fournitures', slug: 'papeterie' },
    { name: 'Quincaillerie', slug: 'quincaillerie' },
    { name: 'Matériaux de construction', slug: 'materiaux-de-construction' },
    { name: 'Peinture', slug: 'peinture' },
    { name: 'Meubles', slug: 'meubles' },
    { name: 'Articles de maison', slug: 'articles-de-maison' },
    { name: 'Pièces détachées auto et moto', slug: 'pieces-detachees' },
    { name: 'Pneus', slug: 'pneus' },
    { name: 'Vente de voitures', slug: 'vente-de-voitures' },
    { name: 'Vente de motos', slug: 'vente-de-motos' }, // local
    { name: 'Fleuriste', slug: 'fleuriste' },
    { name: 'Cadeaux et souvenirs', slug: 'cadeaux-et-souvenirs' },
    { name: 'Animalerie', slug: 'animalerie' },
    { name: 'Centre commercial', slug: 'centre-commercial' },
    { name: 'Vente en gros', slug: 'vente-en-gros' },
    // Added from the field survey, 2026-12-09 (ADR-065).
    { name: 'Articles de sport', slug: 'articles-de-sport' },
  ],
  restauration: [
    { name: 'Restaurant', slug: 'restaurant' },
    { name: 'Maquis', slug: 'maquis' }, // local
    { name: 'Restauration de rue', slug: 'restauration-de-rue' }, // local
    { name: 'Bar et buvette', slug: 'bar-buvette' },
    { name: 'Café', slug: 'cafe' },
    { name: 'Fast-food', slug: 'fast-food' },
    { name: 'Snack et sandwicherie', slug: 'snack' },
    { name: 'Boulangerie', slug: 'boulangerie' },
    { name: 'Pâtisserie', slug: 'patisserie' },
    { name: 'Glacier', slug: 'glacier' },
    { name: 'Traiteur', slug: 'traiteur' },
    { name: 'Livraison de repas', slug: 'livraison-de-repas' },
    { name: 'Boîte de nuit', slug: 'boite-de-nuit' },
  ],
  artisanat: [
    { name: 'Couture et tailleur', slug: 'couture' },
    { name: 'Styliste', slug: 'styliste' },
    { name: 'Coiffure', slug: 'coiffure' },
    { name: 'Salon de beauté', slug: 'salon-de-beaute' },
    { name: 'Barbier', slug: 'barbier' },
    { name: 'Onglerie', slug: 'onglerie' },
    { name: 'Maquillage', slug: 'maquillage' },
    { name: 'Tatouage', slug: 'tatouage' },
    { name: 'Menuiserie', slug: 'menuiserie' },
    { name: 'Ébénisterie et fabrication de meubles', slug: 'ebenisterie' },
    { name: 'Soudure et ferronnerie', slug: 'soudure-ferronnerie' }, // local
    { name: 'Maçonnerie', slug: 'maconnerie' },
    { name: 'Peinture en bâtiment', slug: 'peinture-en-batiment' },
    { name: 'Cordonnerie', slug: 'cordonnerie' }, // local
    { name: 'Tissage', slug: 'tissage' }, // local
    { name: "Objets d'art et sculpture", slug: 'objets-d-art' },
  ],
  reparation: [
    { name: 'Réparation de téléphones', slug: 'reparation-de-telephones' },
    { name: "Réparation d'ordinateurs", slug: 'reparation-d-ordinateurs' },
    {
      name: "Réparation d'appareils électroniques",
      slug: 'reparation-electronique',
    },
    {
      name: 'Froid et climatisation',
      slug: 'froid-et-climatisation',
    },
    { name: 'Garage et mécanique auto', slug: 'garage-auto' },
    { name: 'Mécanique moto', slug: 'mecanique-moto' },
    { name: 'Carrosserie', slug: 'carrosserie' },
    { name: 'Vulcanisation', slug: 'vulcanisation' }, // local
    { name: 'Lavage auto', slug: 'lavage-auto' },
    { name: 'Plomberie', slug: 'plomberie' },
    { name: 'Électricité du bâtiment', slug: 'electricite-batiment' },
  ],
  'services-professionnels': [
    { name: 'Comptabilité', slug: 'comptabilite' },
    { name: 'Avocat et conseil juridique', slug: 'avocat' },
    { name: 'Notaire', slug: 'notaire' },
    { name: 'Architecte', slug: 'architecte' },
    { name: 'Entreprise de construction', slug: 'construction' },
    { name: 'Agence immobilière', slug: 'agence-immobiliere' },
    { name: 'Conseil en gestion', slug: 'conseil-en-gestion' },
    { name: 'Banque', slug: 'banque' },
    { name: 'Microfinance', slug: 'microfinance' }, // local
    { name: "Transfert d'argent et mobile money", slug: 'transfert-d-argent' }, // local
    { name: 'Assurance', slug: 'assurance' },
    { name: 'Communication et marketing', slug: 'communication-marketing' },
    { name: 'Graphisme', slug: 'graphisme' },
    { name: 'Création de sites web', slug: 'creation-de-sites-web' },
    { name: 'Imprimerie', slug: 'imprimerie' },
    { name: 'Photographie et vidéo', slug: 'photographie-video' },
    { name: 'Événementiel', slug: 'evenementiel' },
    { name: 'Informatique et dépannage', slug: 'informatique' },
    { name: 'Cybercafé', slug: 'cybercafe' },
    { name: 'Secrétariat public', slug: 'secretariat-public' }, // local
    { name: 'Pressing et laverie', slug: 'pressing-laverie' },
    { name: 'Nettoyage', slug: 'nettoyage' },
    { name: 'Désinsectisation et dératisation', slug: 'desinsectisation' },
  ],
  transport: [
    { name: 'Taxi', slug: 'taxi' },
    { name: 'Taxi-moto (zémidjan)', slug: 'zemidjan' }, // local
    { name: 'Location de véhicules', slug: 'location-de-vehicules' },
    { name: 'Transport de marchandises', slug: 'transport-de-marchandises' },
    { name: 'Coursier et livraison de colis', slug: 'coursier' },
    { name: 'Transit et logistique', slug: 'transit-logistique' }, // local
    { name: 'Agence de voyage', slug: 'agence-de-voyage' },
    { name: 'Station-service', slug: 'station-service' },
    { name: 'Parking', slug: 'parking' },
  ],
  formation: [
    { name: 'Auto-école', slug: 'auto-ecole' },
    { name: 'Cours de soutien (répétiteur)', slug: 'cours-de-soutien' }, // local
    {
      name: 'Centre de formation professionnelle',
      slug: 'formation-professionnelle',
    },
    { name: 'Formation informatique', slug: 'formation-informatique' },
    { name: 'Centre de langues', slug: 'centre-de-langues' },
    { name: 'École de danse', slug: 'ecole-de-danse' },
    { name: 'Coach sportif', slug: 'coach-sportif' },
    { name: 'Crèche et garderie', slug: 'creche-garderie' },
    { name: 'Orientation scolaire', slug: 'orientation-scolaire' },
  ],
  sante: [
    { name: 'Pharmacie', slug: 'pharmacie' },
    { name: 'Clinique privée', slug: 'clinique-privee' },
    { name: 'Cabinet médical', slug: 'cabinet-medical' },
    { name: 'Cabinet dentaire', slug: 'cabinet-dentaire' },
    { name: 'Opticien', slug: 'opticien' },
    { name: "Laboratoire d'analyses", slug: 'laboratoire' },
    { name: 'Kinésithérapie', slug: 'kinesitherapie' },
    { name: 'Soins infirmiers à domicile', slug: 'soins-a-domicile' },
    { name: 'Psychologue', slug: 'psychologue' },
    { name: 'Médecine traditionnelle', slug: 'medecine-traditionnelle' }, // local
    { name: 'Vétérinaire', slug: 'veterinaire' },
  ],
  'autre-activite': [
    { name: 'Hôtel', slug: 'hotel' },
    { name: "Auberge et maison d'hôtes", slug: 'auberge' },
    { name: 'Appartement meublé', slug: 'appartement-meuble' },
    { name: 'Salle de fêtes', slug: 'salle-de-fetes' },
    { name: 'Salle de sport', slug: 'salle-de-sport' },
    // Added from the field survey, 2026-12-09 (ADR-065).
    { name: 'Piscine', slug: 'piscine' },
    { name: 'Spa et massage', slug: 'spa-massage' },
    { name: 'Agriculture et élevage', slug: 'agriculture-elevage' },
    { name: 'Commerce en ligne', slug: 'commerce-en-ligne' },
    { name: 'Fabrication', slug: 'fabrication' },
  ],
  'etablissement-scolaire': [
    { name: 'École maternelle', slug: 'ecole-maternelle' },
    { name: 'École primaire', slug: 'ecole-primaire' },
    { name: 'Collège', slug: 'college' },
    { name: 'Lycée', slug: 'lycee' },
    { name: 'Université et grande école', slug: 'universite' },
  ],
  'centre-de-sante': [
    { name: 'Hôpital', slug: 'hopital' },
    { name: 'Centre de santé public', slug: 'centre-de-sante-public' },
    { name: 'Maternité', slug: 'maternite' },
  ],
  'equipement-sportif': [
    { name: 'Stade et terrain de sport', slug: 'stade-terrain' },
    { name: 'Aire de jeux', slug: 'aire-de-jeux' },
  ],
  'centre-culturel': [
    { name: 'Musée', slug: 'musee' },
    { name: 'Salle de spectacle', slug: 'salle-de-spectacle' },
    { name: 'Site touristique et monument', slug: 'site-touristique' },
  ],
  'association-ong': [
    { name: 'Association', slug: 'association' },
    { name: 'ONG', slug: 'ong' },
    { name: 'Centre communautaire', slug: 'centre-communautaire' },
  ],
  'service-public': [
    { name: 'Mairie', slug: 'mairie' },
    { name: 'Préfecture', slug: 'prefecture' },
    { name: 'Poste', slug: 'poste' },
    { name: 'Commissariat et gendarmerie', slug: 'commissariat' },
    { name: 'Bureau administratif', slug: 'bureau-administratif' },
    { name: 'Toilettes publiques', slug: 'toilettes-publiques' },
    // Added from the field survey, 2026-12-09 (ADR-065).
    { name: 'Transport en commun', slug: 'transport-en-commun' },
  ],
  'lieu-de-culte': [
    { name: 'Église', slug: 'eglise' },
    { name: 'Mosquée', slug: 'mosquee' },
    { name: 'Temple', slug: 'temple' },
    { name: 'Lieu de culte traditionnel', slug: 'culte-traditionnel' },
  ],
  'autre-structure': [{ name: 'Parc et jardin public', slug: 'parc-jardin' }],
};
