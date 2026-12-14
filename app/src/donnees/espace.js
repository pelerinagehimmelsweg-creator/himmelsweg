// Réglages de l'espace pèlerin (himmelsweg.fr/mon-espace/), modifiés dans l'admin de l'app (onglet Site).
// Ils sont rangés dans config/espace ; tout ce qui manque reprend le texte d'origine ci-dessous.

/**
 * Les sections de l'espace, dans l'ordre d'origine.
 * menu : nom dans le sommaire (vide = absente du sommaire) ; intro : texte affiché sous le titre.
 * Les champs « en plus » sont propres à une section (le message d'invitation, les cartes don et boutique…).
 */
export const SECTIONS_ESPACE = [
  {
    id: 'mot',
    nom: 'Mot d’accueil',
    aide: 'Les textes de la rubrique Accueil de l’app (mot de l’aumônier ou de la présidente), puis « Après » une fois le pèlerinage passé.',
    titre: '',
    menu: '',
    intro: '',
    lien: { href: '#/accueil', texte: 'Modifier les textes d’accueil' },
    sansTitre: true,
  },
  {
    id: 'fiche',
    nom: 'Ma fiche',
    aide: 'Inscription, tarif, chapitre et réponses du pèlerin, qu’il peut corriger.',
    titre: 'Ma fiche',
    menu: 'Ma fiche',
    intro: '',
    plus: [{ id: 'note', nom: 'Note sous la fiche', defaut: 'Les informations protégées (santé, contacts d’urgence…) ne sont visibles que par les responsables qui en ont besoin, et effacées après le pèlerinage.', long: true }],
  },
  {
    id: 'inscrits',
    nom: 'Personnes inscrites par le payeur',
    aide: 'Visible seulement par la personne qui a payé pour plusieurs.',
    titre: 'Les personnes que vous avez inscrites',
    menu: 'Vos inscrits',
    intro: 'Chacune a aussi reçu son propre lien. Vous pouvez suivre et corriger leurs fiches ici.',
  },
  {
    id: 'infos',
    nom: 'Infos pratiques',
    aide: 'Les textes de la rubrique Infos de l’app.',
    titre: 'Infos pratiques',
    menu: 'Infos pratiques',
    intro: '',
    lien: { href: '#/infos', texte: 'Modifier les infos pratiques' },
    plus: [{ id: 'vide', nom: 'Message s’il n’y a encore aucun texte', defaut: 'Les informations arrivent bientôt.' }],
  },
  {
    id: 'prier',
    nom: 'Chants et prières',
    aide: 'Les textes de la rubrique Prier de l’app.',
    titre: 'Chants et prières',
    menu: 'Chants et prières',
    intro: '',
    lien: { href: '#/prier', texte: 'Modifier les chants et prières' },
    plus: [{ id: 'vide', nom: 'Message s’il n’y a encore aucun texte', defaut: 'Les chants et les prières arrivent bientôt.' }],
  },
  {
    id: 'inviter',
    nom: 'Inviter des amis',
    aide: 'Lien d’inscription personnel du pèlerin, à partager.',
    titre: 'Inviter des amis',
    menu: 'Inviter',
    intro: 'Envoyez votre invitation personnelle : vos amis arrivent sur le formulaire d’inscription, avec votre nom.',
    plus: [
      { id: 'message', nom: 'Message envoyé avec le lien', defaut: 'Je pars en pèlerinage sur le chemin du Ciel, les 7, 8 et 9 mai 2027, à travers l’Alsace. Venez marcher avec moi !', long: true },
      { id: 'objet', nom: 'Objet de l’e-mail', defaut: 'Venez au pèlerinage Himmelsweg' },
    ],
  },
  {
    id: 'soutenir',
    nom: 'Don et boutique',
    aide: 'Deux cartes vers les pages Don et Boutique du site.',
    titre: 'Don et boutique',
    menu: 'Don et boutique',
    intro: '',
    plus: [
      { id: 'donTitre', nom: 'Carte don : titre', defaut: 'Faire un don' },
      { id: 'donTexte', nom: 'Carte don : texte', defaut: 'Aidez d’autres pèlerins à venir et le pèlerinage à grandir.' },
      { id: 'boutiqueTitre', nom: 'Carte boutique : titre', defaut: 'La boutique' },
      { id: 'boutiqueTexte', nom: 'Carte boutique : texte', defaut: 'Options payantes et souvenirs du pèlerinage.' },
    ],
  },
  {
    id: 'application',
    nom: 'Application',
    aide: 'Visible seulement par les personnes cochées « Accès à l’application » sur leur fiche.',
    titre: 'L’application',
    menu: 'Application',
    intro: 'L’application du pèlerinage vous est ouverte : carte du parcours, outils de votre équipe, notifications, et tout ce qui fonctionne sans réseau pendant la marche.',
    plus: [{ id: 'bouton', nom: 'Texte du bouton', defaut: 'Ouvrir l’application' }],
  },
];

