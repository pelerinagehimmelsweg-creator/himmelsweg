/**
 * Script Google de l'application app.himmelsweg.fr
 * (projet Apps Script séparé de celui des formulaires du site).
 *
 * Il tourne sur le compte pelerinagehimmelsweg@gmail.com et fait quatre choses :
 *  1. il reçoit les inscriptions remplies dans l'app (app.himmelsweg.fr/inscription),
 *     vérifie les réponses et le prix, crée les fiches puis prépare le paiement HelloAsso ;
 *  2. toutes les 15 minutes, il regarde les paiements reçus, envoie les liens personnels
 *     et relance les inscriptions non payées (après 3 jours puis 10 jours) ;
 *  3. il envoie les e-mails depuis Gmail, au nom de secretariat@himmelsweg.fr ;
 *  4. quand quelqu'un ouvre son lien, il vérifie la clé et ouvre sa session dans l'app ;
 *  5. il enregistre sur GitHub les modifications du site faites dans l'app (écran « Site » des admins) ;
 *  6. il range dans le Drive les photos déposées par les pèlerins (dossier « Himmelsweg – photos du pèlerinage »).
 *  7. il recopie toutes les 15 minutes inscrits, chapitres, équipes et paiements dans un Google Sheets privé du Drive
 *     (dossier « Himmelsweg – inscriptions »).
 *  8. il envoie les e-mails groupés écrits par les admins (onglet Messages), en respectant la limite de Gmail (le reste part tout seul plus tard).
 *  9. il vend les cartes cadeaux « Offrir le pèlerinage » (paiement HelloAsso, code, e-mail de la carte).
 *
 * Réglages : Paramètres du projet → Propriétés du script (jamais dans le code ni dans un chat).
 *   HELLOASSO_CLIENT_ID, HELLOASSO_CLIENT_SECRET : clé API HelloAsso
 *   HELLOASSO_ORGANISATION : association-pour-le-culte-catholique-traditionnel-en-alsace
 *   FIREBASE_CLE : contenu complet du fichier JSON de la clé du compte de service Firebase
 *   GITHUB_CLE : clé GitHub limitée au dépôt himmelsweg (droit « Contents : read and write »)
 * Installation pas à pas : google/app/README.md
 */

const PROJET_FIREBASE = 'himmelsweg-cbd26';
const ADRESSE_APP = 'https://app.himmelsweg.fr';
// Espace pèlerin sur le site : là où mènent les liens personnels (l'app est réservée aux personnes cochées par un admin).
const ADRESSE_ESPACE = 'https://himmelsweg.fr/mon-espace/';
const EXPEDITEUR = 'secretariat@himmelsweg.fr';
const API_HELLOASSO = 'https://api.helloasso.com';
const FIRESTORE = `https://firestore.googleapis.com/v1/projects/${PROJET_FIREBASE}/databases/(default)/documents`;
const RELANCES_JOURS = [3, 10];
const MAX_PERSONNES = 10;
// Clé web publique du projet Firebase (la même que dans l'app) : sert à vérifier qui appelle.
const CLE_WEB = 'AIzaSyAr-mO39_gnd3-nzPpzyqXD7ns5xpruWtA';
// Site himmelsweg.fr : textes et photos dans le dépôt GitHub, publiés à chaque modification de main.
const DEPOT_SITE = 'pelerinagehimmelsweg-creator/himmelsweg';
const BRANCHE_SITE = 'main';
const SITE_TEXTES = /^site\/src\/content\/(pages\/[a-z0-9-]+\.md|site\/[a-z0-9-]+\.yml)$/;
const SITE_PHOTOS = /^site\/src\/assets\/photos\/[a-z0-9-]+\.(jpg|jpeg|png|webp|gif)$/;

/* ------------------------------------------------------------------ */
/* À lancer une fois à la main : vérifie les réglages et programme le  */
/* suivi automatique toutes les 15 minutes.                           */
/* ------------------------------------------------------------------ */

function installer() {
  const p = PropertiesService.getScriptProperties().getProperties();
  const manque = ['HELLOASSO_CLIENT_ID', 'HELLOASSO_CLIENT_SECRET', 'HELLOASSO_ORGANISATION', 'FIREBASE_CLE'].filter((k) => !p[k]);
  if (manque.length) throw new Error('Réglages manquants dans les propriétés du script : ' + manque.join(', '));
  ScriptApp.getProjectTriggers()
    .filter((t) => ['suivre', 'synchroniser'].indexOf(t.getHandlerFunction()) !== -1)
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('suivre').timeBased().everyMinutes(15).create();
  jetonGoogle_(); // vérifie la clé Firebase
  jetonHelloAsso_(); // vérifie la clé HelloAsso
  Logger.log('Tableur du Drive : ' + majTableur()); // crée le Google Sheets (et demande l'accès à Sheets)
  Logger.log('Installation terminée. Paiements et relances suivis toutes les 15 minutes.');
  Logger.log('Alias Gmail ' + EXPEDITEUR + (GmailApp.getAliases().indexOf(EXPEDITEUR) === -1 ? ' INTROUVABLE : les e-mails partiront de l’adresse Gmail.' : ' trouvé.'));
}

/* ------------------------------------------------------------------ */
/* Appels de l'app                                                     */
/* ------------------------------------------------------------------ */

function doPost(e) {
  let demande = {};
  try {
    demande = JSON.parse((e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ erreur: 'Demande invalide.' });
  }
  try {
    if (demande.action === 'connexion') return json_(connexion_(demande));
    if (demande.action === 'lienAdmin') return json_(lienAdmin_(demande));
    if (demande.action === 'connexionLienAdmin') return json_(connexionLienAdmin_(demande));
    if (demande.action === 'lienEspace') return json_(lienEspace_(demande));
    if (demande.action === 'lienApp') return json_(lienApp_(demande));
    if (demande.action === 'inscription') return json_(inscrire_(demande));
    if (demande.action === 'payer') return json_(payer_(demande.ref));
    if (demande.action === 'cadeau') return json_(cadeau_(demande));
    if (demande.action === 'cadeauEtat') return json_(cadeauEtat_(demande.ref));
    if (demande.action === 'cadeauPayer') return json_(cadeauPayer_(demande.ref));
    if (demande.action === 'cadeauCode') return json_(cadeauCode_(demande));
    if (demande.action === 'cadeauAdmin') return json_(cadeauAdmin_(demande));
    if (demande.action === 'verifier') return json_(verifier_(demande.ref));
    if (demande.action === 'notifier') return json_(notifier_(demande));
    if (demande.action === 'site') return json_(site_(demande));
    if (demande.action === 'inviter') return json_(inviter_(demande));
    if (demande.action === 'email') return json_(email_(demande));
    if (demande.action === 'emailEssai') return json_(emailEssai_(demande));
    if (demande.action === 'photo') return json_(photo_(demande));
    if (demande.action === 'photoTri') return json_(photoTri_(demande));
    if (demande.action === 'photoSupprimer') return json_(photoSupprimer_(demande));
    return json_({ erreur: 'Demande invalide.' });
  } catch (err) {
    console.error(err);
    if (err.pourLaPersonne) return json_({ erreur: err.message, details: err.details });
    return json_({ erreur: 'Le service est momentanément indisponible. Réessayez dans quelques minutes.' });
  }
}

function refus_(message, details) {
  const e = new Error(message);
  e.pourLaPersonne = true;
  e.details = details;
  return e;
}

// Les liens personnels des pèlerins servent jusqu'à la fin du pèlerinage et de ses suites (photos, questionnaire).
// Après cette date, un e-mail transféré ou retrouvé n'ouvre plus la fiche (ni ses données de santé).
const LIENS_JUSQU_A = '2028-01-31T23:59:59+01:00';
function connexion_(demande) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(demande.cle || '')) return { erreur: 'Demande invalide.' };
  if (Date.now() > new Date(LIENS_JUSQU_A).getTime()) return { erreur: 'Le pèlerinage est terminé : ce lien n’est plus valable. Pour une nouvelle édition, inscrivez-vous à nouveau.' };
  const lien = lireDocument_('liens/' + demande.cle);
  if (lien && lien.dossier) return connexionPayeur_(lien.dossier);
  if (!lien || !lien.membreId) return { erreur: 'Ce lien n’est plus valable. Demandez-en un nouveau au secrétariat.' };
  const membre = lireDocument_('membres/' + lien.membreId);
  return { jeton: jetonDeConnexion_(lien.membreId, droitsDossier_(membre)) };
}

// Inscription payée ou confirmée : les fiches s'ouvrent. Avant, ni les liens ni l'espace ne donnent accès.
const DOSSIER_OUVERT_ = (dossier) => !!dossier && ['en_attente', 'a_valider', 'annule'].indexOf(dossier.statut) === -1;

/**
 * La personne qui a payé voit aussi les fiches de tous ceux qu'elle a inscrits (parent et enfants…).
 * Sa session porte alors « dossier » : l'identifiant de l'inscription, vérifié par les règles de la base.
 */
function droitsDossier_(membre) {
  if (!membre || !membre.dossier) return undefined;
  const dossier = lireDocument_('dossiers/' + membre.dossier);
  if (!DOSSIER_OUVERT_(dossier) || (dossier.membres || []).length < 2) return undefined;
  return String(membre.email || '').trim().toLowerCase() === dossier.payeur.email ? { dossier: membre.dossier } : undefined;
}

/**
 * Lien de la personne qui a payé (espace « payeur ») : si elle est elle-même inscrite (même adresse), on ouvre sa fiche ;
 * sinon (un parent qui inscrit ses enfants sans venir), une session sans fiche, qui voit les personnes inscrites.
 */
function connexionPayeur_(ref) {
  const dossier = lireDocument_('dossiers/' + ref);
  if (!dossier) return { erreur: 'Ce lien n’est plus valable. Demandez-en un nouveau au secrétariat.' };
  if (!DOSSIER_OUVERT_(dossier)) {
    return { erreur: dossier.statut === 'a_valider'
      ? 'Votre espace s’ouvrira dès que le secrétariat aura confirmé l’inscription. Vous recevrez un e-mail.'
      : 'Votre espace s’ouvrira dès réception du paiement (quelques minutes). Vous recevrez aussi un e-mail.' };
  }
  const plusieurs = (dossier.membres || []).length > 1;
  for (const id of dossier.membres || []) {
    const m = lireDocument_('membres/' + id);
    if (m && String(m.email || '').trim().toLowerCase() === dossier.payeur.email) {
      return { jeton: jetonDeConnexion_(id, plusieurs ? { dossier: ref } : undefined) };
    }
  }
  return { jeton: jetonDeConnexion_('payeur-' + ref.slice(0, 40), { dossier: ref, prenom: String(dossier.payeur.prenom || '').slice(0, 40) }) };
}

/** Clé du lien « payeur » d'une inscription, créée la première fois. */
function cleEspace_(ref, dossier) {
  if (dossier.cleEspace) return dossier.cleEspace;
  const cle = nouvelleCle_();
  enregistrer_([
    ecriture_('liens/' + cle, { dossier: ref, cree: new Date() }),
    ecriture_('dossiers/' + ref, { cleEspace: cle }, { champs: ['cleEspace'] }),
  ]);
  dossier.cleEspace = cle;
  return cle;
}

/**
 * Lien perdu : la personne tape son adresse dans l'espace et reçoit ses liens par e-mail (fiches à cette adresse,
 * et l'espace des personnes qu'elle a inscrites). La réponse est toujours la même, pour ne rien révéler.
 */
const LIEN_ESPACE_PAR_HEURE = 3;
function lienEspace_(d) {
  const email = String(d.email || '').trim().toLowerCase();
  const reponse = { envoye: true };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) throw refus_('Adresse e-mail invalide.');
  if (Date.now() > new Date(LIENS_JUSQU_A).getTime()) return reponse;
  const cache = CacheService.getScriptCache();
  const cleCache = 'lienEspace_' + Utilities.base64EncodeWebSafe(email).slice(0, 200);
  const n = Number(cache.get(cleCache) || 0);
  if (n >= LIEN_ESPACE_PAR_HEURE) return reponse;
  cache.put(cleCache, String(n + 1), 3600);
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    const liens = [];
    const vus = {};
    listerCollection_('membres')
      .filter((m) => String(m.email || '').trim().toLowerCase() === email && m.statut !== 'en_attente')
      .forEach((m) => {
        const l = lireDocument_(`membres/${m.id}/admin/lien`);
        if (!l || !l.cle) return;
        vus[m.id] = true;
        liens.push({ nom: (m.prenom + ' ' + (m.nom || '')).trim(), url: ADRESSE_ESPACE + '#cle=' + l.cle });
      });
    // Personnes inscrites par cette adresse, sans fiche à son nom : l'espace « payeur ».
    listerCollection_('dossiers')
      .filter((x) => x.payeur && x.payeur.email === email && DOSSIER_OUVERT_(x) && !(x.membres || []).some((id) => vus[id]))
      .forEach((x) => liens.push({ nom: 'Les personnes que vous avez inscrites (' + (x.noms || []).join(', ') + ')', url: ADRESSE_ESPACE + '#cle=' + cleEspace_(x.id, x) }));
    if (!liens.length) return reponse;
    const texte = [
      'Bonjour,',
      '',
      liens.length > 1 ? 'Voici les liens personnels demandés pour l’espace pèlerin Himmelsweg :' : 'Voici votre lien personnel vers votre espace pèlerin Himmelsweg :',
      '',
    ];
    liens.forEach((l) => texte.push(liens.length > 1 ? l.nom + ' :' : '', l.url, ''));
    texte.push('Ce lien est personnel : merci de ne pas le transmettre.', 'Vous n’avez rien demandé ? Ignorez simplement ce message.', '', 'Le secrétariat du pèlerinage Himmelsweg');
    envoyer_(email, 'Votre lien vers l’espace pèlerin Himmelsweg', texte.filter((l, i) => l !== '' || texte[i - 1] !== '').join('\n'), liens.length === 1 ? liens[0].url : null, 'Ouvrir mon espace');
  } finally {
    verrou.releaseLock();
  }
  return reponse;
}

/** Bouton « Ouvrir l'application » de l'espace : seulement pour les personnes cochées par un admin. */
function lienApp_(d) {
  const appelant = qui_(d.idToken);
  const m = appelant.uid ? lireDocument_('membres/' + appelant.uid) : null;
  if (!m || m.app !== true) throw refus_('L’application n’est pas ouverte pour vous. Tout est dans votre espace.');
  const l = lireDocument_(`membres/${appelant.uid}/admin/lien`);
  if (!l || !l.cle) throw refus_('Lien introuvable : écrivez au secrétariat.');
  return { url: ADRESSE_APP + '/#cle=' + l.cle };
}

/**
 * Connexion des admins : un seul lien par admin, permanent, envoyé par e-mail depuis le secrétariat.
 * Le même lien marche sur tous ses appareils, tant que son adresse est dans la liste des admins.
 * Depuis l'espace admin, un admin l'envoie à un autre admin (invitation, lien perdu) ou se l'envoie à lui-même.
 * d = { idToken (admin qui envoie), email (admin qui reçoit, éventuellement lui-même), de (nom de l'expéditeur),
 *       invitation (true : e-mail d'accueil d'un nouvel admin), prenom }
 * Le lien n'est jamais renvoyé à l'app : il ne part qu'à l'adresse de l'admin, pour qu'aucun admin n'entre au nom d'un autre.
 */
