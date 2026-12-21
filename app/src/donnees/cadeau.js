// Carte cadeau « Offrir le pèlerinage » : textes et e-mail de la carte, date d'envoi au bénéficiaire.
// Module sans dépendance : utilisé par l'app, la démo, les tests ET le script Google.
//
// IMPORTANT : la partie entre « CADEAU DÉBUT » et « CADEAU FIN » est recopiée telle quelle dans
// google/app/Code.gs. Après une modification ici, lancer « node google/app/copier-noyau.mjs ».

// ---- CADEAU DÉBUT ----
const CADEAU_MAX_MOT = 400;
const CADEAU_ADRESSE_INSCRIPTION = 'https://app.himmelsweg.fr/inscription?cadeau=';
// Photos de la carte (séance de Lucie Claisse), servies par l'app pour les e-mails.
const CADEAU_PHOTOS = { F: 'https://app.himmelsweg.fr/cadeau/pelerine.jpg', H: 'https://app.himmelsweg.fr/cadeau/pelerin.jpg' };
const CADEAU_HEURE_ENVOI = 8;

/** Premier jour possible pour l'envoi programmé au bénéficiaire : aujourd'hui (heure de Paris). */
function jourCadeauValide(jour, aujourdhui) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(jour || ''))) return false;
  return jour >= aujourdhui && jour <= '2027-05-01';
}

/** Moment d'envoi (ms) : le jour choisi à 8 h, heure de Paris (hiver UTC+1, été UTC+2). */
function momentEnvoiCadeau(jour) {
  const ete = jour >= '2027-03-28';
  return Date.parse(jour + 'T' + String(CADEAU_HEURE_ENVOI - (ete ? 2 : 1)).padStart(2, '0') + ':00:00Z');
}

/** « jeudi 25 décembre » */
function jourCadeauLong(jour) {
  const j = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const m = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const d = new Date(jour + 'T12:00:00Z');
  return j[d.getUTCDay()] + ' ' + d.getUTCDate() + (d.getUTCDate() === 1 ? 'er' : '') + ' ' + m[d.getUTCMonth()];
}

const echapperCadeau = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Contenu de la carte, pour l'écran, l'image, l'e-mail.
 * c = { code, pour: { prenom, groupe }, de: { prenom, nom }, mot, tarifNom }
 */
function texteCarteCadeau(c) {
  const pour = String((c.pour && c.pour.prenom) || '').trim();
  const femme = c.pour && c.pour.groupe === 'F';
  return {
    titre: pour ? 'Pour vous, ' + pour : 'Pour vous',
    phrase: 'Le pèlerinage Himmelsweg vous est offert',
    dates: 'Vendredi 7, samedi 8 et dimanche 9 mai 2027',
    trajet: 'De Scherwiller à Colmar, ' + (femme ? 'pèlerinage des femmes' : 'pèlerinage des hommes'),
    mot: String(c.mot || '').trim(),
    de: 'De la part de ' + String((c.de && c.de.prenom) || '').trim(),
    code: c.code || '',
    mode: 'Inscrivez-vous sur himmelsweg.fr avec ce code : votre place est déjà payée.',
  };
}

