// E-mail groupé envoyé par un admin (onglet Messages → Envoyer un e-mail).
// IMPORTANT : la partie entre « E-MAILS DÉBUT » et « E-MAILS FIN » est recopiée telle quelle
// dans le script Google (google/app/Code.gs) par : node google/app/copier-noyau.mjs
// L'aperçu de l'app et l'e-mail réellement envoyé suivent donc exactement les mêmes règles.

// ---- E-MAILS DÉBUT ----
const EMAIL_CIBLES = ['tous', 'chapitre', 'role', 'non_payes', 'adresses'];
// Gmail gratuit : 100 destinataires par jour pour un script. Pas de réserve (choix de florent, 16/12/2026) :
// l'e-mail groupé part tout de suite ; les e-mails automatiques du jour peuvent alors attendre le lendemain.
const EMAIL_RESERVE = 0;
const EMAIL_MAX_SUJET = 120;
const EMAIL_MAX_TEXTE = 5000;
// Boutons à cocher à chaque envoi, ajoutés après le texte, dans cet ordre.
// « perso » = le bouton propre à chacun : son espace pèlerin, ou le paiement de son inscription.
const EMAIL_BOUTONS = [
  ['perso', ''],
  ['inscrire', 'Je m’inscris'],
  ['inviter', 'Inviter des amis'],
  ['offrir', 'Offrir le pèlerinage'],
  ['don', 'Faire un don'],
  ['boutique', 'La boutique'],
  ['site', 'Découvrir le site'],
];
// Adresses des boutons ; don et boutique suivent le réglage « Boutique et don » de l'app (config/app).
const EMAIL_LIENS = {
  inscrire: 'https://himmelsweg.fr/inscription/',
  inviter: 'https://himmelsweg.fr/inviter/',
  offrir: 'https://himmelsweg.fr/offrir/',
  don: 'https://www.helloasso.com/associations/association-pour-le-culte-catholique-traditionnel-en-alsace/formulaires/5',
  boutique: 'https://www.helloasso.com/associations/association-pour-le-culte-catholique-traditionnel-en-alsace/boutiques/boutique-himmelsweg',
  site: 'https://himmelsweg.fr/',
};
// Liste d'adresses collée par l'admin (ex. : pèlerins des années passées, pas encore inscrits).
const EMAIL_MAX_ADRESSES = 400;

const adresseEmail = (v) => String(v || '').trim().toLowerCase();
const emailValide = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 120;

/**
 * Adresses collées telles qu'elles viennent d'un carnet d'adresses ou d'un e-mail :
 * « 1. Anne Martin <anne@x.fr>, », « "anne@x.fr" <anne@x.fr> », une par ligne ou séparées par des virgules.
 * Rend { adresses: [adresses uniques, en minuscules, dans l'ordre], refusees: [morceaux sans adresse valable] }.
 */