function lienAdmin_(d) {
  const appelant = qui_(d.idToken);
  if (!appelant.admin) throw refus_('Réservé aux administrateurs.');
  const email = String(d.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) throw refus_('Adresse e-mail invalide.');
  if (!lireDocument_('admins/' + encodeURIComponent(email))) throw refus_('Cette adresse n’est pas administratrice.');
  const cache = CacheService.getScriptCache();
  const cleCache = 'lien_admin_' + email;
  if (cache.get(cleCache)) throw refus_('Un lien vient déjà de partir vers cette adresse. Réessayez dans une minute.');
  cache.put(cleCache, '1', 60);
  // Toujours le même lien pour un admin : on reprend le sien s'il existe (les anciens liens à durée limitée sont remplacés).
  const siens = listerCollection_('liensAdmin').filter((l) => String(l.email || '').toLowerCase() === email);
  let cle = (siens.filter((l) => !l.expire)[0] || {}).id;
  const ecritures = siens.filter((l) => l.id !== cle).map((l) => ({ delete: nomDocument_('liensAdmin/' + l.id) }));
  if (!cle) {
    cle = nouvelleCle_();
    ecritures.push(ecriture_('liensAdmin/' + cle, { email, par: appelant.email || '', cree: new Date() }, { existe: false }));
  }
  if (ecritures.length) enregistrer_(ecritures);
  const lien = `${ADRESSE_APP}/#admin=${cle}`;
  const court = (v, n) => String(v || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
  const de = court(d.de, 80);
  const prenom = court(d.prenom, 40);
  const garder = 'Gardez précieusement cet e-mail : ce lien est votre accès personnel à l’espace admin, sur votre téléphone comme sur votre ordinateur, aussi souvent que nécessaire. Ne le transmettez à personne. Si vous êtes aussi inscrit au pèlerinage, vous y retrouverez vos deux espaces, pèlerin et admin.';
  const moiMeme = appelant.email && appelant.email === email;
  let sujet, texte;
  if (d.invitation) {
    sujet = 'Vous êtes administrateur de l’application du pèlerinage Himmelsweg';
    texte = [prenom ? `Bonjour ${prenom},` : 'Bonjour,', '', 'Vous êtes maintenant administrateur de l’application du pèlerinage Himmelsweg : inscriptions, chapitres, notifications, site internet.', '', 'Pour vous connecter, ouvrez ce lien :', lien, '', garder, '', 'À bientôt sur le chemin du Ciel,', de || 'Le secrétariat du pèlerinage', 'Pèlerinage Himmelsweg'];
  } else {
    sujet = 'Votre lien admin pour l’application Himmelsweg';
    const intro = moiMeme ? 'Voici votre lien admin, que vous avez demandé,' : (de ? de + ' vous renvoie' : 'Voici') + ' votre lien admin';
    texte = ['Bonjour,', '', intro + ' pour l’application du pèlerinage Himmelsweg :', lien, '', garder, '', 'Le secrétariat du pèlerinage Himmelsweg'];
  }
  envoyer_(email, sujet, texte.join('\n'), lien, d.invitation ? 'Ouvrir l’application' : 'Ouvrir l’espace admin');
  return { envoye: true };
}

function connexionLienAdmin_(d) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(d.cle || '')) throw refus_('Demande invalide.');
  const lien = lireDocument_('liensAdmin/' + d.cle);
  const perime = 'Ce lien n’est plus valable. Demandez votre lien admin à un autre administrateur.';
  if (!lien || !lien.email) throw refus_(perime);
  // Ancien lien à durée limitée (avant décembre 2026) : il marche jusqu'à sa date, puis disparaît.
  if (lien.expire && !(new Date(lien.expire).getTime() > Date.now())) {
    enregistrer_([{ delete: nomDocument_('liensAdmin/' + d.cle) }]);
    throw refus_(perime);
  }
  const email = String(lien.email).toLowerCase();
  if (!lireDocument_('admins/' + encodeURIComponent(email))) {
    // Admin retiré : son lien est détruit ; s'il redevient admin, il en recevra un nouveau.
    enregistrer_([{ delete: nomDocument_('liensAdmin/' + d.cle) }]);
    throw refus_('Cette adresse n’est plus administratrice.');
  }
  // Aussi inscrit : on ouvre sa fiche de pèlerin, avec ses droits d'admin attachés.
  const fiches = listerCollection_('membres').filter((m) => String(m.email || '').trim().toLowerCase() === email);
  const fiche = fiches.filter((m) => m.statut !== 'en_attente')[0] || fiches[0];
  const uid = fiche ? fiche.id : 'admin-' + nouvelleCleDe_(email);
  return { jeton: jetonDeConnexion_(uid, { adminEmail: email }) };
}

/** Identifiant stable pour un admin sans fiche de pèlerin. */
function nouvelleCleDe_(texte) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'admin:' + texte)).replace(/=+$/, '').slice(0, 24);
}

/* ------------------------------------------------------------------ */
/* 1. Inscription                                                     */
/* ------------------------------------------------------------------ */

/**
 * demande = { personnes: [{ groupe, tarif, reponses }], payeur: { prenom, nom, email },
 *             don (centimes), reglement: true, piege: '' (case invisible anti-robots) }
 * Le prix est recalculé ici, à partir des tarifs de la base : l'app ne peut pas le choisir.
 */
function inscrire_(d) {
  if (d.piege) return { ref: 'ok', gratuit: true }; // robot : on fait semblant
  freiner_();
  const config = lireDocument_('config/inscription');
  if (!config || !config.ouverte) throw refus_('Les inscriptions sont fermées pour le moment.');
  const questions = listerCollection_('questions');
  if (!questions.length) throw refus_('Le questionnaire n’est pas encore prêt.');

  const personnes = Array.isArray(d.personnes) ? d.personnes : [];
  if (!personnes.length || personnes.length > MAX_PERSONNES) throw refus_('Entre 1 et ' + MAX_PERSONNES + ' personnes par inscription.');
  if (JSON.stringify(d).length > 2000000) throw refus_('Inscription trop volumineuse (signatures ?).');
  const payeur = d.payeur || {};
  const emailPayeur = String(payeur.email || '').trim().toLowerCase();
  if (!String(payeur.prenom || '').trim() || !String(payeur.nom || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailPayeur)) {
    throw refus_('Coordonnées de la personne qui paie incomplètes.');
  }
  if (d.reglement !== true) throw refus_('Le règlement doit être accepté.');
  freinerAdresse_(emailPayeur);
  // Places offertes par une carte cadeau : chaque code est vérifié ici (payé, pas encore servi) et fixe le tarif.
  const verrou = LockService.getScriptLock();
  const avecCadeau = personnes.some((p) => p.cadeau);
  if (avecCadeau) verrou.waitLock(20000);
  try {
    return inscrireAvecCadeaux_(d, config, questions, personnes, payeur, emailPayeur);
  } finally {
    if (avecCadeau) verrou.releaseLock();
  }
}

function inscrireAvecCadeaux_(d, config, questions, personnes, payeur, emailPayeur) {
  const cadeaux = {};
  personnes.forEach((p) => {
    if (!p.cadeau) return;
    const c = cadeauDuCode_(p.cadeau);
    if (cadeaux[c.code]) throw refus_('Un même code cadeau ne sert qu’à une seule personne.');
    cadeaux[c.code] = c;
    p.cadeau = c.code;
    p.tarif = c.cadeau.tarif;
  });
  const erreurs = personnes.map((p) => erreursPersonne(questions, { groupe: p.groupe, tarif: p.tarif, cadeau: p.cadeau, reponses: p.reponses || {} }, config.tarifs));
  if (erreurs.some((e) => Object.keys(e).length)) throw refus_('Certaines réponses sont incomplètes.', erreurs);

  // Invitation d'un ami : le lien porte l'identifiant du pèlerin qui invite (compté une fois l'inscription confirmée).
  const invite = /^[A-Za-z0-9_-]{1,60}$/.test(d.invite || '') && lireDocument_('membres/' + d.invite) ? d.invite : null;
  const don = config.don ? Math.min(1000000, Math.max(0, Math.round(Number(d.don) || 0))) : 0;
  // Prix du jour, heure de Paris (tarif de Noël jusqu'à sa date de fin, puis prix normal) : l'app ne choisit rien.
  const maintenant = Date.now();
  const total = totalPanier(personnes, config.tarifs, don, config.promo, maintenant);
  const ref = nouvelleCle_();
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const ecritures = [];
  const ids = [];
  const noms = [];
  personnes.forEach((p) => {
    const id = 'i-' + nouvelleCle_().slice(0, 20);
    const fiche = versFiche(questions, p.groupe, p.reponses || {});
    const membre = Object.assign(fiche.membre, {
      email: fiche.membre.email || emailPayeur,
      chapitre: null,
      roles: ['pelerin'],
      inscritLe: aujourdhui,
      // Toujours en attente : payée sur HelloAsso, ou confirmée par un admin si elle est gratuite.
      statut: 'en_attente',
      tarif: p.tarif,
      // Prix payé pour cette place, figé à l'inscription (il ne change pas si le tarif de Noël se termine ensuite).
      prix: p.cadeau ? cadeaux[p.cadeau].cadeau.montant : prixTarif((config.tarifs || []).filter((x) => x.id === p.tarif)[0], config.promo, maintenant),
      dossier: ref,
    });
    if (p.cadeau) {
      membre.cadeau = p.cadeau;
      ecritures.push(ecriture_('cadeaux/' + cadeaux[p.cadeau].ref, { utilise: { membre: id, dossier: ref, le: new Date(), nom: (fiche.membre.prenom + ' ' + fiche.membre.nom).trim() } }, { champs: ['utilise'] }));
    }
    if (invite) membre.invitePar = invite;
    const cle = nouvelleCle_();
    ids.push(id);
    noms.push((membre.prenom + ' ' + membre.nom).trim());
    ecritures.push(
      ecriture_('membres/' + id, membre, { existe: false }),
      ecriture_(`membres/${id}/prive/fiche`, fiche.prive),
      ecriture_('liens/' + cle, { membreId: id, cree: new Date() }),
      ecriture_(`membres/${id}/admin/lien`, { cle }),
    );
  });
  // Toutes les places offertes par des cartes cadeaux (et pas de don) : déjà payées, l'inscription est confirmée tout de suite.
  const offert = total === 0 && personnes.every((p) => p.cadeau);
  const dossier = {
    cree: new Date(),
    // Gratuit (tarif religieux…) : n'importe qui peut cocher ce tarif, donc un admin confirme avant l'envoi des liens.
    statut: offert ? 'paye' : total === 0 ? 'a_valider' : 'en_attente',
    montant: total,
    don,
    payeur: { prenom: String(payeur.prenom).trim(), nom: String(payeur.nom).trim(), email: emailPayeur, tel: String(payeur.tel || '').trim() },
    membres: ids,
    noms,
    relances: 0,
    liensEnvoyes: false,
  };
  if (invite) dossier.invitePar = invite;
  if (Object.keys(cadeaux).length) dossier.cadeaux = Object.keys(cadeaux);
  if (offert) dossier.regleLe = new Date();
  // Lien de l'espace pèlerin rendu au navigateur qui inscrit : la page « Merci » y mène dès le paiement reçu
  // (il ne donne accès à rien avant : voir connexionPayeur_).
  const cleEspace = nouvelleCle_();
  dossier.cleEspace = cleEspace;
  ecritures.push(ecriture_('liens/' + cleEspace, { dossier: ref, cree: new Date() }));
  ecritures.unshift(ecriture_('dossiers/' + ref, dossier, { existe: false }));
  enregistrer_(ecritures);

  if (offert) {
    enregistrer_(ids.map((id) => ecriture_('membres/' + id, { statut: 'inscrit' }, { champs: ['statut'] })));
    try {
      envoyerLiensDuDossier_(ref);
    } catch (err) {
      console.error('Liens de l’inscription offerte ' + ref + ' : ' + err.message + ' (repris au prochain passage).');
    }
    return { ref, offert: true, cleEspace };
  }
  if (total === 0) return { ref, gratuit: true, aValider: true, cleEspace };
  return { ref, redirectUrl: nouveauPaiement_(ref, dossier), cleEspace };
}

/* ------------------------------------------------------------------ */
/* 1 bis. Carte cadeau « Offrir le pèlerinage »                        */
/* ------------------------------------------------------------------ */
// La personne qui offre paie une place sur HelloAsso, au prix du jour. Elle reçoit une carte avec un code ;
// le bénéficiaire s'inscrit avec ce code, sans payer. Documents : cadeaux/{ref} (admins seulement)
// et codesCadeau/{code} → { ref } (script seulement).
// Page « Offrir le pèlerinage » du site : retour du paiement et carte à imprimer.
const ADRESSE_OFFRIR = 'https://himmelsweg.fr/offrir/';
const ADRESSE_CARTE = ADRESSE_OFFRIR + 'carte/?ref=';
const LETTRES_CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function nouveauCodeCadeau_() {
  for (let essai = 0; essai < 5; essai++) {
    const octets = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now());
    let c = '';
    for (let i = 0; i < 8; i++) c += LETTRES_CODE[(octets[i] + 256) % LETTRES_CODE.length];
    const code = codeCadeauPropre(c);
    if (!lireDocument_('codesCadeau/' + code)) return code;
  }
  throw new Error('Pas de code cadeau libre.');
}

/**
 * d = { tarif, pour: { prenom, groupe: 'F'|'H' }, de: { prenom, nom, email }, mot, envoi: { email, jour } | null, piege }
 * Le prix vient des tarifs de la base, au jour de l'achat (tarif de Noël compris) : l'app ne choisit rien.
 */