/** E-mail HTML avec la carte. pourOffrant : version envoyée à la personne qui offre (avec ses explications). */
function htmlCarteCadeau(c, pourOffrant) {
  const t = texteCarteCadeau(c);
  const e = echapperCadeau;
  const photo = CADEAU_PHOTOS[c.pour && c.pour.groupe === 'F' ? 'F' : 'H'];
  const lien = CADEAU_ADRESSE_INSCRIPTION + encodeURIComponent(t.code);
  const avant = pourOffrant
    ? '<p style="margin:0 0 14px">Bonjour ' + e((c.de && c.de.prenom) || '') + ',</p>' +
      '<p style="margin:0 0 14px">Merci ! Votre cadeau est payé. Voici la carte à offrir' +
      (c.envoi && c.envoi.email ? ' ; elle partira aussi par e-mail à ' + e(c.envoi.email) + ' le ' + e(jourCadeauLong(c.envoi.jour)) + ' à 8 h.' : '.') +
      ' Vous pouvez l’imprimer, ou transférer cet e-mail.</p>'
    : '<p style="margin:0 0 14px">Bonjour ' + e((c.pour && c.pour.prenom) || '') + ',</p>' +
      '<p style="margin:0 0 14px">' + e(String((c.de && c.de.prenom) || '').trim() + ' ' + String((c.de && c.de.nom) || '').trim()).trim() + ' vous offre une place au pèlerinage Himmelsweg.</p>';
  const carte =
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;border:1px solid #e6dcd3;border-radius:14px;overflow:hidden;background:#fbf7f2">' +
    '<tr><td><img src="' + photo + '" alt="" width="560" style="display:block;width:100%;height:auto;max-height:300px;object-fit:cover"></td></tr>' +
    '<tr><td style="padding:22px 26px 26px;text-align:center;font-family:Georgia,\'Times New Roman\',serif;color:#2b211d">' +
    '<p style="margin:0;font-size:13px;letter-spacing:3px;text-transform:uppercase;color:#b32d24">Carte cadeau</p>' +
    '<p style="margin:8px 0 4px;font-size:26px">' + e(t.titre) + '</p>' +
    '<p style="margin:0 0 14px;font-size:18px">' + e(t.phrase) + '</p>' +
    '<p style="margin:0;font-size:15px;color:#5b4b45">' + e(t.dates) + '<br>' + e(t.trajet) + '</p>' +
    (t.mot ? '<p style="margin:18px 0 0;font-style:italic;font-size:16px">« ' + e(t.mot).replace(/\n/g, '<br>') + ' »</p>' : '') +
    '<p style="margin:12px 0 0;font-size:15px">' + e(t.de) + '</p>' +
    '<p style="margin:22px auto 6px;display:inline-block;border:2px solid #b32d24;border-radius:10px;padding:10px 18px;font-family:\'Courier New\',monospace;font-size:22px;letter-spacing:2px;color:#b32d24;font-weight:bold">' + e(t.code) + '</p>' +
    '<p style="margin:6px 0 0;font-size:14px;color:#5b4b45">' + e(t.mode) + '</p>' +
    '</td></tr></table>';
  const bouton = pourOffrant
    ? ''
    : '<p style="margin:22px 0"><a href="' + e(lien) + '" style="display:inline-block;background:#b32d24;color:#ffffff;padding:12px 22px;border-radius:24px;text-decoration:none;font-weight:bold">Je m’inscris avec mon code</a></p>';
  const apres = pourOffrant
    ? '<p style="margin:18px 0 0">La personne s’inscrit elle-même avec le code (sa fiche, ses réponses), sans rien payer. La carte reste aussi visible ici : <a href="' + e(c.lienCarte || '') + '" style="color:#b32d24">voir et imprimer la carte</a>.</p>'
    : '';
  return (
    '<div style="font-family:Georgia,\'Times New Roman\',serif;font-size:16px;line-height:1.55;color:#2b211d;max-width:560px">' +
    '<div style="border-top:4px solid #b32d24;padding-top:16px">' + avant + carte + bouton + apres +
    '<p style="margin:24px 0 0;color:#5b4b45">Le secrétariat du pèlerinage Himmelsweg</p></div>' +
    '<p style="margin:28px 0 0;font-size:13px;color:#8a7b74">Pèlerinage Himmelsweg · Photos © Lucie Claisse · pour répondre, écrivez simplement en retour de cet e-mail.</p>' +
    '</div>'
  );
}

/** Version texte du même e-mail (pour les messageries sans HTML). */
function texteEmailCadeau(c, pourOffrant) {
  const t = texteCarteCadeau(c);
  return [
    pourOffrant ? 'Bonjour ' + ((c.de && c.de.prenom) || '') + ',' : 'Bonjour ' + ((c.pour && c.pour.prenom) || '') + ',',
    '',
    pourOffrant ? 'Merci ! Votre cadeau est payé. Voici la carte à offrir.' : t.de + ' vous offre une place au pèlerinage Himmelsweg.',
    '',
    t.titre,
    t.phrase,
    t.dates,
    t.trajet,
    t.mot ? '« ' + t.mot + ' »' : '',
    t.de,
    '',
    'Code : ' + t.code,
    t.mode,
    pourOffrant ? 'Carte à imprimer : ' + (c.lienCarte || '') : 'Je m’inscris avec mon code : ' + CADEAU_ADRESSE_INSCRIPTION + encodeURIComponent(t.code),
    '',
    'Le secrétariat du pèlerinage Himmelsweg',
  ]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '')
    .join('\n');
}
// ---- CADEAU FIN ----

export { CADEAU_ADRESSE_INSCRIPTION, CADEAU_MAX_MOT, CADEAU_PHOTOS, htmlCarteCadeau, jourCadeauLong, jourCadeauValide, momentEnvoiCadeau, texteCarteCadeau, texteEmailCadeau };