/** Textes hors sections : en-tête, pied de page et page de connexion. */
export const TEXTES_ESPACE = [
  { id: 'surtitre', groupe: 'tete', nom: 'Petit titre au-dessus du nom', defaut: 'Mon espace pèlerin' },
  { id: 'bonjour', groupe: 'tete', nom: 'Salutation (suivie du prénom)', defaut: 'Bonjour' },
  { id: 'pied', groupe: 'pied', nom: 'Pied de page', defaut: 'Une question ? Écrivez au secrétariat : [secretariat@himmelsweg.fr](mailto:secretariat@himmelsweg.fr)', long: true },
  { id: 'connexionSurtitre', groupe: 'connexion', nom: 'Petit titre', defaut: 'Pèlerinage des 7, 8 et 9 mai 2027' },
  { id: 'connexionTitre', groupe: 'connexion', nom: 'Titre', defaut: 'Mon espace pèlerin' },
  { id: 'connexionLien', groupe: 'connexion', nom: 'Carte « Votre lien personnel »', defaut: 'Votre espace s’ouvre avec le **lien personnel** reçu par e-mail après votre inscription, sans mot de passe.', long: true },
  { id: 'connexionPerdu', groupe: 'connexion', nom: 'Carte « Lien perdu ? »', defaut: '', long: true },
];

const texte = (v, defaut) => (typeof v === 'string' ? v : defaut);
const titre = (v, defaut) => (typeof v === 'string' && v.trim() ? v : defaut);

/**
 * Réglages complets : ceux de config/espace, complétés par les textes d'origine.
 * Les sections suivent l'ordre enregistré ; une section ajoutée plus tard se range à sa place d'origine (à la fin).
 */
export function espaceComplet(config) {
  const c = config && typeof config === 'object' ? config : {};
  const reglees = Array.isArray(c.sections) ? c.sections.filter((s) => s && SECTIONS_ESPACE.some((d) => d.id === s.id)) : [];
  const ordre = [...reglees.map((s) => s.id), ...SECTIONS_ESPACE.map((d) => d.id).filter((id) => !reglees.some((s) => s.id === id))];
  const sections = ordre.map((id) => {
    const d = SECTIONS_ESPACE.find((x) => x.id === id);
    const s = reglees.find((x) => x.id === id) ?? {};
    const plus = Object.fromEntries((d.plus ?? []).map((p) => [p.id, texte(s[p.id], p.defaut)]));
    return {
      id,
      visible: s.visible !== false,
      titre: d.sansTitre ? '' : titre(s.titre, d.titre),
      menu: texte(s.menu, d.menu),
      intro: texte(s.intro, d.intro),
      ...plus,
    };
  });
  const textes = Object.fromEntries(TEXTES_ESPACE.map((t) => [t.id, texte(c[t.id], t.defaut)]));
  return { ...textes, sections };
}

/** Ce qu'on enregistre : seulement ce qui diffère du texte d'origine, pour que les textes d'origine puissent évoluer. */
export function espaceAEnregistrer(complet) {
  const sortie = {};
  TEXTES_ESPACE.forEach((t) => {
    if (complet[t.id] !== t.defaut) sortie[t.id] = String(complet[t.id] ?? '').slice(0, 2000);
  });
  sortie.sections = complet.sections.map((s) => {
    const d = SECTIONS_ESPACE.find((x) => x.id === s.id);
    const r = { id: s.id };
    if (!s.visible) r.visible = false;
    if (!d.sansTitre && s.titre !== d.titre) r.titre = String(s.titre).slice(0, 200);
    if (s.menu !== d.menu) r.menu = String(s.menu).slice(0, 60);
    if (s.intro !== d.intro) r.intro = String(s.intro).slice(0, 2000);
    (d.plus ?? []).forEach((p) => {
      if (s[p.id] !== p.defaut) r[p.id] = String(s[p.id] ?? '').slice(0, 2000);
    });
    return r;
  });
  return sortie;
}