function cadeau_(d) {
  if (d.piege) return { ref: 'ok' };
  freiner_();
  const config = lireDocument_('config/inscription');
  if (!config || !config.ouverte) throw refus_('Les inscriptions sont fermées pour le moment.');
  const maintenant = Date.now();
  const t = (config.tarifs || []).filter((x) => x.id === d.tarif && x.actif !== false)[0];
  const montant = prixTarif(t, config.promo, maintenant);
  if (!t || !montant) throw refus_('Choisissez la place à offrir.');
  const de = d.de || {};
  const email = String(de.email || '').trim().toLowerCase();
  if (!String(de.prenom || '').trim() || !String(de.nom || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw refus_('Indiquez vos prénom, nom et e-mail.');
  const pour = d.pour || {};
  if (!String(pour.prenom || '').trim() || ['F', 'H'].indexOf(pour.groupe) === -1) throw refus_('Indiquez le prénom de la personne et le pèlerinage (hommes ou femmes).');
  freinerAdresse_(email);
  let envoi = null;
  if (d.envoi) {
    const a = String(d.envoi.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a)) throw refus_('Adresse e-mail du bénéficiaire incorrecte.');
    if (!jourCadeauValide(d.envoi.jour, jourParis(maintenant))) throw refus_('Choisissez un jour d’envoi à venir, avant le pèlerinage.');
    envoi = { email: a, jour: d.envoi.jour, fait: false };
  }
  const ref = nouvelleCle_();
  const code = nouveauCodeCadeau_();
  const cadeau = {
    cree: new Date(),
    statut: 'en_attente',
    montant,
    tarif: t.id,
    tarifNom: t.nom,
    code,
    de: { prenom: String(de.prenom).trim().slice(0, 40), nom: String(de.nom).trim().slice(0, 60), email },
    pour: { prenom: String(pour.prenom).trim().slice(0, 40), groupe: pour.groupe },
    mot: String(d.mot || '').trim().slice(0, CADEAU_MAX_MOT),
    envoi,
    carteEnvoyee: false,
  };
  enregistrer_([ecriture_('cadeaux/' + ref, cadeau, { existe: false }), ecriture_('codesCadeau/' + code, { ref }, { existe: false })]);
  return { ref, redirectUrl: paiementCadeau_(ref, cadeau) };
}

function paiementCadeau_(ref, cadeau) {
  const org = PropertiesService.getScriptProperties().getProperty('HELLOASSO_ORGANISATION');
  const corps = {
    totalAmount: cadeau.montant,
    initialAmount: cadeau.montant,
    itemName: ('Pèlerinage Himmelsweg 2027 : place offerte (' + cadeau.tarifNom + ')').slice(0, 250),
    backUrl: ADRESSE_CARTE + ref,
    errorUrl: ADRESSE_CARTE + ref + '&erreur=1',
    returnUrl: ADRESSE_CARTE + ref + '&retour=1',
    containsDonation: false,
    payer: { firstName: cadeau.de.prenom, lastName: cadeau.de.nom, email: cadeau.de.email },
    metadata: { ref, cadeau: true },
  };
  const envoyer = () =>
    UrlFetchApp.fetch(`${API_HELLOASSO}/v5/organizations/${encodeURIComponent(org)}/checkout-intents`, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + jetonHelloAsso_() },
      payload: JSON.stringify(corps),
      muteHttpExceptions: true,
    });
  let rep = envoyer();
  if (rep.getResponseCode() === 400 && corps.payer) {
    delete corps.payer;
    rep = envoyer();
  }
  if (rep.getResponseCode() !== 200) {
    console.error('HelloAsso refuse le paiement du cadeau (' + rep.getResponseCode() + ') : ' + rep.getContentText().slice(0, 1000));
    throw refus_('HelloAsso refuse de préparer le paiement' + messageHelloAsso_(rep) + '. Réessayez plus tard, ou écrivez à ' + EXPEDITEUR + '.');
  }
  const intention = JSON.parse(rep.getContentText());
  const anciens = (cadeau.paiements || []).concat(cadeau.checkoutId ? [cadeau.checkoutId] : []);
  modifier_('cadeaux/' + ref, { checkoutId: String(intention.id), paiements: anciens.map(String) });
  return intention.redirectUrl;
}

function cadeauValide_(ref) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(ref || '')) throw refus_('Carte cadeau introuvable.');
  const cadeau = lireDocument_('cadeaux/' + ref);
  if (!cadeau) throw refus_('Carte cadeau introuvable.');
  return cadeau;
}

/** Paiement reçu : la carte est valable, la personne qui offre la reçoit par e-mail. */
function verifierCadeau_(ref, cadeau) {
  if (cadeau.statut !== 'en_attente') return cadeau;
  const paye = [cadeau.checkoutId].concat(cadeau.paiements || []).filter(Boolean).some((id) => intentionPayee_(id));
  if (!paye) return cadeau;
  modifier_('cadeaux/' + ref, { statut: 'paye', payeLe: new Date() });
  cadeau.statut = 'paye';
  envoyerCartesCadeau_(ref, cadeau, Date.now());
  return cadeau;
}

/** Ce que voit la personne qui offre (lien gardé dans son navigateur et dans son e-mail). */
function cadeauEtat_(ref) {
  const cadeau = verifierCadeau_(ref, cadeauValide_(ref));
  const etat = { statut: cadeau.statut, montant: cadeau.montant, tarifNom: cadeau.tarifNom, pour: cadeau.pour, de: { prenom: cadeau.de.prenom, nom: cadeau.de.nom }, mot: cadeau.mot, envoi: cadeau.envoi };
  // Le code n'est donné qu'une fois la carte payée.
  if (cadeau.statut !== 'en_attente') etat.code = cadeau.code;
  if (cadeau.utilise) etat.utilise = true;
  return etat;
}

function cadeauPayer_(ref) {
  const cadeau = verifierCadeau_(ref, cadeauValide_(ref));
  if (cadeau.statut !== 'en_attente') return cadeauEtat_(ref);
  return { statut: 'en_attente', redirectUrl: paiementCadeau_(ref, cadeau) };
}

/** Code tapé à l'inscription : valable, payé et pas encore servi. Renvoie le cadeau et sa réf. */
function cadeauDuCode_(texte) {
  const code = codeCadeauPropre(texte);
  if (!code) throw refus_('Ce code cadeau n’est pas reconnu. Vérifiez-le (il ressemble à HIMM-7K3Q-M9PX).');
  const lien = lireDocument_('codesCadeau/' + code);
  const cadeau = lien && lireDocument_('cadeaux/' + lien.ref);
  if (!cadeau || cadeau.statut === 'annule') throw refus_('Ce code cadeau n’est pas reconnu. Vérifiez-le (il ressemble à HIMM-7K3Q-M9PX).');
  if (cadeau.statut === 'en_attente') verifierCadeau_(lien.ref, cadeau);
  if (cadeau.statut !== 'paye') throw refus_('Cette carte cadeau n’est pas encore payée. Réessayez dans quelques minutes.');
  if (cadeau.utilise) throw refus_('Ce code cadeau a déjà servi à une inscription.');
  return { ref: lien.ref, code, cadeau };
}

/** Vérification du code dans le formulaire d'inscription (avant d'envoyer). */
function cadeauCode_(d) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('codes_cadeau') || 0);
  if (n >= 60) throw refus_('Trop d’essais de codes : réessayez dans quelques minutes.');
  cache.put('codes_cadeau', String(n + 1), 600);
  const c = cadeauDuCode_(d.code);
  return { code: c.code, tarif: c.cadeau.tarif, tarifNom: c.cadeau.tarifNom, prenom: c.cadeau.pour.prenom, groupe: c.cadeau.pour.groupe, de: c.cadeau.de.prenom };
}

/** E-mails de la carte : à la personne qui offre dès le paiement, au bénéficiaire le jour choisi. */
function envoyerCartesCadeau_(ref, cadeau, maintenant) {
  const c = Object.assign({}, cadeau, { lienCarte: ADRESSE_CARTE + ref });
  const sujet = 'Carte cadeau : le pèlerinage Himmelsweg' + (cadeau.pour.prenom ? ' pour ' + cadeau.pour.prenom : '');
  if (!cadeau.carteEnvoyee) {
    envoyerEmailCadeau_(cadeau.de.email, sujet, c, true);
    modifier_('cadeaux/' + ref, { carteEnvoyee: true });
    cadeau.carteEnvoyee = true;
  }
  if (cadeau.envoi && !cadeau.envoi.fait && maintenant >= momentEnvoiCadeau(cadeau.envoi.jour)) {
    envoyerEmailCadeau_(cadeau.envoi.email, cadeau.de.prenom + ' vous offre le pèlerinage Himmelsweg', c, false);
    cadeau.envoi.fait = true;
    modifier_('cadeaux/' + ref, { envoi: cadeau.envoi });
  }
}

function envoyerEmailCadeau_(a, sujet, c, pourOffrant) {
  const options = { name: 'Pèlerinage Himmelsweg', htmlBody: htmlCarteCadeau(c, pourOffrant) };
  if (GmailApp.getAliases().indexOf(EXPEDITEUR) !== -1) options.from = EXPEDITEUR;
  GmailApp.sendEmail(a, sujet, texteEmailCadeau(c, pourOffrant), options);
}

/** Toutes les 15 minutes : paiements des cartes (deux jours au plus) et envois programmés. */
function suivreCadeaux_() {
  const maintenant = Date.now();
  listerCollection_('cadeaux').forEach((cadeau) => {
    try {
      if (cadeau.statut === 'en_attente' && maintenant - new Date(cadeau.cree).getTime() < 2 * 86400000) verifierCadeau_(cadeau.id, cadeau);
      else if (cadeau.statut === 'paye' && (!cadeau.carteEnvoyee || (cadeau.envoi && !cadeau.envoi.fait))) envoyerCartesCadeau_(cadeau.id, cadeau, maintenant);
    } catch (err) {
      console.error('Carte cadeau ' + cadeau.id + ' : ' + err.message);
    }
  });
}

/**
 * Admins : renvoyer la carte (à qui = 'offrant' | 'beneficiaire'), confirmer un paiement reçu autrement
 * (chèque…) ou annuler une carte.
 */
function cadeauAdmin_(d) {
  const moi = qui_(d.idToken);
  if (!moi.admin) throw refus_('Réservé aux administrateurs.');
  const ref = d.ref;
  const cadeau = cadeauValide_(ref);
  const c = Object.assign({}, cadeau, { lienCarte: ADRESSE_CARTE + ref });
  if (d.op === 'paye') {
    if (cadeau.statut !== 'en_attente') throw refus_('Cette carte n’est pas en attente de paiement.');
    modifier_('cadeaux/' + ref, { statut: 'paye', payeLe: new Date(), payeA: 'main', par: moi.email });
    cadeau.statut = 'paye';
    envoyerCartesCadeau_(ref, cadeau, Date.now());
    return { ok: true };
  }
  if (d.op === 'annuler') {
    if (cadeau.utilise) throw refus_('Ce code a déjà servi à une inscription.');
    modifier_('cadeaux/' + ref, { statut: 'annule', annulePar: moi.email });
    return { ok: true };
  }
  if (cadeau.statut !== 'paye') throw refus_('La carte n’est pas encore payée.');
  if (d.op === 'renvoyer' && d.a === 'beneficiaire') {
    const a = String(d.email || (cadeau.envoi && cadeau.envoi.email) || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a)) throw refus_('Adresse e-mail incorrecte.');
    envoyerEmailCadeau_(a, cadeau.de.prenom + ' vous offre le pèlerinage Himmelsweg', c, false);
    return { ok: true, a };
  }
  if (d.op === 'renvoyer') {
    envoyerEmailCadeau_(cadeau.de.email, 'Carte cadeau : le pèlerinage Himmelsweg pour ' + cadeau.pour.prenom, c, true);
    return { ok: true, a: cadeau.de.email };
  }
  throw refus_('Demande invalide.');
}

/** Pas plus de 5 inscriptions par heure avec la même adresse de payeur (robots, doubles clics). */
function freinerAdresse_(email) {
  const cache = CacheService.getScriptCache();
  const cle = 'inscriptions_' + Utilities.base64EncodeWebSafe(email).slice(0, 200);
  const n = Number(cache.get(cle) || 0);
  if (n >= 5) throw refus_('Plusieurs inscriptions viennent d’être faites avec cette adresse. Réessayez dans une heure, ou écrivez à ' + EXPEDITEUR + '.');
  cache.put(cle, String(n + 1), 3600);
}

/** Pas plus de 30 inscriptions en 10 minutes (protection contre les robots). */
function freiner_() {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('inscriptions_recentes') || 0);
  if (n >= 30) throw refus_('Beaucoup d’inscriptions en ce moment : réessayez dans quelques minutes.');
  cache.put('inscriptions_recentes', String(n + 1), 600);
}

/* ------------------------------------------------------------------ */
/* 2. Paiement HelloAsso (Checkout)                                    */
/* ------------------------------------------------------------------ */

function nouveauPaiement_(ref, dossier) {
  const org = PropertiesService.getScriptProperties().getProperty('HELLOASSO_ORGANISATION');
  const n = dossier.membres.length;
  const corps = {
    totalAmount: dossier.montant,
    initialAmount: dossier.montant,
    itemName: ('Pèlerinage Himmelsweg 2027 : ' + n + ' inscription' + (n > 1 ? 's' : '') + (dossier.don ? ' et un don' : '')).slice(0, 250),
    backUrl: `${ADRESSE_APP}/inscription/payer?ref=${ref}`,
    errorUrl: `${ADRESSE_APP}/inscription/payer?ref=${ref}&erreur=1`,
    returnUrl: `${ADRESSE_APP}/inscription/merci?ref=${ref}`,
    containsDonation: dossier.don > 0,
    payer: { firstName: dossier.payeur.prenom, lastName: dossier.payeur.nom, email: dossier.payeur.email },
    metadata: { ref },
  };
  const envoyer = () =>
    UrlFetchApp.fetch(`${API_HELLOASSO}/v5/organizations/${encodeURIComponent(org)}/checkout-intents`, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + jetonHelloAsso_() },
      payload: JSON.stringify(corps),
      muteHttpExceptions: true,
    });
  let rep = envoyer();
  // HelloAsso refuse certains noms (« test », prénom = nom, chiffres…) : on le laisse alors demander le payeur sur sa page.
  if (rep.getResponseCode() === 400 && corps.payer) {
    console.error('HelloAsso refuse le payeur, nouvel essai sans : ' + rep.getContentText().slice(0, 500));
    delete corps.payer;
    rep = envoyer();
  }
  if (rep.getResponseCode() !== 200) {
    console.error('HelloAsso refuse le paiement (' + rep.getResponseCode() + ') : ' + rep.getContentText().slice(0, 1000));
    throw refus_('HelloAsso refuse de préparer le paiement' + messageHelloAsso_(rep) + '. Votre inscription est enregistrée : le secrétariat vous recontacte, ou réessayez plus tard.');
  }
  const intention = JSON.parse(rep.getContentText());
  const anciens = (dossier.paiements || []).concat(dossier.checkoutId ? [dossier.checkoutId] : []);
  modifier_('dossiers/' + ref, { checkoutId: String(intention.id), paiements: anciens.map(String) });
  return intention.redirectUrl;
}

/** Message d'erreur lisible renvoyé par HelloAsso, s'il y en a un. */
function messageHelloAsso_(rep) {
  try {
    const j = JSON.parse(rep.getContentText());
    const m = (j.errors || []).map((e) => e.message).filter(Boolean).join(' ; ') || j.message || '';
    return m ? ' (' + String(m).slice(0, 200) + ')' : ' (code ' + rep.getResponseCode() + ')';
  } catch (e) {
    return ' (code ' + rep.getResponseCode() + ')';
  }
}

/** Nouveau lien de paiement pour une inscription en attente (bouton « Payer » ou e-mail de relance). */
function payer_(ref) {
  const dossier = dossierValide_(ref);
  const etat = etatPaiement_(ref, dossier);
  if (etat.statut !== 'en_attente') return etat;
  return Object.assign(etat, { redirectUrl: nouveauPaiement_(ref, dossier) });
}

/** État d'une inscription, en vérifiant auprès de HelloAsso si elle a été payée. */
function verifier_(ref) {
  return etatPaiement_(ref, dossierValide_(ref));
}

function dossierValide_(ref) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(ref || '')) throw refus_('Inscription introuvable.');
  const dossier = lireDocument_('dossiers/' + ref);
  if (!dossier) throw refus_('Inscription introuvable.');
  return dossier;
}

function etatPaiement_(ref, dossier) {
  if (dossier.statut === 'en_attente') {
    const paye = [dossier.checkoutId].concat(dossier.paiements || []).filter(Boolean).some((id) => intentionPayee_(id));
    if (paye) {
      marquerRegle_(ref, dossier, 'paye');
      dossier.statut = 'paye';
    }
  }
  const etat = { statut: dossier.statut, montant: dossier.montant, noms: dossier.noms || [] };
  // Pour la page de bienvenue : combien de pèlerins sont inscrits en tout (sans aucun nom).
  if (['en_attente', 'a_valider'].indexOf(dossier.statut) === -1) etat.inscrits = listerCollection_('membres').filter((m) => m.statut === 'inscrit').length;
  return etat;
}

