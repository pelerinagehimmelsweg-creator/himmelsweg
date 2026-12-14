// E-mail groupé envoyé par un admin (onglet Messages → Envoyer un e-mail).
// IMPORTANT : la partie entre « E-MAILS DÉBUT » et « E-MAILS FIN » est recopiée telle quelle
// dans le script Google (google/app/Code.gs) par : node google/app/copier-noyau.mjs
// L'aperçu de l'app et l'e-mail réellement envoyé suivent donc exactement les mêmes règles.

// ---- E-MAILS DÉBUT ----
const EMAIL_CIBLES = ['tous', 'chapitre', 'role', 'non_payes'];
// Gmail gratuit : 100 destinataires par jour pour un script. On en garde quelques-uns pour les e-mails
// automatiques (liens après paiement, relances, lien perdu) ; le reste part dès que Gmail le permet.
const EMAIL_RESERVE = 15;
const EMAIL_MAX_SUJET = 120;
const EMAIL_MAX_TEXTE = 5000;

const adresseEmail = (v) => String(v || '').trim().toLowerCase();
const emailValide = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 120;

/**
 * Qui reçoit l'e-mail : une adresse = un e-mail (une famille qui partage une adresse en reçoit un seul).
 * cible : 'tous' | 'chapitre' (valeur = id du chapitre) | 'role' (valeur = équipe, ou 'chorale')
 *       | 'non_payes' (la personne qui a inscrit et doit encore payer).
 * Rend { groupes: [{ email, prenoms, ids, prenomsIds, dossiers }], personnes, sansAdresse }, trié par adresse.
 */
function destinatairesEmail(membres, dossiers, cible, valeur) {
  const groupes = {};
  let personnes = 0;
  let sansAdresse = 0;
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
  if (cible === 'non_payes') {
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
 */
function blocsEmail(prenoms, texte, signature, liens) {
  const blocs = [{ type: 'texte', texte: bonjourEmail(prenoms) }];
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

/** Libellés des boutons : « Ouvrir mon espace », ou « Espace de Marie » quand une adresse sert à plusieurs. */
function libellesBoutons(groupe, cible) {
  if (cible === 'non_payes') {
    if (groupe.dossiers.length <= 1) return groupe.dossiers.map(() => 'Payer mon inscription');
    return groupe.dossiers.map((d) => 'Payer l’inscription de ' + (d.noms.join(', ') || 'mon dossier'));
  }
  if (groupe.ids.length <= 1) return groupe.ids.map(() => 'Ouvrir mon espace');
  return groupe.ids.map((id, i) => 'Espace de ' + (groupe.prenomsIds[i] || 'la personne ' + (i + 1)));
}
// ---- E-MAILS FIN ----

export { EMAIL_CIBLES, EMAIL_MAX_SUJET, EMAIL_MAX_TEXTE, EMAIL_RESERVE, blocsEmail, bonjourEmail, destinatairesEmail, libellesBoutons };
