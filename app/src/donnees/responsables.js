// Présidente et aumônier du pèlerinage : désignés dans l'app par les admins (config/responsables).
// Ils sont administrateurs, signent les textes et les notifications, et sur le site la lettre aux entreprises.
// Une fois désignés, eux seuls peuvent changer ce réglage (vérifié aussi par firebase/firestore.rules).

export const RESPONSABLES = {
  presidente: { titre: 'présidente', libelle: 'Présidente', defaut: 'La présidente' },
  aumonier: { titre: 'aumônier', libelle: 'Aumônier', defaut: 'L’aumônier' },
};

/** Les adresses des responsables, en minuscules (la base s'en sert pour savoir qui peut changer le réglage). */
export const emailsResponsables = (r) =>
  Object.keys(RESPONSABLES)
    .map((k) => r?.[k]?.email?.toLowerCase())
    .filter(Boolean);

/** Personne n'est encore désigné : n'importe quel admin peut faire le premier choix. */
export const peutChangerResponsables = (r, email) => {
  const emails = emailsResponsables(r);
  return emails.length === 0 || (!!email && emails.includes(email.toLowerCase()));
};

/** 'presidente', 'aumonier' ou null pour l'adresse donnée. */
export function titreDe(r, email) {
  if (!email) return null;
  return Object.keys(RESPONSABLES).find((k) => r?.[k]?.email?.toLowerCase() === email.toLowerCase()) ?? null;
}

/** Nom affiché d'un responsable, ou son titre seul s'il n'est pas encore désigné. */
export const nomDe = (r, quoi) => r?.[quoi]?.nom || RESPONSABLES[quoi].defaut;

export const SIGNATURES = [
  ['', 'Sans signature'],
  ['presidente', 'La présidente'],
  ['aumonier', 'L’aumônier'],
  ['les-deux', 'La présidente et l’aumônier'],
];

/** « Sarah du Bourg, présidente », ou les deux sur une ligne. */
export function texteSignature(r, quoi) {
  if (!quoi) return '';
  // Pas encore désigné : « L’aumônier » seul, plutôt que « L’aumônier, aumônier ».
  const une = (k) => (r?.[k]?.nom ? `${r[k].nom}, ${RESPONSABLES[k].titre}` : RESPONSABLES[k].defaut);
  if (quoi === 'les-deux') return r?.presidente?.nom || r?.aumonier?.nom ? `${une('presidente')}, et ${une('aumonier')}` : 'La présidente et l’aumônier';
  return RESPONSABLES[quoi] ? une(quoi) : '';
}

/** Nom proposé pour signer : « Abbé Molin » pour un aumônier, « Prénom Nom » sinon. */
export function nomPropose(quoi, m) {
  if (!m) return '';
  if (quoi === 'aumonier') return m.nom ? `Abbé ${m.nom}` : m.prenom ?? '';
  return `${m.prenom ?? ''} ${m.nom ?? ''}`.trim();
}

const RE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const emailValide = (e) => RE_EMAIL.test(String(e ?? '').trim());

/**
 * Recopie les noms sur le site (reglages.yml : presidente, aumonier), lus par la lettre aux entreprises.
 * Passe par le script Google, comme l'écran « Site ». Renvoie un message à afficher.
 */
export async function majSignaturesSite(donnees, r) {
  const YAML = (await import('yaml')).default;
  const { fichiers } = await donnees.siteLire();
  const f = fichiers.find((x) => x.chemin.endsWith('/reglages.yml'));
  if (!f) throw new Error('Réglages du site introuvables.');
  const reglages = YAML.parse(f.contenu) ?? {};
  const presidente = r?.presidente?.nom ?? '';
  const aumonier = r?.aumonier?.nom ?? '';
  if ((reglages.presidente ?? '') === presidente && (reglages.aumonier ?? '') === aumonier) return 'Le site affiche déjà ces noms.';
  await donnees.siteEcrire(f.chemin, YAML.stringify({ ...reglages, presidente, aumonier }, { lineWidth: 0 }), f.sha);
  return 'Le site est mis à jour : la lettre aux entreprises portera ces noms d’ici quelques minutes.';
}

/** Lien d'inscription envoyé par un admin : l'ami voit « Sarah vous invite » en arrivant. */
export function lienInscription(origine, id, de) {
  const p = new URLSearchParams({ invite: id });
  if (de) p.set('de', de);
  return `${origine}/inscription?${p}`;
}

export const TYPES_INVITATION = {
  pelerin: { nom: 'Un futur pèlerin', detail: 'Il reçoit le lien du formulaire d’inscription.' },
  equipe: { nom: 'Un membre d’équipe', detail: 'Pèlerin ou non : il reçoit son lien personnel vers l’app, avec son rôle.' },
  admin: { nom: 'Un administrateur', detail: 'Il se connecte avec le compte Google de son adresse et voit tout.' },
};

/** Rôles proposés pour un membre d'équipe invité. */
export const ROLES_INVITATION = ['repas', 'logistique', 'chef', 'securite'];