function intentionPayee_(id) {
  const org = PropertiesService.getScriptProperties().getProperty('HELLOASSO_ORGANISATION');
  const rep = UrlFetchApp.fetch(`${API_HELLOASSO}/v5/organizations/${encodeURIComponent(org)}/checkout-intents/${encodeURIComponent(id)}`, {
    headers: { Authorization: 'Bearer ' + jetonHelloAsso_() },
    muteHttpExceptions: true,
  });
  if (rep.getResponseCode() !== 200) return false;
  const json = JSON.parse(rep.getContentText());
  const paiements = (json.order && json.order.payments) || [];
  return !!json.order && (paiements.length === 0 || paiements.some((p) => ['Authorized', 'Registered', 'Processed'].indexOf(p.state) !== -1));
}

/** Paiement reçu : les fiches passent « inscrit » et chacun reçoit son lien. */
function marquerRegle_(ref, dossier, statut) {
  enregistrer_(
    [ecriture_('dossiers/' + ref, { statut, regleLe: new Date() }, { champs: ['statut', 'regleLe'] })].concat(
      dossier.membres.map((id) => ecriture_('membres/' + id, { statut: 'inscrit' }, { champs: ['statut'] })),
    ),
  );
  envoyerLiensDuDossier_(ref);
}

function jetonHelloAsso_() {
  const cache = CacheService.getScriptCache();
  const enCache = cache.get('jeton_helloasso');
  if (enCache) return enCache;
  const p = PropertiesService.getScriptProperties();
  const rep = UrlFetchApp.fetch(API_HELLOASSO + '/oauth2/token', {
    method: 'post',
    payload: {
      grant_type: 'client_credentials',
      client_id: p.getProperty('HELLOASSO_CLIENT_ID'),
      client_secret: p.getProperty('HELLOASSO_CLIENT_SECRET'),
    },
    muteHttpExceptions: true,
  });
  if (rep.getResponseCode() !== 200) throw new Error('HelloAsso refuse la clé API (' + rep.getResponseCode() + ').');
  const json = JSON.parse(rep.getContentText());
  cache.put('jeton_helloasso', json.access_token, Math.min(1500, (json.expires_in || 1800) - 120));
  return json.access_token;
}

/* ------------------------------------------------------------------ */
/* 3. Suivi toutes les 15 minutes : paiements, liens, relances         */
/* ------------------------------------------------------------------ */

function suivre() {
  try {
    majStatsRepas_();
  } catch (err) {
    console.error('Comptes des repas : ' + err.message);
  }
  try {
    envoyerProgrammees_();
  } catch (err) {
    console.error('Notifications programmées : ' + err.message);
  }
  try {
    rappelsBilan_();
  } catch (err) {
    console.error('Questionnaire de fin : ' + err.message);
  }
  try {
    majTableur();
  } catch (err) {
    console.error('Tableur du Drive : ' + err.message);
  }
  try {
    suivreCadeaux_();
  } catch (err) {
    console.error('Cartes cadeaux : ' + err.message);
  }
  const maintenant = Date.now();
  // Les plus récentes d'abord : une inscription refaite et payée est vue réglée avant l'ancienne qu'elle remplace.
  const tous = listerCollection_('dossiers').sort((a, b) => new Date(b.cree).getTime() - new Date(a.cree).getTime());
  tous.forEach((dossier) => {
    const ref = dossier.id;
    try {
      if (dossier.statut === 'en_attente') {
        const etat = etatPaiement_(ref, dossier);
        if (etat.statut !== 'en_attente') return;
        // Abandonnée puis refaite et réglée : on annule l'ancienne, sans rappel.
        const remplacante = inscriptionRemplacante(dossier, tous);
        if (remplacante) {
          remplacerDossier_(ref, dossier, remplacante);
          return;
        }
        const jours = (maintenant - new Date(dossier.cree).getTime()) / 86400000;
        const n = dossier.relances || 0;
        if (n < RELANCES_JOURS.length && jours >= RELANCES_JOURS[n]) {
          envoyerRelance_(ref, dossier);
          modifier_('dossiers/' + ref, { relances: n + 1 });
        }
      } else if (['paye', 'gratuit', 'valide_main'].indexOf(dossier.statut) !== -1 && !dossier.liensEnvoyes) {
        // Validé à la main par un admin (chèque, espèces…) : on passe les fiches « inscrit » et on envoie les liens.
        if (dossier.statut === 'valide_main') {
          enregistrer_(dossier.membres.map((id) => ecriture_('membres/' + id, { statut: 'inscrit' }, { champs: ['statut'] })));
        }
        envoyerLiensDuDossier_(ref);
      }
    } catch (err) {
      console.error('Inscription ' + ref + ' : ' + err.message);
    }
  });
  // Après les liens des nouveaux inscrits, qui passent en premier dans la limite Gmail du jour.
  try {
    envoyerEmailsEnAttente_();
  } catch (err) {
    console.error('E-mails groupés : ' + err.message);
  }
}

const normaliserNom_ = (n) =>
  String(n || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim();

/**
 * Inscription en attente refaite ensuite par la même personne et réglée : renvoie la réf. de la nouvelle.
 * Seulement si TOUTES les personnes de l'ancienne se retrouvent dans des inscriptions réglées
 * de la même adresse de payeur (sinon, quelqu'un reste vraiment à payer : les rappels continuent).
 */
function inscriptionRemplacante(dossier, dossiers) {
  const email = String((dossier.payeur && dossier.payeur.email) || '').trim().toLowerCase();
  if (!email || dossier.statut !== 'en_attente') return null;
  const reglees = (dossiers || []).filter(
    (x) =>
      x.id !== dossier.id &&
      ['paye', 'gratuit', 'valide_main'].indexOf(x.statut) !== -1 &&
      String((x.payeur && x.payeur.email) || '').trim().toLowerCase() === email,
  );
  if (!reglees.length) return null;
  const noms = {};
  reglees.forEach((x) => (x.noms || []).forEach((n) => (noms[normaliserNom_(n)] = x.id)));
  const siens = (dossier.noms || []).map(normaliserNom_).filter(Boolean);
  if (!siens.length || siens.some((n) => !noms[n])) return null;
  return noms[siens[0]];
}

/** Annule l'inscription abandonnée : ses fiches en double sont effacées, comme « Annuler » dans l'app. */
function remplacerDossier_(ref, dossier, remplacante) {
  const ecritures = [];
  (dossier.membres || []).forEach((id) => {
    const lien = lireDocument_(`membres/${id}/admin/lien`);
    if (lien && lien.cle) ecritures.push({ delete: nomDocument_('liens/' + lien.cle) });
    ecritures.push(
      { delete: nomDocument_(`membres/${id}/admin/lien`) },
      { delete: nomDocument_(`membres/${id}/prive/fiche`) },
      { delete: nomDocument_('membres/' + id) },
    );
  });
  if (dossier.cleEspace) ecritures.push({ delete: nomDocument_('liens/' + dossier.cleEspace) });
  ecritures.push(
    ecriture_(
      'dossiers/' + ref,
      { statut: 'annule', annuleLe: new Date(), remplacePar: remplacante, motif: 'Refaite et réglée dans une autre inscription' },
      { champs: ['statut', 'annuleLe', 'remplacePar', 'motif'] },
    ),
  );
  enregistrer_(ecritures);
}

/**
 * Questionnaire de fin : une notification à tous à l'ouverture (dimanche 9 mai, 19 h),
 * puis une relance 3 jours après à ceux qui n'ont pas répondu. Chacune une seule fois.
 * Les admins peuvent tout arrêter en choisissant « Fermé » dans l'app.
 */
const BILAN_OUVERTURE = '2027-05-09T19:00:00+02:00';
const BILAN_RELANCE_JOURS = 3;
const AVIS_ = { modele: 'merci', lien: '/#/bilan', bouton: 'Répondre' };
function rappelsBilan_() {
  const ouverture = Date.parse(BILAN_OUVERTURE);
  const maintenant = Date.now();
  if (maintenant < ouverture) return;
  const config = lireDocument_('config/bilan') || {};
  if (config.ouverture === 'ferme' || config.relance) return;
  const relancer = maintenant >= ouverture + BILAN_RELANCE_JOURS * 86400000;
  if (config.annonce && !relancer) return;
  const inscrits = listerCollection_('membres').filter((m) => m.statut !== 'en_attente' && (m.roles || []).length);
  if (!config.annonce) {
    envoyerNotifications_(inscrits.map((m) => m.id), 'Votre avis compte', 'Merci pour ces trois jours ! Dites-nous en 3 minutes ce qui vous a plu.', AVIS_);
    modifier_('config/bilan', { annonce: true });
    return;
  }
  const faits = {};
  listerCollection_('bilanFait').forEach((f) => (faits[f.id] = true));
  const restants = inscrits.filter((m) => !faits[m.id]).map((m) => m.id);
  if (restants.length) envoyerNotifications_(restants, 'Il est encore temps', 'Votre avis sur le pèlerinage nous aide beaucoup : 3 minutes suffisent.', AVIS_);
  modifier_('config/bilan', { relance: true });
}

const limiteGmail_ = (err) => /too many times|trop de fois|quota/i.test(String((err && err.message) || err));

/**
 * Envoie à chaque personne du dossier son lien personnel, une seule fois.
 * Si Gmail a atteint sa limite du jour, on s'arrête là : le suivi des 15 minutes reprend
 * plus tard avec ceux qui n'ont rien reçu (liensFaits garde ceux déjà servis, sans double envoi).
 */
function envoyerLiensDuDossier_(ref) {
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    const dossier = lireDocument_('dossiers/' + ref);
    if (!dossier || dossier.liensEnvoyes) return;
    const faits = (dossier.liensFaits || []).slice();
    let payeurInscrit = false;
    let bloque = false;
    const servir = (qui, envoi, quoi) => {
      if (bloque || faits.indexOf(qui) !== -1) return;
      try {
        envoi();
        faits.push(qui);
      } catch (err) {
        if (limiteGmail_(err)) {
          bloque = true;
          console.error('Limite Gmail du jour atteinte : ' + quoi + ' partira au prochain passage.');
        } else {
          // Adresse refusée par Gmail… : inutile de réessayer, le lien reste visible dans l'app (fiche du pèlerin).
          faits.push(qui);
          console.error('E-mail non envoyé (' + quoi + ') : ' + err.message + ' (lien visible dans l’app, fiche du pèlerin).');
        }
      }
    };
    dossier.membres.forEach((id) => {
      const membre = lireDocument_('membres/' + id);
      const lien = lireDocument_(`membres/${id}/admin/lien`);
      const email = (membre && membre.email) || dossier.payeur.email;
      if (!membre || !lien || !lien.cle || !email) return;
      if (String(email).trim().toLowerCase() === dossier.payeur.email) payeurInscrit = true;
      servir(id, () => envoyerLien_(Object.assign({}, membre, { email }), lien.cle), 'lien de ' + email);
    });
    // La personne qui a payé sans venir elle-même (un parent…) reçoit le lien de l'espace de ceux qu'elle a inscrits.
    if (!payeurInscrit) servir('payeur', () => envoyerLienPayeur_(dossier, cleEspace_(ref, dossier)), 'lien du payeur');
    if (bloque) {
      modifier_('dossiers/' + ref, { liensFaits: faits });
      return;
    }
    const ecritures = [ecriture_('dossiers/' + ref, { liensEnvoyes: true, liensFaits: faits }, { champs: ['liensEnvoyes', 'liensFaits'] })];
    // Une seule fois par inscription : le pèlerin qui a invité voit « n amis inscrits grâce à vous ».
    if (dossier.invitePar && lireDocument_('membres/' + dossier.invitePar)) {
      ecritures.push({
        transform: {
          document: nomDocument_('membres/' + dossier.invitePar),
          fieldTransforms: [{ fieldPath: 'amisInscrits', increment: { integerValue: String(dossier.membres.length) } }],
        },
      });
    }
    enregistrer_(ecritures);
  } finally {
    verrou.releaseLock();
  }
}

/* ------------------------------------------------------------------ */
/* Comptes pour l'équipe repas et notifications                       */
/* ------------------------------------------------------------------ */

/** Nombre d'inscrits confirmés par régime, sans aucun nom : seule chose que l'équipe repas voit. */
function majStatsRepas_() {
  const membres = listerCollection_('membres').filter((m) => m.statut !== 'en_attente');
  const regimes = {};
  requeteGroupe_('prive').forEach((d) => {
    const morceaux = d.chemin.split('/');
    if (morceaux[0] === 'membres' && morceaux[2] === 'prive' && morceaux[3] === 'fiche') regimes[morceaux[1]] = d.valeurs.regime;
  });
  const parRegime = {};
  membres.forEach((m) => {
    const r = regimes[m.id] || 'Non précisé';
    parRegime[r] = (parRegime[r] || 0) + 1;
  });
  enregistrer_([ecriture_('stats/repas', { total: membres.length, parRegime, maj: new Date() })]);
}

/** Qui appelle ? Vérifie la session Firebase envoyée par l'app. */
function qui_(idToken) {
  const rep = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + CLE_WEB, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ idToken: String(idToken || '') }),
    muteHttpExceptions: true,
  });
  if (rep.getResponseCode() !== 200) throw refus_('Session expirée : rouvrez l’app et réessayez.');
  const u = (JSON.parse(rep.getContentText()).users || [])[0];
  if (!u) throw refus_('Session expirée : rouvrez l’app et réessayez.');
  let email = u.email && u.emailVerified ? String(u.email).toLowerCase() : '';
  // Admin entré par son lien admin : l'adresse est dans le jeton, déjà vérifié ci-dessus.
  if (!email) {
    try {
      let morceau = String(idToken).split('.')[1] || '';
      while (morceau.length % 4) morceau += '=';
      const charge = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(morceau)).getDataAsString());
      if (charge.adminEmail) email = String(charge.adminEmail).toLowerCase();
    } catch (err) {}
  }
  return { uid: u.localId, email, admin: !!email && !!lireDocument_('admins/' + encodeURIComponent(email)) };
}

/**
 * Notification sur les téléphones.
 * cible : 'tous' | 'chapitre' | 'role' (admins seulement) ou 'alerte' (l'adjoint sécurité qui l'a lancée).
 */
const MODELES_NOTIFICATION = ['annonce', 'rendezvous', 'priere', 'chorale', 'merci', 'important'];

function notifier_(d) {
  const appelant = qui_(d.idToken);
  const membres = listerCollection_('membres').filter((m) => m.statut !== 'en_attente');
  if (d.cible === 'alerte') {
    const alerte = /^[A-Za-z0-9_-]{1,64}$/.test(d.valeur || '') && lireDocument_('alertes/' + d.valeur);
    if (!alerte || alerte.auteur !== appelant.uid) throw refus_('Alerte introuvable.');
    const texte = alerte.nom + (alerte.chapitre ? ' (chapitre ' + alerte.chapitre + ')' : '') + (alerte.message ? ' : ' + alerte.message : '') +
      (alerte.position ? ' – position : https://maps.google.com/?q=' + alerte.position.lat + ',' + alerte.position.lng : '');
    const logistique = membres.filter((m) => (m.roles || []).indexOf('logistique') !== -1).map((m) => m.id);
    return envoyerNotifications_(logistique, 'Alerte accident', texte, { modele: 'important', lien: '/#/equipe', bouton: 'Voir l’alerte' });
  }
  if (!appelant.admin) throw refus_('Réservé aux administrateurs.');
  const titre = String(d.titre || '').trim().slice(0, 80);
  const texte = String(d.texte || '').trim().slice(0, 500);
  if (!titre || !texte) throw refus_('Écrivez un titre et un message.');
  const ids = d.cible === 'moi' ? [appelant.uid] : destinataires_(membres, d.cible, d.valeur);
  return envoyerNotifications_(ids, titre, texte, { modele: d.modele });
}