function analyserAdresses(texte) {
  const adresses = [];
  const refusees = [];
  String(texte || '')
    .split(/[\n,;]+/)
    .map((m) => m.trim())
    .filter(Boolean)
    .forEach((m) => {
      const entre = /<([^<>\s]+)>/.exec(m);
      const brut = entre ? entre[1] : m.replace(/^\d+[.)]\s*/, '').replace(/^["']+|["']+$/g, '');
      const a = adresseEmail(brut);
      if (!emailValide(a)) {
        // Un numéro seul (« 12. ») ou un nom coupé par une virgule n'est pas une erreur à signaler.
        if (/@/.test(m)) refusees.push(m);
        return;
      }
      if (adresses.indexOf(a) === -1) adresses.push(a);
    });
  return { adresses, refusees };
}

/**
 * Qui reçoit l'e-mail : une adresse = un e-mail (une famille qui partage une adresse en reçoit un seul).
 * cible : 'tous' | 'chapitre' (valeur = id du chapitre) | 'role' (valeur = équipe, ou 'chorale')
 *       | 'non_payes' (la personne qui a inscrit et doit encore payer)
 *       | 'adresses' (valeur = liste d'adresses ; celles déjà inscrites cette année sont mises de côté).
 * Rend { groupes: [{ email, prenoms, ids, prenomsIds, dossiers }], personnes, sansAdresse, dejaInscrits }, trié par adresse.
 */
function destinatairesEmail(membres, dossiers, cible, valeur) {
  const groupes = {};
  let personnes = 0;
  let sansAdresse = 0;
  let dejaInscrits = 0;
  const ajouter = (email, prenom, id, dossier) => {
    personnes++;
    const a = adresseEmail(email);
    if (!emailValide(a)) {
      sansAdresse++;
      return;
    }
    const g = groupes[a] || (groupes[a] = { email: a, prenoms: [], ids: [], prenomsIds: [], dossiers: [] });
    const p = String(prenom || '').trim();
    if (p && g.prenoms.indexOf(p) === -1) g.prenoms.push(p);
    if (id) {
      g.ids.push(id);
      g.prenomsIds.push(p);
    }
    if (dossier) g.dossiers.push(dossier);
  };
  if (cible === 'adresses') {
    // Déjà inscrit cette année (fiche ou personne qui a fait l'inscription) : pas d'invitation.
    const inscrits = {};
    (membres || []).filter((m) => m.statut !== 'annule').forEach((m) => (inscrits[adresseEmail(m.email)] = true));
    (dossiers || []).filter((d) => d.statut !== 'annule' && d.payeur).forEach((d) => (inscrits[adresseEmail(d.payeur.email)] = true));
    (Array.isArray(valeur) ? valeur : []).slice(0, EMAIL_MAX_ADRESSES).forEach((email) => {
      if (inscrits[adresseEmail(email)]) dejaInscrits++;
      else ajouter(email, '', null, null);
    });
  } else if (cible === 'non_payes') {
    (dossiers || [])
      .filter((d) => d.statut === 'en_attente' && d.payeur)
      .forEach((d) => ajouter(d.payeur.email, d.payeur.prenom, null, { id: d.id, noms: d.noms || [] }));
  } else if (EMAIL_CIBLES.indexOf(cible) !== -1) {
    (membres || [])
      .filter((m) => m.statut !== 'en_attente' && m.statut !== 'annule')
      .filter((m) =>
        cible === 'tous'
          ? true
          : cible === 'chapitre'
            ? !!valeur && m.chapitre === valeur
            : (m.roles || []).indexOf(valeur) !== -1 || (valeur === 'chorale' && (m.reponses || {}).chorale === 'Oui'),
      )
      .forEach((m) => ajouter(m.email, m.prenom, m.id, null));
  }
  return {
    groupes: Object.keys(groupes)
      .sort()
      .map((k) => groupes[k]),
    personnes,
    sansAdresse,
    dejaInscrits,
  };
}

/** « Bonjour Marie, » ; « Bonjour Marie et Paul, » ; « Bonjour Marie, Paul et Jean, » ; « Bonjour, ». */
function bonjourEmail(prenoms) {
  const p = (prenoms || []).filter(Boolean);
  if (!p.length) return 'Bonjour,';
  if (p.length === 1) return 'Bonjour ' + p[0] + ',';
  return 'Bonjour ' + p.slice(0, -1).join(', ') + ' et ' + p[p.length - 1] + ',';
}

/**
 * Contenu de l'e-mail, en blocs : { type: 'texte', texte } ou { type: 'bouton', texte, lien }.
 * liens = [{ libelle, url }] : un bouton par personne (espace pèlerin) ou par inscription à payer.
 * prenoms = null : pas de « Bonjour » ajouté (l'admin écrit sa propre formule, ex. « Chères pèlerines, »).
 */
function blocsEmail(prenoms, texte, signature, liens) {
  const blocs = prenoms === null ? [] : [{ type: 'texte', texte: bonjourEmail(prenoms) }];
  String(texte || '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .filter((p) => p.trim())
    .forEach((p) => blocs.push({ type: 'texte', texte: p.trim() }));
  (liens || []).forEach((l) => blocs.push({ type: 'bouton', texte: l.libelle, lien: l.url }));
  blocs.push({ type: 'signature', texte: String(signature || '').trim() || 'Le secrétariat du pèlerinage Himmelsweg' });
  return blocs;
}

/** Boutons cochés au départ : le bouton de chacun, ou « Je m'inscris » pour une liste d'adresses. */
const boutonsParDefaut = (cible) => (cible === 'adresses' ? ['inscrire'] : ['perso']);

/** Boutons possibles pour cette cible (pas de bouton personnel pour une liste d'adresses : ils ne sont pas inscrits). */
const boutonsPossibles = (cible) => EMAIL_BOUTONS.filter(([id]) => !(id === 'perso' && cible === 'adresses')).map(([id]) => id);

/** Boutons cochés, nettoyés et dans l'ordre ; un ancien envoi sans choix garde les boutons par défaut. */
function boutonsChoisis(cible, boutons) {
  if (!Array.isArray(boutons)) return boutonsParDefaut(cible);
  return boutonsPossibles(cible).filter((id) => boutons.indexOf(id) !== -1);
}

/** Boutons communs à tous ({ libelle, url }), à mettre après les boutons personnels. config = config/app. */
function boutonsCommuns(boutons, config) {
  const c = config || {};
  return EMAIL_BOUTONS.filter(([id]) => id !== 'perso' && boutons.indexOf(id) !== -1).map(([id, libelle]) => ({
    libelle,
    url: (id === 'don' || id === 'boutique') && /^https:\/\//.test(c[id] || '') ? c[id] : EMAIL_LIENS[id],
  }));
}

/** Libellés des boutons : « Ouvrir mon espace », ou « Espace de Marie » quand une adresse sert à plusieurs. */
function libellesBoutons(groupe, cible) {
  if (cible === 'adresses') return [];
  if (cible === 'non_payes') {
    if (groupe.dossiers.length <= 1) return groupe.dossiers.map(() => 'Payer mon inscription');
    return groupe.dossiers.map((d) => 'Payer l’inscription de ' + (d.noms.join(', ') || 'mon dossier'));
  }
  if (groupe.ids.length <= 1) return groupe.ids.map(() => 'Ouvrir mon espace');
  return groupe.ids.map((id, i) => 'Espace de ' + (groupe.prenomsIds[i] || 'la personne ' + (i + 1)));
}
const echapperEmail = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** L'e-mail en HTML (le même pour l'envoi par le script et pour « Copier pour Gmail »). */
function htmlEmail(blocs) {
  const corps = blocs
    .map((b) => {
      const t = echapperEmail(b.texte).replace(/\n/g, '<br>');
      if (b.type === 'bouton') {
        return `<p style="margin:18px 0"><a href="${echapperEmail(b.lien)}" style="display:inline-block;background:#b32d24;color:#ffffff;padding:12px 22px;border-radius:24px;text-decoration:none;font-weight:bold">${t}</a></p>`;
      }
      if (b.type === 'signature') return `<p style="margin:24px 0 0;color:#5b4b45">${t}</p>`;
      return `<p style="margin:0 0 14px">${t}</p>`;
    })
    .join('');
  return (
    '<div style="font-family:Georgia,\'Times New Roman\',serif;font-size:16px;line-height:1.55;color:#2b211d;max-width:560px">' +
    '<div style="border-top:4px solid #b32d24;padding-top:16px">' + corps + '</div>' +
    '<p style="margin:28px 0 0;font-size:13px;color:#8a7b74">Pèlerinage Himmelsweg · pour répondre, écrivez simplement en retour de cet e-mail.</p>' +
    '</div>'
  );
}

/** L'e-mail en texte simple (boutons : « Libellé : adresse »). */
const texteEmail = (blocs) => blocs.map((b) => (b.type === 'bouton' ? b.texte + ' : ' + b.lien : b.texte)).join('\n\n');

/**
 * Prénoms à saluer, ou null : pas de « Bonjour Marie, » ajouté (case décochée par l'admin, ou liste d'adresses :
 * on n'y connaît pas les prénoms). bonjour absent (ancien envoi) = bonjour ajouté.
 */
const prenomsEmail = (groupe, cible, bonjour) => (cible === 'adresses' || bonjour === false ? null : groupe ? groupe.prenoms : []);
// ---- E-MAILS FIN ----

export { EMAIL_BOUTONS, EMAIL_CIBLES, EMAIL_MAX_ADRESSES, EMAIL_MAX_SUJET, EMAIL_MAX_TEXTE, EMAIL_RESERVE, analyserAdresses, blocsEmail, bonjourEmail, htmlEmail, texteEmail, boutonsChoisis, boutonsCommuns, boutonsParDefaut, boutonsPossibles, destinatairesEmail, libellesBoutons, prenomsEmail };