/** Qui reçoit : tous, un chapitre ou une équipe (la chorale se lit dans les réponses). */
function destinataires_(membres, cible, valeur) {
  return membres
    .filter((m) =>
      cible === 'tous' ? true : cible === 'chapitre' ? m.chapitre === valeur : cible === 'role' ? (m.roles || []).indexOf(valeur) !== -1 || (valeur === 'chorale' && (m.reponses || {}).chorale === 'Oui') : false,
    )
    .map((m) => m.id);
}

/** Notifications programmées par les admins : envoyées dès que leur heure est passée, une seule fois. */
function envoyerProgrammees_() {
  const maintenant = Date.now();
  const dues = listerCollection_('programmees').filter((p) => !p.envoyee && p.le && Date.parse(p.le) <= maintenant);
  if (!dues.length) return;
  const membres = listerCollection_('membres').filter((m) => m.statut !== 'en_attente');
  dues.forEach((p) => {
    // Marquée d'abord : jamais deux fois, même si deux suivis se croisent.
    modifier_('programmees/' + p.id, { envoyee: new Date().toISOString() });
    let r = { envoyes: 0 };
    try {
      const ids = p.cible === 'moi' ? [] : destinataires_(membres, p.cible, p.valeur);
      r = envoyerNotifications_(ids, String(p.titre || '').slice(0, 80), String(p.texte || '').slice(0, 500), { modele: p.modele });
    } catch (err) {
      console.error('Notification programmée ' + p.id + ' : ' + err.message);
    }
    modifier_('programmees/' + p.id, { envoyes: r.envoyes });
  });
}

/**
 * Envoi par Firebase Cloud Messaging. Le message ne contient que des données : c'est le service worker
 * de l'app (public/firebase-messaging-sw.js) qui l'affiche selon son modèle (photo, croix, bouton).
 */
/** « {prénom} » devient le prénom du pèlerin ; sans prénom connu, le marqueur disparaît proprement. */
function personnaliser_(texte, prenom) {
  const s = String(texte || '');
  if (!/\{pr[ée]nom\}/i.test(s)) return s;
  if (prenom) return s.replace(/\{pr[ée]nom\}/gi, prenom);
  const r = s.replace(/\{pr[ée]nom\}\s*,\s*/gi, '').replace(/,?\s*\{pr[ée]nom\}/gi, '').trim();
  return r.charAt(0).toUpperCase() + r.slice(1);
}

function envoyerNotifications_(ids, titre, texte, options) {
  const o = options || {};
  const modele = MODELES_NOTIFICATION.indexOf(o.modele) !== -1 ? o.modele : 'annonce';
  const donnees = { id: Utilities.getUuid(), modele, titre, texte };
  // Notification à son prénom : un message par personne.
  const prenoms = {};
  if (/\{pr[ée]nom\}/i.test(titre + texte)) listerCollection_('membres').forEach((m) => (prenoms[m.id] = String(m.prenom || '').trim()));
  if (o.lien) donnees.lien = o.lien;
  if (o.bouton) donnees.bouton = o.bouton;
  const voulus = {};
  ids.forEach((id) => (voulus[id] = true));
  const jetons = listerCollection_('jetons').filter((j) => voulus[j.id] && j.token);
  let envoyes = 0;
  const perimes = [];
  jetons.forEach((j) => {
    const rep = UrlFetchApp.fetch(`https://fcm.googleapis.com/v1/projects/${PROJET_FIREBASE}/messages:send`, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + jetonGoogle_() },
      payload: JSON.stringify({
        message: {
          token: j.token,
          data: Object.assign({}, donnees, { titre: personnaliser_(titre, prenoms[j.id]), texte: personnaliser_(texte, prenoms[j.id]) }),
          webpush: { headers: { Urgency: 'high', TTL: '86400' } },
        },
      }),
      muteHttpExceptions: true,
    });
    if (rep.getResponseCode() === 200) envoyes++;
    else if (rep.getResponseCode() === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(rep.getContentText())) perimes.push(j.id);
  });
  if (perimes.length) enregistrer_(perimes.map((id) => ({ delete: nomDocument_('jetons/' + id) })));
  return { envoyes, destinataires: ids.length, sansNotification: ids.length - envoyes };
}

/** Tous les documents d'une sous-collection, quel que soit le parent (ex. toutes les fiches « prive »). */
function requeteGroupe_(collection) {
  const rep = UrlFetchApp.fetch(FIRESTORE + ':runQuery', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + jetonGoogle_() },
    payload: JSON.stringify({ structuredQuery: { from: [{ collectionId: collection, allDescendants: true }] } }),
    muteHttpExceptions: true,
  });
  if (rep.getResponseCode() !== 200) throw new Error('Firebase illisible (' + rep.getResponseCode() + ').');
  return JSON.parse(rep.getContentText())
    .filter((r) => r.document)
    .map((r) => ({ chemin: r.document.name.split('/documents/')[1], valeurs: depuisChamps(r.document.fields || {}) }));
}

/* ------------------------------------------------------------------ */
/* Tableur du Drive : inscriptions, chapitres, équipes, paiements      */
/* ------------------------------------------------------------------ */

const TABLEUR_NOM = 'Himmelsweg 2027 – inscriptions et équipes';
const TABLEUR_DOSSIER = 'Himmelsweg – inscriptions';
// Promesse de la page « Données personnelles » : tout est effacé au plus tard le 31 mars 2028.
const TABLEUR_EFFACER_LE = '2028-03-31T00:00:00+02:00';
const STATUTS_MEMBRE_ = { inscrit: 'Inscrit', en_attente: 'En attente', annule: 'Annulé' };
const STATUTS_DOSSIER_ = { en_attente: 'En attente de paiement', a_valider: 'Gratuit, à confirmer', paye: 'Payé sur HelloAsso', gratuit: 'Gratuit', valide_main: 'Validé à la main', annule: 'Annulé' };
const NOMS_GROUPES_ = { H: 'Hommes', F: 'Femmes' };

/**
 * Recopie dans un Google Sheets du Drive (privé) les inscrits, les chapitres, les équipes et les paiements.
 * Appelé toutes les 15 minutes par suivre() ; se lance aussi à la main dans l'éditeur.
 * Le tableur est réécrit en entier : les modifications faites dedans sont perdues, on modifie dans l'app.
 */
function majTableur() {
  const props = PropertiesService.getScriptProperties();
  if (Date.now() >= Date.parse(TABLEUR_EFFACER_LE)) {
    const id = props.getProperty('TABLEUR_ID');
    if (id) {
      try {
        DriveApp.getFileById(id).setTrashed(true);
      } catch (e) {
        // déjà supprimé
      }
      props.deleteProperty('TABLEUR_ID');
    }
    return null;
  }
  const membres = listerCollection_('membres');
  const prives = {};
  requeteGroupe_('prive').forEach((d) => {
    const m = d.chemin.split('/');
    if (m[0] === 'membres' && m[2] === 'prive' && m[3] === 'fiche') prives[m[1]] = d.valeurs;
  });
  const onglets = ongletsTableur({
    membres,
    prives,
    chapitres: listerCollection_('chapitres'),
    dossiers: listerCollection_('dossiers'),
    questions: listerCollection_('questions'),
    admins: listerCollection_('admins'),
    date: (iso) => (iso ? Utilities.formatDate(new Date(iso), 'Europe/Paris', 'dd/MM/yyyy HH:mm') : ''),
  });
  // Rien n'a changé depuis la dernière fois : on ne touche pas au tableur.
  const empreinte = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(onglets)));
  const classeur = classeurTableur_();
  if (props.getProperty('TABLEUR_EMPREINTE') === empreinte && props.getProperty('TABLEUR_ID') === classeur.getId()) return classeur.getUrl();
  ecrireTableur_(classeur, onglets, Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy à HH:mm'));
  props.setProperty('TABLEUR_EMPREINTE', empreinte);
  Logger.log('Tableur à jour : ' + classeur.getUrl());
  return classeur.getUrl();
}

/** Le classeur, créé au premier usage dans le dossier « Himmelsweg – inscriptions », jamais partagé. */
function classeurTableur_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('TABLEUR_ID');
  if (id) {
    try {
      if (!DriveApp.getFileById(id).isTrashed()) return SpreadsheetApp.openById(id);
    } catch (e) {
      // supprimé : on le recrée
    }
  }
  const classeur = SpreadsheetApp.create(TABLEUR_NOM);
  const dossiers = DriveApp.getFoldersByName(TABLEUR_DOSSIER);
  const dossier = dossiers.hasNext() ? dossiers.next() : DriveApp.createFolder(TABLEUR_DOSSIER);
  const fichier = DriveApp.getFileById(classeur.getId());
  fichier.moveTo(dossier);
  fichier.setDescription('Mis à jour automatiquement par l’app Himmelsweg. Données personnelles : ne pas partager. Effacé le 31 mars 2028 au plus tard.');
  props.setProperty('TABLEUR_ID', classeur.getId());
  props.deleteProperty('TABLEUR_EMPREINTE');
  return classeur;
}

function ecrireTableur_(classeur, onglets, maj) {
  onglets[0].lignes.unshift(['Mis à jour le ' + maj, '']);
  onglets.forEach((o, i) => {
    let f = classeur.getSheetByName(o.nom);
    if (!f) f = classeur.insertSheet(o.nom, i);
    if (f.getFilter()) f.getFilter().remove();
    f.getBandings().forEach((b) => b.remove());
    f.clear();
    if (f.getFrozenRows()) f.setFrozenRows(0);
    const largeur = o.entetes.length;
    const valeurs = [o.entetes].concat(o.lignes.map((l) => l.map(celluleTableur)));
    f.getRange(1, 1, valeurs.length, largeur).setValues(valeurs).setVerticalAlignment('top');
    f.getRange(1, 1, 1, largeur).setFontWeight('bold').setFontColor('#ffffff').setBackground('#8a1f18');
    f.setFrozenRows(1);
    if (o.lignes.length && o.nom !== onglets[0].nom) {
      f.getRange(1, 1, valeurs.length, largeur).createFilter();
      f.getRange(1, 1, valeurs.length, largeur).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
    }
    if (o.sensible) f.setTabColor('#b32d24');
    f.autoResizeColumns(1, largeur);
    for (let c = 1; c <= largeur; c++) if (f.getColumnWidth(c) > 320) f.setColumnWidth(c, 320);
    f.getRange(1, 1, valeurs.length, largeur).setWrap(true);
  });
  const noms = onglets.map((o) => o.nom);
  classeur.getSheets().forEach((f) => {
    if (noms.indexOf(f.getName()) === -1) classeur.deleteSheet(f);
  });
  classeur.setActiveSheet(classeur.getSheetByName(noms[0]));
}

/** Texte saisi par les pèlerins : jamais pris pour une formule ni pour un nombre (garde le 0 des téléphones). */
function celluleTableur(v) {
  if (typeof v !== 'string') return v;
  return /^[=+\-@]|^\d[\d\s./]*$/.test(v) ? "'" + v : v;
}

/** Les onglets du tableur (fonction sans Google, testée par script.test.mjs). */
function ongletsTableur(d) {
  const nomComplet = (m) => [m.nom || '', m.prenom || ''];
  const chapitres = {};
  (d.chapitres || []).forEach((c) => (chapitres[c.id] = c));
  const nomChapitre = (m) => (m.chapitre && chapitres[m.chapitre] ? chapitres[m.chapitre].nom : '');
  const texte = (v) => {
    if (estVide(v)) return '';
    if (v === true) return 'Oui';
    if (v === false) return 'Non';
    if (Array.isArray(v)) return v.join(', ');
    return typeof v === 'object' ? '' : String(v);
  };
  const dateFr = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : texte(iso));
  const euros = (centimes) => Math.round(Number(centimes) || 0) / 100;
  const parNom = (a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr') || (a.prenom || '').localeCompare(b.prenom || '', 'fr');
  const roles = { pelerin: 'Pèlerin', repas: 'Repas', logistique: 'Logistique', chef: 'Chef de chapitre', securite: 'Adjoint sécurité' };

  // Les inscriptions annulées ne figurent que dans l'onglet des paiements.
  const membres = (d.membres || []).filter((m) => m.statut !== 'annule').sort(
    (a, b) => String(a.groupe || '').localeCompare(String(b.groupe || '')) || parNom(a, b),
  );
  const questions = questionsTriees(d.questions || []).filter(
    (q) => q.type !== 'info' && q.type !== 'signature' && CHAMPS_FICHE.indexOf(q.id) === -1,
  );
  const ouvertes = questions.filter((q) => q.visibilite !== 'sensible');
  const sensibles = questions.filter((q) => q.visibilite === 'sensible');

  const pelerins = {
    nom: 'Pèlerins',
    entetes: ['Nom', 'Prénom', 'Groupe', 'Âge', 'Date de naissance', 'E-mail', 'Téléphone', 'Chapitre', 'Rôles', 'Statut', 'Tarif', 'Inscrit le']
      .concat(ouvertes.map((q) => q.libelle || q.id)),
    lignes: membres.map((m) =>
      nomComplet(m)
        .concat([
          NOMS_GROUPES_[m.groupe] || '',
          ageAu(m.dateNaissance) == null ? '' : ageAu(m.dateNaissance),
          dateFr(m.dateNaissance),
          m.email || '',
          m.tel || '',
          nomChapitre(m),
          (m.roles || []).filter((r) => r !== 'pelerin').map((r) => roles[r] || r).join(', '),
          STATUTS_MEMBRE_[m.statut] || texte(m.statut),
          texte(m.tarif),
          dateFr(m.inscritLe),
        ])
        .concat(ouvertes.map((q) => texte((m.reponses || {})[q.id]))),
    ),
  };

  // Chapitres : chef, adjoint sécurité puis pèlerins ; ceux qui n'ont pas encore de chapitre à la fin.
  const rang = (m) => ((m.roles || []).indexOf('chef') !== -1 ? 0 : (m.roles || []).indexOf('securite') !== -1 ? 1 : 2);
  const listeChapitres = (d.chapitres || []).slice().sort(
    (a, b) => String(a.groupe || '').localeCompare(String(b.groupe || '')) || String(a.nom || '').localeCompare(String(b.nom || ''), 'fr'),
  );
  const lignesChapitres = [];
  const ligneChapitre = (nom, groupe, m) =>
    [nom, NOMS_GROUPES_[groupe] || '', ['Chef de chapitre', 'Adjoint sécurité', 'Pèlerin'][rang(m)]].concat(nomComplet(m), [
      ageAu(m.dateNaissance) == null ? '' : ageAu(m.dateNaissance),
      m.tel || '',
    ]);
  listeChapitres.forEach((c) => {
    membres
      .filter((m) => m.chapitre === c.id)
      .sort((a, b) => rang(a) - rang(b) || parNom(a, b))
      .forEach((m) => lignesChapitres.push(ligneChapitre(c.nom || '', c.groupe || m.groupe, m)));
  });
  membres
    .filter((m) => !m.chapitre || !chapitres[m.chapitre])
    .forEach((m) => lignesChapitres.push(ligneChapitre('Sans chapitre', m.groupe, m)));

  // Équipes : rôles donnés dans l'app, puis volontaires déclarés à l'inscription.
  const equipes = [
    ['Repas', (m) => (m.roles || []).indexOf('repas') !== -1],
    ['Logistique', (m) => (m.roles || []).indexOf('logistique') !== -1],
    ['Chefs de chapitre', (m) => (m.roles || []).indexOf('chef') !== -1],
    ['Adjoints sécurité', (m) => (m.roles || []).indexOf('securite') !== -1],
    ['Volontaires chef de chapitre', (m) => m.volontaireChef === true && (m.roles || []).indexOf('chef') === -1],
    ['Volontaires logistique', (m) => (m.reponses || {}).aideLogistique === 'Oui' && (m.roles || []).indexOf('logistique') === -1],
    ['Chorale', (m) => (m.reponses || {}).chorale === 'Oui'],
  ];
  const lignesEquipes = [];
  equipes.forEach(([nom, dedans]) =>
    membres.filter(dedans).forEach((m) => lignesEquipes.push([nom].concat(nomComplet(m), [NOMS_GROUPES_[m.groupe] || '', m.tel || '', m.email || '', nomChapitre(m)]))),
  );
  (d.admins || [])
    .slice()
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .forEach((a) => {
      const fonction = a.responsable === 'presidente' ? 'Présidente' : a.responsable === 'aumonier' ? 'Aumônier' : '';
      lignesEquipes.push(['Administrateurs', (a.nom || '') + (fonction ? ' (' + fonction + ')' : ''), '', '', '', a.id, '']);
    });

  const dossiers = (d.dossiers || []).slice().sort((a, b) => String(a.cree || '').localeCompare(String(b.cree || '')));
  const paiements = {
    nom: 'Paiements',
    entetes: ['Date', 'Payeur', 'E-mail', 'Téléphone', 'Personnes', 'Noms', 'Montant total (€)', 'dont don (€)', 'Statut', 'Relances', 'Référence'],
    lignes: dossiers.map((x) => {
      const p = x.payeur || {};
      return [
        d.date(x.cree),
        ((p.prenom || '') + ' ' + (p.nom || '')).trim(),
        p.email || '',
        p.tel || '',
        (x.membres || []).length,
        (x.noms || []).join(', '),
        euros(x.montant),
        euros(x.don),
        STATUTS_DOSSIER_[x.statut] || texte(x.statut),
        x.relances || 0,
        x.id,
      ];
    }),
  };

  const sante = {
    nom: 'Santé et urgences',
    sensible: true,
    entetes: ['Nom', 'Prénom', 'Groupe', 'Âge', 'Chapitre', 'Téléphone'].concat(sensibles.map((q) => q.libelle || q.id)),
    lignes: membres.map((m) =>
      nomComplet(m)
        .concat([NOMS_GROUPES_[m.groupe] || '', ageAu(m.dateNaissance) == null ? '' : ageAu(m.dateNaissance), nomChapitre(m), m.tel || ''])
        .concat(sensibles.map((q) => texte((d.prives[m.id] || {})[q.id]))),
    ),
  };

  // Résumé : les chiffres, et les règles du tableur.
  const confirmes = membres.filter((m) => m.statut === 'inscrit');
  const compte = (liste, g) => liste.filter((m) => m.groupe === g).length;
  const resume = {
    nom: 'Résumé',
    entetes: ['Himmelsweg 2027', 'Nombre'],
    lignes: [
      ['Inscrits confirmés', confirmes.length],
      ['   dont hommes', compte(confirmes, 'H')],
      ['   dont femmes', compte(confirmes, 'F')],
      ['En attente (paiement ou confirmation)', membres.filter((m) => m.statut === 'en_attente').length],
      ['Chapitres', listeChapitres.length],
      ['Pèlerins sans chapitre', membres.filter((m) => !m.chapitre || !chapitres[m.chapitre]).length],
      ['Total payé (€)', euros(dossiers.filter((x) => ['paye', 'valide_main'].indexOf(x.statut) !== -1).reduce((s, x) => s + (Number(x.montant) || 0), 0))],
      ['', ''],
      ['Ce tableur se met à jour tout seul toutes les 15 minutes depuis l’app.', ''],
      ['Toute modification faite ici sera effacée : modifiez dans l’app.', ''],
      ['Données personnelles, dont la santé : ne pas partager ce fichier ni le télécharger sur un ordinateur partagé.', ''],
      ['Il sera supprimé au plus tard le 31 mars 2028 (page « Données personnelles » de l’app).', ''],
    ],
  };
  return [
    resume,
    pelerins,
    { nom: 'Chapitres', entetes: ['Chapitre', 'Groupe', 'Fonction', 'Nom', 'Prénom', 'Âge', 'Téléphone'], lignes: lignesChapitres },
    { nom: 'Équipes', entetes: ['Équipe', 'Nom', 'Prénom', 'Groupe', 'Téléphone', 'E-mail', 'Chapitre'], lignes: lignesEquipes },
    paiements,
    sante,
  ];
}

/* ------------------------------------------------------------------ */
/* Base Firebase (Firestore)                                          */
/* ------------------------------------------------------------------ */

const nomDocument_ = (chemin) => `projects/${PROJET_FIREBASE}/databases/(default)/documents/${chemin}`;

/** Une écriture pour enregistrer_ : document entier, ou seulement certains champs. */
function ecriture_(chemin, valeurs, options) {
  const o = options || {};
  const w = { update: { name: nomDocument_(chemin), fields: enChamps(valeurs) } };
  if (o.existe === false) w.currentDocument = { exists: false };
  if (o.champs) w.updateMask = { fieldPaths: o.champs };
  return w;
}

/** Toutes les écritures réussissent ensemble, ou aucune. */
function enregistrer_(ecritures) {
  const rep = UrlFetchApp.fetch(FIRESTORE.replace(/\/documents$/, '/documents:commit'), {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + jetonGoogle_() },
    payload: JSON.stringify({ writes: ecritures }),
    muteHttpExceptions: true,
  });
  if (rep.getResponseCode() !== 200) throw new Error('Firebase refuse l’enregistrement (' + rep.getResponseCode() + ') : ' + rep.getContentText().slice(0, 300));
}

function modifier_(chemin, valeurs) {
  enregistrer_([ecriture_(chemin, valeurs, { champs: Object.keys(valeurs) })]);
}

function listerCollection_(nom) {
  const res = [];
  let suite = '';
  for (let page = 0; page < 20; page++) {
    const rep = UrlFetchApp.fetch(FIRESTORE + '/' + nom + '?pageSize=300' + (suite ? '&pageToken=' + encodeURIComponent(suite) : ''), {
      headers: { Authorization: 'Bearer ' + jetonGoogle_() },
      muteHttpExceptions: true,
    });
    if (rep.getResponseCode() !== 200) throw new Error('Firebase illisible (' + rep.getResponseCode() + ').');
    const json = JSON.parse(rep.getContentText());
    (json.documents || []).forEach((d) => res.push(Object.assign(depuisChamps(d.fields || {}), { id: d.name.split('/').pop() })));
    suite = json.nextPageToken;
    if (!suite) break;
  }
  return res;
}

function lireDocument_(chemin) {
  const rep = UrlFetchApp.fetch(FIRESTORE + '/' + chemin, {
    headers: { Authorization: 'Bearer ' + jetonGoogle_() },
    muteHttpExceptions: true,
  });
  if (rep.getResponseCode() === 404) return null;
  if (rep.getResponseCode() !== 200) throw new Error('Firebase illisible (' + rep.getResponseCode() + ').');
  return depuisChamps(JSON.parse(rep.getContentText()).fields || {});
}

/** Valeurs JavaScript → format de l'API Firestore. */
function enChamps(objet) {
  const valeur = (v) => {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (v instanceof Date) return { timestampValue: v.toISOString() };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(valeur) } };
    if (typeof v === 'object') return { mapValue: { fields: enChamps(v) } };
    return { stringValue: String(v) };
  };
  const res = {};
  Object.keys(objet).forEach((k) => (res[k] = valeur(objet[k])));
  return res;
}

function depuisChamps(champs) {
  const valeur = (v) => {
    if ('stringValue' in v) return v.stringValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return v.doubleValue;
    if ('timestampValue' in v) return v.timestampValue;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(valeur);
    if ('mapValue' in v) return depuisChamps(v.mapValue.fields || {});
    return null;
  };
  const res = {};
  Object.keys(champs).forEach((k) => (res[k] = valeur(champs[k])));
  return res;
}

function nouvelleCle_() {
  const octets = Utilities.getUuid() + Utilities.getUuid() + Date.now();
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, octets))
    .replace(/=+$/, '')
    .slice(0, 32);
}

function envoyerLien_(membre, cle) {
  const lien = `${ADRESSE_ESPACE}#cle=${cle}`;
  const texte = [
    membre.prenom ? `Bonjour ${membre.prenom},` : 'Bonjour,',
    '',
    'Votre inscription au pèlerinage Himmelsweg des 7, 8 et 9 mai 2027 est confirmée. Merci !',
    '',
    'Voici votre lien personnel vers votre espace pèlerin :',
    lien,
    '',
    'Il s’ouvre directement, sans mot de passe.',
    'Vous y trouverez la liste d’affaires, les horaires, le transport, les chants et les prières,',
    'et vous pourrez y corriger vos réponses à l’inscription.',
    '',
    'Ce lien est personnel : merci de ne pas le transmettre.',
    '',
    'À bientôt sur le chemin du Ciel,',
    'Le secrétariat du pèlerinage Himmelsweg',
  ].join('\n');
  const sujet = 'Votre espace pèlerin Himmelsweg' + (membre.prenom ? ` (${membre.prenom})` : '');
  envoyer_(membre.email, sujet, texte, lien, 'Ouvrir mon espace');
}

function envoyerLienPayeur_(dossier, cle) {
  const lien = `${ADRESSE_ESPACE}#cle=${cle}`;
  const texte = [
    `Bonjour ${dossier.payeur.prenom},`,
    '',
    'L’inscription de ' + (dossier.noms || []).join(', ') + ' au pèlerinage Himmelsweg des 7, 8 et 9 mai 2027 est confirmée. Merci !',
    '',
    'Chaque pèlerin reçoit son propre lien. Voici le vôtre, pour suivre et corriger les fiches de toutes les personnes que vous avez inscrites :',
    lien,
    '',
    'Ce lien est personnel : merci de ne pas le transmettre.',
    '',
    'Le secrétariat du pèlerinage Himmelsweg',
  ].join('\n');
  envoyer_(dossier.payeur.email, 'Les personnes que vous avez inscrites au pèlerinage Himmelsweg', texte, lien, 'Ouvrir l’espace');
}

/* ------------------------------------------------------------------ */
/* E-mails                                                             */
/* ------------------------------------------------------------------ */

function envoyerRelance_(ref, dossier) {
  const lien = `${ADRESSE_APP}/inscription/payer?ref=${ref}`;
  const texte = [
    'Bonjour ' + dossier.payeur.prenom + ',',
    '',
    'Votre inscription au pèlerinage Himmelsweg des 7, 8 et 9 mai 2027 (' + (dossier.noms || []).join(', ') + ') est enregistrée, mais le paiement n’a pas encore été reçu.',
    '',
    'Pour la terminer, il suffit de payer en ligne :',
    lien,
    '',
    'Si vous avez déjà réglé autrement (chèque, espèces), ne tenez pas compte de ce message : le secrétariat le validera.',
    'Une question ? Répondez simplement à cet e-mail.',
    '',
    'Le secrétariat du pèlerinage Himmelsweg',
  ].join('\n');
  envoyer_(dossier.payeur.email, 'Votre inscription au pèlerinage Himmelsweg attend son paiement', texte, lien, 'Payer mon inscription');
}

function envoyer_(a, sujet, texte, lien, bouton) {
  // lien null : chaque ligne qui est une adresse de l'espace devient un bouton (plusieurs liens dans un e-mail).
  const estBouton = (l) => (lien ? l === lien : l.indexOf(ADRESSE_ESPACE + '#cle=') === 0);
  const html = texte
    .split('\n')
    .map((l) => (estBouton(l) ? `<p><a href="${l}" style="display:inline-block;background:#b32d24;color:#fff;padding:12px 20px;border-radius:24px;text-decoration:none;font-weight:bold">${bouton}</a></p>` : l ? `<p>${l}</p>` : ''))
    .join('');
  const options = { name: 'Pèlerinage Himmelsweg', htmlBody: html };
  if (GmailApp.getAliases().indexOf(EXPEDITEUR) !== -1) options.from = EXPEDITEUR;
  GmailApp.sendEmail(a, sujet, texte, options);
}

/* ------------------------------------------------------------------ */
/* E-mail groupé des admins (onglet Messages → Envoyer un e-mail)      */
/* ------------------------------------------------------------------ */

const ADRESSE_PAYER = ADRESSE_APP + '/inscription/payer?ref=';

const echapperHtml_ = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Ce que l'admin a écrit, nettoyé et limité. */
function messageEmail_(d) {
  const sujet = String(d.sujet || '').replace(/[\r\n]+/g, ' ').trim().slice(0, EMAIL_MAX_SUJET);
  const texte = String(d.texte || '').trim().slice(0, EMAIL_MAX_TEXTE);
  const signature = String(d.signature || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 160);
  if (!sujet || !texte) throw refus_('Écrivez un objet et un message.');
  if (EMAIL_CIBLES.indexOf(d.cible) === -1) throw refus_('Choisissez à qui envoyer.');
  if ((d.cible === 'chapitre' || d.cible === 'role') && !/^[A-Za-z0-9_-]{1,64}$/.test(d.valeur || '')) throw refus_('Choisissez à qui envoyer.');
  if (d.cible === 'adresses') {
    // Liste collée par l'admin : relue ici avec les mêmes règles que dans l'app.
    const liste = analyserAdresses((Array.isArray(d.valeur) ? d.valeur : []).map(String).join('\n')).adresses;
    if (!liste.length) throw refus_('Collez au moins une adresse e-mail.');
    if (liste.length > EMAIL_MAX_ADRESSES) throw refus_('Pas plus de ' + EMAIL_MAX_ADRESSES + ' adresses à la fois.');
    return { sujet, texte, signature, cible: d.cible, valeur: liste, boutons: boutonsChoisis(d.cible, d.boutons), bonjour: false };
  }
  return { sujet, texte, signature, cible: d.cible, valeur: d.cible === 'chapitre' || d.cible === 'role' ? d.valeur : '', boutons: boutonsChoisis(d.cible, d.boutons), bonjour: d.bonjour !== false };
}

/** Destinataires du moment (fiches, inscriptions et clés des liens personnels lus d'un coup). */
function destinatairesDuMoment_(cible, valeur) {
  // Liste d'adresses : fiches et inscriptions lues pour mettre de côté ceux qui sont déjà inscrits.
  const membres = cible === 'non_payes' ? [] : listerCollection_('membres');
  const dossiers = cible === 'non_payes' || cible === 'adresses' ? listerCollection_('dossiers') : [];
  return destinatairesEmail(membres, dossiers, cible, valeur);
}

function clesDesLiens_() {
  const cles = {};
  requeteGroupe_('admin')
    .filter((r) => /^membres\/[^/]+\/admin\/lien$/.test(r.chemin) && r.valeurs.cle)
    .forEach((r) => (cles[r.chemin.split('/')[1]] = r.valeurs.cle));
  return cles;
}

/**
 * Boutons d'une adresse : l'espace de chaque personne, ou le paiement de chaque inscription (si « perso » est coché),
 * puis les boutons communs cochés (s'inscrire, inviter, don…).
 */
function boutonsDuGroupe_(groupe, cible, boutons, cles, config) {
  const choisis = boutonsChoisis(cible, boutons);
  const perso = choisis.indexOf('perso') !== -1 && groupe ? liensDuGroupe_(groupe, cible, cles) : [];
  return perso.concat(boutonsCommuns(choisis, config));
}

/** Boutons personnels d'une adresse : l'espace de chaque personne, ou le paiement de chaque inscription. */
function liensDuGroupe_(groupe, cible, cles) {
  const libelles = libellesBoutons(groupe, cible);
  if (cible === 'adresses') return [];
  if (cible === 'non_payes') return groupe.dossiers.map((x, i) => ({ libelle: libelles[i], url: ADRESSE_PAYER + x.id }));
  return groupe.ids
    .map((id, i) => (cles[id] ? { libelle: libelles[i], url: ADRESSE_ESPACE + '#cle=' + cles[id] } : null))
    .filter(Boolean);
}

/** Met en forme et envoie un e-mail du groupé, depuis secretariat@. */
function envoyerEmailGroupe_(a, sujet, blocs) {
  const texte = texteEmail(blocs);
  const options = { name: 'Pèlerinage Himmelsweg', htmlBody: htmlEmail(blocs) };
  if (GmailApp.getAliases().indexOf(EXPEDITEUR) !== -1) options.from = EXPEDITEUR;
  GmailApp.sendEmail(a, sujet, texte, options);
}

/** E-mails que Gmail accepte encore aujourd'hui (moins la réserve, aujourd'hui nulle). */
function quotaEmails_() {
  return Math.max(0, MailApp.getRemainingDailyQuota() - EMAIL_RESERVE);
}

/**
 * Envoi par un admin. d = { idToken, cible, valeur, sujet, texte, signature, nomCible }
 * L'envoi est rangé dans emailsGroupes/{id} (suivi dans l'app) ; ce que Gmail refuse aujourd'hui
 * part tout seul plus tard, au suivi des 15 minutes.
 */
function email_(d) {
  const appelant = qui_(d.idToken);
  if (!appelant.admin) throw refus_('Réservé aux administrateurs.');
  const m = messageEmail_(d);
  const cache = CacheService.getScriptCache();
  if (cache.get('email_groupe')) throw refus_('Un e-mail groupé vient de partir. Réessayez dans une minute.');
  cache.put('email_groupe', '1', 60);
  const dest = destinatairesDuMoment_(m.cible, m.valeur);
  if (!dest.groupes.length) throw refus_('Personne à qui envoyer.');
  const id = Utilities.getUuid();
  const envoi = Object.assign({}, m, {
    nomCible: String(d.nomCible || '').slice(0, 80),
    par: appelant.email,
    le: new Date().toISOString(),
    total: dest.groupes.length,
    personnes: dest.personnes,
    sansAdresse: dest.sansAdresse,
    envoyes: 0,
    echecs: [],
    restants: dest.groupes.map((g) => g.email),
  });
  enregistrer_([ecriture_('emailsGroupes/' + id, envoi, { existe: false })]);
  const r = poursuivreEmail_(id);
  return { id, total: envoi.total, personnes: envoi.personnes, sansAdresse: envoi.sansAdresse, envoyes: r.envoyes, restants: r.restants, echecs: r.echecs };
}

/** Envoie ce qui reste d'un e-mail groupé, autant que Gmail le permet. Jamais deux fois la même adresse. */
function poursuivreEmail_(id) {
  const verrou = LockService.getScriptLock();
  verrou.waitLock(30000);
  try {
    const envoi = lireDocument_('emailsGroupes/' + id);
    if (!envoi) return { envoyes: 0, restants: 0, echecs: 0 };
    let restants = (envoi.restants || []).slice();
    const echecs = (envoi.echecs || []).slice();
    let envoyes = envoi.envoyes || 0;
    let possible = quotaEmails_();
    if (restants.length && possible > 0) {
      const dest = destinatairesDuMoment_(envoi.cible, envoi.valeur);
      const parAdresse = {};
      dest.groupes.forEach((g) => (parAdresse[g.email] = g));
      const cles = envoi.cible === 'non_payes' || envoi.cible === 'adresses' ? {} : clesDesLiens_();
      const config = lireDocument_('config/app') || {};
      const sauver = () => modifier_('emailsGroupes/' + id, { restants, envoyes, echecs });
      let depuis = 0;
      while (restants.length && possible > 0) {
        const a = restants[0];
        const g = parAdresse[a];
        // Plus concerné depuis (paiement reçu, inscription annulée, inscrit entre-temps…) : on passe.
        if (g) {
          try {
            envoyerEmailGroupe_(a, envoi.sujet, blocsEmail(prenomsEmail(g, envoi.cible, envoi.bonjour), envoi.texte, envoi.signature, boutonsDuGroupe_(g, envoi.cible, envoi.boutons, cles, config)));
            envoyes++;
            possible--;
          } catch (err) {
            if (/too many times|trop de fois|quota/i.test(err.message)) break; // Gmail : limite du jour atteinte
            echecs.push(a);
            console.error('E-mail groupé non envoyé à ' + a + ' : ' + err.message);
          }
        }
        restants = restants.slice(1);
        // Avancement noté régulièrement : un arrêt du script ne fait jamais renvoyer à quelqu'un.
        if (++depuis % 10 === 0) sauver();
      }
      const fini = !restants.length;
      modifier_('emailsGroupes/' + id, Object.assign({ restants, envoyes, echecs }, fini ? { fini: new Date().toISOString() } : {}));
    }
    return { envoyes, restants: restants.length, echecs: echecs.length };
  } finally {
    verrou.releaseLock();
  }
}

/** Au suivi des 15 minutes : la suite des e-mails groupés que Gmail avait refusés (limite du jour). */
function envoyerEmailsEnAttente_() {
  listerCollection_('emailsGroupes')
    .filter((e) => (e.restants || []).length)
    .sort((a, b) => String(a.le).localeCompare(String(b.le)))
    .forEach((e) => poursuivreEmail_(e.id));
}

/**
 * Essai : l'admin reçoit l'e-mail dans sa propre boîte, avec son prénom et son bouton s'il est inscrit.
 * Rien n'est rangé dans le suivi.
 */
function emailEssai_(d) {
  const appelant = qui_(d.idToken);
  if (!appelant.admin || !appelant.email) throw refus_('Réservé aux administrateurs.');
  const m = messageEmail_(d);
  const cache = CacheService.getScriptCache();
  if (cache.get('email_essai_' + appelant.email)) throw refus_('Un essai vient de partir. Réessayez dans quelques secondes.');
  cache.put('email_essai_' + appelant.email, '1', 15);
  const groupe = destinatairesDuMoment_('tous', '').groupes.filter((g) => g.email === appelant.email)[0];
  let perso = [];
  if (m.boutons.indexOf('perso') !== -1) {
    if (m.cible === 'non_payes') perso = [{ libelle: 'Payer mon inscription', url: ADRESSE_APP + '/inscription' }];
    else if (groupe) perso = liensDuGroupe_(groupe, m.cible, clesDesLiens_());
    else if (m.cible !== 'adresses') perso = [{ libelle: 'Ouvrir mon espace', url: ADRESSE_ESPACE }];
  }
  const liens = perso.concat(boutonsCommuns(m.boutons, lireDocument_('config/app') || {}));
  envoyerEmailGroupe_(appelant.email, '[Essai] ' + m.sujet, blocsEmail(prenomsEmail(groupe, m.cible, m.bonjour), m.texte, m.signature, liens));
  return { envoye: true, a: appelant.email };
}

/**
 * Invitation envoyée par un admin depuis l'app (écran « Inviter »), au nom du secrétariat.
 * d = { idToken, type: 'pelerin' | 'equipe' | 'admin', email, prenom, de (qui invite), equipe (rôles en clair), lien }
 * Le lien doit mener à l'app : formulaire d'inscription, lien personnel ou page d'accueil.
 */
function inviter_(d) {
  const appelant = qui_(d.idToken);
  if (!appelant.admin) throw refus_('Réservé aux administrateurs.');
  const email = String(d.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) throw refus_('Adresse e-mail invalide.');
  const m = /^https:\/\/[^\/?#]+(\/.*)?$/.exec(String(d.lien || ''));
  const chemin = (m && m[1]) || '/';
  if (!m || !/^\/(inscription\?[A-Za-z0-9=&%._~+-]*|#cle=[A-Za-z0-9_-]+|)$/.test(chemin)) throw refus_('Lien invalide.');
  const lien = ADRESSE_APP + chemin;
  const court = (v, n) => String(v || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
  const prenom = court(d.prenom, 40);
  const de = court(d.de, 80) || 'Le secrétariat du pèlerinage';
  const bonjour = prenom ? `Bonjour ${prenom},` : 'Bonjour,';
  const signature = ['', 'À bientôt sur le chemin du Ciel,', de, 'Pèlerinage Himmelsweg'];
  let sujet, texte, bouton;
  if (d.type === 'pelerin') {
    sujet = `${de.split(',')[0]} vous invite au pèlerinage Himmelsweg`;
    bouton = 'Je m’inscris';
    texte = [bonjour, '', 'Je vous invite au pèlerinage Himmelsweg : trois jours de marche et de prière en Alsace, les 7, 8 et 9 mai 2027.', '', 'Pour vous inscrire, il suffit d’ouvrir ce lien :', lien, '', 'Nous serions heureux de vous compter parmi nous.'].concat(signature);
  } else if (d.type === 'equipe') {
    const equipe = court(d.equipe, 120);
    sujet = 'Votre accès à l’application du pèlerinage Himmelsweg' + (prenom ? ` (${prenom})` : '');
    bouton = 'Ouvrir mon application';
    texte = [bonjour, '', `Merci de rejoindre l’équipe du pèlerinage Himmelsweg${equipe ? ` (${equipe})` : ''}, les 7, 8 et 9 mai 2027.`, '', 'Voici votre lien personnel vers l’application du pèlerinage :', lien, '', 'Ouvrez-le sur votre téléphone : l’application s’ouvre directement, sans mot de passe. Vos outils sont dans l’onglet Équipe.', 'Ajoutez-la ensuite à votre écran d’accueil : elle fonctionnera même sans réseau pendant la marche.', '', 'Ce lien est personnel : merci de ne pas le transmettre.'].concat(signature);
  } else {
    throw refus_('Demande invalide.');
  }
  envoyer_(email, sujet, texte.join('\n'), lien, bouton);
  return { envoye: true };
}

/* ------------------------------------------------------------------ */
/* 4. Connexion par lien personnel                                     */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Site himmelsweg.fr : lecture et enregistrement sur GitHub (admins)  */
/* ------------------------------------------------------------------ */

/**
 * op 'lire' : tous les textes du site, la liste des photos et le schéma de l'éditeur (.pages.yml).
 * op 'ecrire' : enregistre un texte (chemin, contenu, sha de la version lue : refusé si quelqu'un l'a changé entre-temps).
 * op 'photo' : ajoute une photo (chemin, base64). op 'supprimer' : supprime une page (chemin, sha).
 */
function site_(d) {
  const appelant = qui_(d.idToken);
  if (!appelant.admin) throw refus_('Réservé aux administrateurs.');
  if (!PropertiesService.getScriptProperties().getProperty('GITHUB_CLE')) {
    throw refus_('La clé GitHub n’est pas encore installée dans le script Google (propriété GITHUB_CLE).');
  }
  const qui = appelant.email || 'un admin';
  if (d.op === 'lire') {
    const dossiers = ['site/src/content/pages', 'site/src/content/site', 'site/src/assets/photos'].map((c) => github_('GET', 'contents/' + c + '?ref=' + BRANCHE_SITE));
    const textes = dossiers[0].concat(dossiers[1]).filter((f) => f.type === 'file' && SITE_TEXTES.test(f.path));
    const reps = lireTous_(textes.map((f) => 'contents/' + f.path + '?ref=' + BRANCHE_SITE).concat(['contents/.pages.yml?ref=' + BRANCHE_SITE]));
    const schema = reps.pop();
    return {
      fichiers: reps.map((f) => ({ chemin: f.path, sha: f.sha, contenu: texteBase64_(f.content) })),
      photos: dossiers[2].filter((f) => f.type === 'file').map((f) => f.name),
      schema: texteBase64_(schema.content),
    };
  }
  if (d.op === 'ecrire') {
    if (!SITE_TEXTES.test(d.chemin || '')) throw refus_('Fichier non modifiable depuis l’app.');
    const corps = { message: 'Site : ' + d.chemin.split('/').pop() + ' modifié depuis l’app (' + qui + ')', content: Utilities.base64Encode(String(d.contenu || ''), Utilities.Charset.UTF_8), branch: BRANCHE_SITE };
    if (d.sha) corps.sha = d.sha;
    const r = github_('PUT', 'contents/' + d.chemin, corps);
    return { sha: r.content.sha };
  }
  if (d.op === 'photo') {
    if (!SITE_PHOTOS.test(d.chemin || '')) throw refus_('Nom de photo invalide.');
    if (String(d.base64 || '').length > 14000000) throw refus_('Photo trop lourde (10 Mo au plus).');
    github_('PUT', 'contents/' + d.chemin, { message: 'Site : photo ' + d.chemin.split('/').pop() + ' ajoutée depuis l’app (' + qui + ')', content: String(d.base64), branch: BRANCHE_SITE });
    return { chemin: d.chemin };
  }
  if (d.op === 'supprimer') {
    if (!/^site\/src\/content\/pages\/[a-z0-9-]+\.md$/.test(d.chemin || '')) throw refus_('Seules les pages peuvent être supprimées.');
    github_('DELETE', 'contents/' + d.chemin, { message: 'Site : page ' + d.chemin.split('/').pop() + ' supprimée depuis l’app (' + qui + ')', sha: d.sha, branch: BRANCHE_SITE });
    return { ok: true };
  }
  throw refus_('Demande invalide.');
}

/* ------------------------------------------------------------------ */
/* 6. Photos du pèlerinage, rangées dans le Drive                      */
/* ------------------------------------------------------------------ */

// Les pèlerins déposent à partir du premier jour ; les admins à tout moment (pour essayer).
const PHOTOS_DEPUIS = '2027-05-07';
const PHOTOS_JUSQU_A = '2027-12-31';
const PHOTO_MAX = 6000000; // taille du texte base64 (l'app envoie des photos réduites, ~1 Mo)
const DOSSIERS_PHOTOS = { a_trier: 'À trier', publiee: 'Galerie', refusee: 'Non retenues' };

/** Dossier du Drive (créé au premier usage, retrouvé ensuite grâce aux propriétés du script). */
function dossierPhotos_(statut) {
  const props = PropertiesService.getScriptProperties();
  const dossier = (cle, nom, parent) => {
    const id = props.getProperty(cle);
    if (id) {
      try {
        const d = DriveApp.getFolderById(id);
        if (!d.isTrashed()) return d;
      } catch (e) {
        // dossier supprimé : on le recrée
      }
    }
    const d = parent ? parent.createFolder(nom) : DriveApp.createFolder(nom);
    props.setProperty(cle, d.getId());
    return d;
  };
  const racine = dossier('PHOTOS_DOSSIER', 'Himmelsweg – photos du pèlerinage');
  return statut ? dossier('PHOTOS_DOSSIER_' + statut, DOSSIERS_PHOTOS[statut], racine) : racine;
}

/**
 * Dépôt d'une photo : { idToken, id (choisi par l'app, pour pouvoir réessayer sans doublon),
 *   base64 (JPEG réduit), vignette (petit JPEG en base64), largeur, hauteur, prise (date de la photo) }
 */
function photo_(d) {
  const appelant = qui_(d.idToken);
  const membre = appelant.admin ? null : lireDocument_('membres/' + appelant.uid);
  if (!appelant.admin && !membre) throw refus_('Réservé aux participants du pèlerinage.');
  const jour = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
  if (!appelant.admin && (jour < PHOTOS_DEPUIS || jour > PHOTOS_JUSQU_A)) {
    throw refus_('Le dépôt des photos ouvre le premier jour du pèlerinage.');
  }
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(d.id || '')) throw refus_('Demande invalide.');
  if (lireDocument_('photos/' + d.id)) return { ok: true, deja: true };
  const b64 = String(d.base64 || '');
  const vignette = String(d.vignette || '');
  if (!b64 || b64.length > PHOTO_MAX) throw refus_('Photo trop lourde.');
  if (!vignette || vignette.length > 80000) throw refus_('Vignette invalide.');
  const octets = Utilities.base64Decode(b64);
  if ((octets[0] & 0xff) !== 0xff || (octets[1] & 0xff) !== 0xd8) throw refus_('Seules les photos JPEG sont acceptées.');

  const nom = membre ? ((membre.prenom || '') + ' ' + (membre.nom || '')).trim() : appelant.email;
  const prise = d.prise && !isNaN(new Date(d.prise)) ? new Date(d.prise) : new Date();
  const nomFichier = Utilities.formatDate(prise, 'Europe/Paris', 'yyyy-MM-dd HH.mm.ss') + ' – ' + (nom || 'participant') + ' – ' + d.id.slice(0, 6) + '.jpg';
  const fichier = dossierPhotos_('a_trier').createFile(Utilities.newBlob(octets, 'image/jpeg', nomFichier));
  fichier.setDescription('Déposée dans l’app par ' + nom);
  enregistrer_([
    ecriture_(
      'photos/' + d.id,
      {
        auteur: appelant.uid,
        nom: nom || '',
        chapitre: (membre && membre.chapitre) || null,
        statut: 'a_trier',
        fichier: fichier.getId(),
        vignette,
        largeur: Number(d.largeur) || 0,
        hauteur: Number(d.hauteur) || 0,
        prise,
        le: new Date(),
      },
      { existe: false },
    ),
  ]);
  return { ok: true };
}

/** Tri par un admin : { idToken, id, statut: 'publiee' | 'refusee' | 'a_trier' } */
function photoTri_(d) {
  const appelant = qui_(d.idToken);
  if (!appelant.admin) throw refus_('Réservé aux administrateurs.');
  if (!DOSSIERS_PHOTOS[d.statut]) throw refus_('Demande invalide.');
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(d.id || '')) throw refus_('Demande invalide.');
  const photo = lireDocument_('photos/' + d.id);
  if (!photo) throw refus_('Photo introuvable.');
  const f = DriveApp.getFileById(photo.fichier);
  f.moveTo(dossierPhotos_(d.statut));
  // Une photo gardée s'ouvre en grand dans l'app : elle doit être lisible par lien (l'adresse reste secrète,
  // seuls les inscrits la voient dans l'app). Les autres restent privées.
  if (d.statut === 'publiee') f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  else f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  modifier_('photos/' + d.id, { statut: d.statut, trieeLe: new Date(), trieePar: appelant.email });
  return { ok: true };
}

/** Le pèlerin retire une photo pas encore triée (ou un admin, n'importe laquelle) : elle part à la corbeille du Drive. */
function photoSupprimer_(d) {
  const appelant = qui_(d.idToken);
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(d.id || '')) throw refus_('Demande invalide.');
  const photo = lireDocument_('photos/' + d.id);
  if (!photo) return { ok: true };
  if (!appelant.admin && !(photo.auteur === appelant.uid && photo.statut === 'a_trier')) throw refus_('Vous ne pouvez plus retirer cette photo.');
  try {
    DriveApp.getFileById(photo.fichier).setTrashed(true);
  } catch (e) {
    // déjà supprimée dans le Drive
  }
  enregistrer_([{ delete: nomDocument_('photos/' + d.id) }]);
  return { ok: true };
}

function enteteGithub_() {
  return { Authorization: 'Bearer ' + PropertiesService.getScriptProperties().getProperty('GITHUB_CLE'), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
}

function github_(methode, chemin, corps) {
  const opts = { method: methode.toLowerCase(), headers: enteteGithub_(), muteHttpExceptions: true };
  if (corps) {
    opts.contentType = 'application/json';
    opts.payload = JSON.stringify(corps);
  }
  const rep = UrlFetchApp.fetch('https://api.github.com/repos/' + DEPOT_SITE + '/' + chemin, opts);
  return reponseGithub_(rep);
}

function reponseGithub_(rep) {
  const code = rep.getResponseCode();
  if (code === 409 || code === 422) throw refus_('Ce texte a été modifié ailleurs entre-temps. Rechargez la page du site et refaites la modification.');
  if (code === 401 || code === 403) throw refus_('La clé GitHub est refusée (expirée ou sans le droit « Contents »). Recréez-la et recollez-la dans GITHUB_CLE.');
  if (code >= 300) throw new Error('GitHub ' + code + ' : ' + rep.getContentText().slice(0, 300));
  return JSON.parse(rep.getContentText() || '{}');
}

/** Plusieurs lectures GitHub en parallèle. */
function lireTous_(chemins) {
  const demandes = chemins.map((c) => ({ url: 'https://api.github.com/repos/' + DEPOT_SITE + '/' + c, headers: enteteGithub_(), muteHttpExceptions: true }));
  return UrlFetchApp.fetchAll(demandes).map(reponseGithub_);
}

function texteBase64_(b64) {
  return Utilities.newBlob(Utilities.base64Decode(String(b64 || '').replace(/\s/g, ''))).getDataAsString('UTF-8');
}

function json_(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}

/** Jeton de connexion Firebase (« custom token ») au nom du pèlerin. Valable 1 heure, à usage de connexion. */
function jetonDeConnexion_(uid, claims) {
  const sa = cleFirebase_();
  const maintenant = Math.floor(Date.now() / 1000);
  const contenu = {
    iss: sa.client_email,
    sub: sa.client_email,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: maintenant,
    exp: maintenant + 3600,
    uid,
  };
  if (claims) contenu.claims = claims;
  return jwt_(
    contenu,
    sa.private_key,
  );
}

/** Jeton d'accès du compte de service pour lire et écrire dans la base. */
function jetonGoogle_() {
  const cache = CacheService.getScriptCache();
  const enCache = cache.get('jeton_google_2');
  if (enCache) return enCache;
  const sa = cleFirebase_();
  const maintenant = Math.floor(Date.now() / 1000);
  const assertion = jwt_(
    {
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: maintenant,
      exp: maintenant + 3600,
    },
    sa.private_key,
  );
  const rep = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion },
    muteHttpExceptions: true,
  });
  if (rep.getResponseCode() !== 200) throw new Error('Clé Firebase refusée (' + rep.getResponseCode() + ').');
  const jeton = JSON.parse(rep.getContentText()).access_token;
  cache.put('jeton_google_2', jeton, 3000);
  return jeton;
}

function cleFirebase_() {
  const brut = PropertiesService.getScriptProperties().getProperty('FIREBASE_CLE');
  if (!brut) throw new Error('Propriété FIREBASE_CLE absente.');
  return JSON.parse(brut);
}

function jwt_(contenu, clePrivee) {
  const b64 = (o) => Utilities.base64EncodeWebSafe(JSON.stringify(o)).replace(/=+$/, '');
  const entete = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64(contenu);
  const signature = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(entete, clePrivee)).replace(/=+$/, '');
  return entete + '.' + signature;
}

/* ------------------------------------------------------------------ */
/* Règles du questionnaire : COPIE AUTOMATIQUE de app/src/donnees/questionnaire.js */
/* Ne pas modifier ici : modifier l'original puis lancer                */
/* « node google/app/copier-noyau.mjs ».                                */
/* ------------------------------------------------------------------ */

// ---- NOYAU DÉBUT ----
const DEBUT = '2027-05-07';
const AGE_MINIMUM = 15;
// Réponses rangées directement sur la fiche (les autres vont dans « reponses » ou dans les infos protégées).
const CHAMPS_FICHE = ['prenom', 'nom', 'dateNaissance', 'email', 'tel'];

/** Âge au premier jour du pèlerinage. */
function ageAu(dateNaissance) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateNaissance || ''))) return null;
  const [a, m, j] = dateNaissance.split('-').map(Number);
  const [A, M, J] = DEBUT.split('-').map(Number);
  return A - a - (M < m || (M === m && J < j) ? 1 : 0);
}

/** La question s'affiche-t-elle pour cette personne ? */
function estVisible(q, groupe, reponses) {
  if (q.actif === false) return false;
  if (q.groupe && q.groupe !== 'tous' && q.groupe !== groupe) return false;
  const c = q.condition;
  if (!c || !c.type) return true;
  const a = ageAu(reponses && reponses.dateNaissance);
  if (c.type === 'mineur') return a !== null && a < 18;
  if (c.type === 'majeur') return a !== null && a >= 18;
  if (c.type === 'reponse') {
    const r = reponses ? reponses[c.question] : undefined;
    return Array.isArray(r) ? r.indexOf(c.valeur) !== -1 : String(r == null ? '' : r) === String(c.valeur == null ? '' : c.valeur);
  }
  return true;
}

function questionsTriees(questions) {
  return (questions || []).slice().sort((a, b) => (a.ordre || 0) - (b.ordre || 0) || String(a.id).localeCompare(String(b.id)));
}

function estVide(v) {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
}

/** Tarifs proposés à une personne selon son âge. */
function tarifsPour(tarifs, a) {
  return (tarifs || []).filter(
    (t) => t.actif !== false && (a === null || ((t.ageMin == null || a >= t.ageMin) && (t.ageMax == null || a <= t.ageMax))),
  );
}

/** Erreurs d'une personne : { idQuestion: message }. Vide si tout va bien. */
function erreursPersonne(questions, personne, tarifs) {
  const err = {};
  const groupe = personne.groupe;
  const reponses = personne.reponses || {};
  if (groupe !== 'H' && groupe !== 'F') err.groupe = 'Choisissez Homme ou Femme.';
  questionsTriees(questions).forEach((q) => {
    if (q.type === 'info' || !estVisible(q, groupe, reponses)) return;
    const v = reponses[q.id];
    if (q.type === 'case' && v !== true) {
      err[q.id] = 'À cocher pour continuer.';
      return;
    }
    if (q.type === 'signature' && !(v && v.image)) {
      err[q.id] = 'Signature nécessaire.';
      return;
    }
    if (q.obligatoire && estVide(v)) {
      err[q.id] = 'Réponse obligatoire.';
      return;
    }
    if (estVide(v)) return;
    if (q.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) err[q.id] = 'Adresse e-mail incorrecte.';
    if (q.type === 'telephone' && String(v).replace(/[^\d+]/g, '').length < 8) err[q.id] = 'Numéro incomplet.';
    if (q.type === 'nombre' && isNaN(Number(v))) err[q.id] = 'Nombre attendu.';
    if (q.type === 'date' && ageAu(v) === null) err[q.id] = 'Date incorrecte.';
    if (q.type === 'choix' && (q.options || []).indexOf(v) === -1) err[q.id] = 'Choix inconnu.';
    if (q.type === 'oui_non' && v !== 'Oui' && v !== 'Non') err[q.id] = 'Répondez Oui ou Non.';
  });
  const a = ageAu(reponses.dateNaissance);
  if (a !== null && (a < AGE_MINIMUM || a > 110)) {
    err.dateNaissance = a < AGE_MINIMUM ? 'Moins de ' + AGE_MINIMUM + ' ans : merci de contacter le secrétariat avant l’inscription.' : 'Date incorrecte.';
  }
  // Place offerte par une carte cadeau : le tarif est celui de la carte (vérifiée par le script), quel que soit l'âge.
  if (tarifs && !personne.cadeau) {
    const t = (tarifs || []).filter((x) => x.id === personne.tarif && x.actif !== false)[0];
    if (!t) err.tarif = 'Choisissez un tarif.';
    else if (a !== null && tarifsPour([t], a).length === 0) err.tarif = 'Ce tarif ne correspond pas à l’âge indiqué.';
  }
  return err;
}

/**
 * Jour en cours à Paris (AAAA-MM-JJ), quel que soit le fuseau de l'appareil ou du serveur.
 * Heure d'été : du dernier dimanche de mars au dernier dimanche d'octobre, à 1 h UTC.
 */
function jourParis(maintenant) {
  const t = maintenant == null ? Date.now() : Number(maintenant);
  const an = new Date(t).getUTCFullYear();
  const dernierDimanche = (mois) => {
    const x = new Date(Date.UTC(an, mois + 1, 0, 1));
    return x.getTime() - x.getUTCDay() * 86400000;
  };
  const ete = t >= dernierDimanche(2) && t < dernierDimanche(9);
  return new Date(t + (ete ? 2 : 1) * 3600000).toISOString().slice(0, 10);
}

/** Tarif promotionnel (ex. « Tarif de Noël ») en cours : jusqu'au jour « fin » inclus, heure de Paris. */
function promoEnCours(promo, maintenant) {
  return !!(promo && /^\d{4}-\d{2}-\d{2}$/.test(String(promo.fin || '')) && jourParis(maintenant) <= promo.fin);
}

/** Prix d'un tarif aujourd'hui, en centimes : le prix promotionnel s'il y en a un et que la promotion court. */
function prixTarif(t, promo, maintenant) {
  if (!t) return 0;
  if (t.montantPromo != null && t.montantPromo !== '' && promoEnCours(promo, maintenant)) return Number(t.montantPromo) || 0;
  return Number(t.montant) || 0;
}

/** Total du panier, en centimes (le don est en centimes). Le prix de chaque place dépend du jour (promotion). */
function totalPanier(personnes, tarifs, don, promo, maintenant) {
  const places = personnes.reduce((s, p) => {
    // Place déjà payée par la personne qui a offert la carte cadeau.
    if (p.cadeau) return s;
    const t = (tarifs || []).filter((x) => x.id === p.tarif)[0];
    return s + prixTarif(t, promo, maintenant);
  }, 0);
  return places + Math.max(0, Math.round(Number(don) || 0));
}

/**
 * Range les réponses d'une personne :
 *  - membre : fiche visible par l'équipe (nom, téléphone… et « reponses » pour les autres questions) ;
 *  - prive : informations protégées (santé, urgence, signatures…).
 * Les réponses aux questions cachées (condition non remplie) ne sont pas gardées.
 */
function versFiche(questions, groupe, reponses) {
  const membre = { groupe, reponses: {} };
  const prive = {};
  questionsTriees(questions).forEach((q) => {
    const v = reponses[q.id];
    if (q.type === 'info' || !estVisible(q, groupe, reponses) || estVide(v)) return;
    if (CHAMPS_FICHE.indexOf(q.id) !== -1) membre[q.id] = typeof v === 'string' ? v.trim() : v;
    else if (q.visibilite === 'sensible') prive[q.id] = v;
    else membre.reponses[q.id] = v;
  });
  if (membre.email) membre.email = String(membre.email).toLowerCase();
  membre.volontaireChef = membre.reponses.volontaireChef === 'Oui';
  return { membre, prive };
}
/** Code de carte cadeau tapé à la main (« himm 7k3q-m9px ») → « HIMM-7K3Q-M9PX », ou '' s'il est mal formé. */
function codeCadeauPropre(texte) {
  const c = String(texte || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^HIMM/, '');
  return /^[A-Z0-9]{8}$/.test(c) ? 'HIMM-' + c.slice(0, 4) + '-' + c.slice(4) : '';
}

// ---- NOYAU FIN ----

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
