// VRAIE BASE : Firebase (Google), rattachée au compte pelerinagehimmelsweg@gmail.com.
// Les droits sont vérifiés par le serveur (firebase/firestore.rules), pas seulement ici.

import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInWithCustomToken, signOut } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  initializeFirestore,
  limit,
  orderBy,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { REPAS_CONFIG_DEPART, texteAlerte } from './equipes.js';
import { droits, sansRolesDeChapitre } from './modele.js';
import { CONTENUS } from './exemples.js';
import { CONFIG_DEPART, QUESTIONS_DEPART } from './questionnaire.js';
import { emailsResponsables } from './responsables.js';

export function creerFirebase(config, urlScript, cleVapid) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  // Copie de la base sur le téléphone : l'app fonctionne hors ligne.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });

  // Notifications déjà autorisées : on met à jour le service worker qui les affiche (nouveaux modèles).
  if (cleVapid && typeof Notification !== 'undefined' && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('/firebase-messaging-sw.js', { scope: '/firebase-cloud-messaging-push-scope' })
      .then((r) => r.update())
      .catch(() => {});
  }

  let session; // undefined = on attend la réponse de Firebase
  const abonnes = new Set();
  const publier = (s) => {
    session = s;
    abonnes.forEach((f) => f(s));
  };
  let stopMembre = null;

  onAuthStateChanged(auth, async (user) => {
    stopMembre?.();
    stopMembre = null;
    if (!user) return publier(null);
    // Ancienne connexion Google (supprimée en décembre 2026) : on la ferme, les admins entrent par leur lien admin.
    if (user.email) {
      await signOut(auth);
      return publier(null);
    }
    // Participant : connecté par son lien personnel (ou admin entré par son lien admin), son identifiant est celui de sa fiche.
    let adminEmail = '';
    let claims = {};
    try {
      claims = (await user.getIdTokenResult()).claims ?? {};
    } catch {}
    // Personne qui a payé une inscription : elle voit aussi les fiches de son dossier (espace pèlerin).
    const dossierPayeur = typeof claims.dossier === 'string' && claims.dossier ? claims.dossier : undefined;
    if (dossierPayeur && user.uid.startsWith('payeur-')) {
      return publier({ id: user.uid, payeurSeul: true, prenom: String(claims.prenom ?? ''), nom: '', roles: [], estAdmin: false, dossierPayeur });
    }
    try {
      adminEmail = String(claims.adminEmail ?? '');
      if (adminEmail && !(await getDoc(doc(db, 'admins', adminEmail))).exists()) adminEmail = '';
    } catch {
      adminEmail = '';
    }
    // Admin entré par le lien reçu par e-mail, sans fiche de pèlerin : espace admin seul.
    if (adminEmail && user.uid.startsWith('admin-')) {
      installerQuestionnaire().catch(() => {});
      const nom = (await getDoc(doc(db, 'admins', adminEmail)).catch(() => null))?.data()?.nom;
      return publier({ id: user.uid, prenom: nom || adminEmail, nom: '', email: adminEmail, estAdmin: true, roles: [] });
    }
    stopMembre = onSnapshot(
      doc(db, 'membres', user.uid),
      (d) =>
        publier(
          d.exists()
            ? { ...d.data(), id: d.id, estAdmin: !!adminEmail, dossierPayeur, ...(adminEmail ? { email: adminEmail, aFiche: true } : {}) }
            : { refuse: 'Fiche introuvable.' },
        ),
      () => publier({ refuse: 'Fiche inaccessible.' }),
    );
  });

  // Première connexion d'un admin : on installe le questionnaire et les tarifs de départ.
  async function installerQuestionnaire() {
    // Textes de départ des onglets Accueil, Infos et Prier, si aucun texte n'existe encore.
    if ((await getDocs(query(collection(db, 'contenus')))).empty) {
      const lot = writeBatch(db);
      CONTENUS.forEach(({ id, ...c }) => lot.set(doc(db, 'contenus', id), c));
      await lot.commit();
    }
    if ((await getDoc(doc(db, 'config', 'inscription'))).exists()) {
      // Questions de base ajoutées après l'installation (ex. chorale) : on les crée si elles manquent.
      for (const { id, ...q } of QUESTIONS_DEPART.filter((x) => x.systeme)) {
        if (!(await getDoc(doc(db, 'questions', id))).exists()) await setDoc(doc(db, 'questions', id), q);
      }
      return;
    }
    const lot = writeBatch(db);
    lot.set(doc(db, 'config', 'inscription'), { ...CONFIG_DEPART, ouverte: false });
    QUESTIONS_DEPART.forEach(({ id, ...q }) => lot.set(doc(db, 'questions', id), q));
    await lot.commit();
  }

  // Appel au script Google (inscription, paiement HelloAsso, connexion par lien).
  async function script(action, donnees) {
    if (!urlScript) throw new Error('Les inscriptions en ligne ne sont pas encore branchées. Réessayez bientôt.');
    let rep;
    try {
      rep = await fetch(urlScript, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ action, ...donnees }),
      });
    } catch {
      throw Object.assign(new Error('Pas de connexion internet. Réessayez quand le réseau revient.'), { reseau: true });
    }
    let json;
    try {
      json = await rep.json();
    } catch {
      throw Object.assign(new Error('Le service est momentanément indisponible. Réessayez dans quelques minutes.'), { reseau: true });
    }
    if (json.erreur) {
      const e = new Error(json.erreur);
      e.details = json.details;
      throw e;
    }
    return json;
  }

  const liste = (q, cb) =>
    onSnapshot(
      q,
      (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
      () => cb([]),
    );

  return {
    mode: 'firebase',
    personas: [],

    surSession(cb) {
      abonnes.add(cb);
      if (session !== undefined) cb(session);
      return () => abonnes.delete(cb);
    },
    async connexionLien(cle) {
      const { jeton } = await script('connexion', { cle });
      await signInWithCustomToken(auth, jeton);
    },
    // Espace pèlerin : lien perdu, renvoyé par e-mail à l'adresse de l'inscription.
    lienEspaceParEmail: (email) => script('lienEspace', { email }),
    // Bouton « Ouvrir l'application » : seulement si un admin l'a cochée pour cette personne.
    lienApp: async () => (await script('lienApp', { idToken: await auth.currentUser.getIdToken() })).url,
    // Les personnes inscrites ensemble, pour celle qui a payé.
    ecouterMonDossier: (ref, cb) => liste(query(collection(db, 'membres'), where('dossier', '==', ref)), cb),
    // Lien admin : un seul par admin, permanent, envoyé par e-mail depuis le secrétariat (jamais montré dans l'app).
    envoyerLienAdmin: async (email, de, plus = {}) => script('lienAdmin', { idToken: await auth.currentUser.getIdToken(), email, de, ...plus }),
    async connexionLienAdmin(cle) {
      const { jeton } = await script('connexionLienAdmin', { cle });
      await signInWithCustomToken(auth, jeton);
    },
    async deconnexion() {
      await signOut(auth);
    },

    ecouterContenus: (cb) =>
      liste(collection(db, 'contenus'), (l) => cb(l.sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0)))),
    async enregistrerContenu({ id, ...c }) {
      if (id) {
        await setDoc(doc(db, 'contenus', id), c);
        return id;
      }
      return (await addDoc(collection(db, 'contenus'), c)).id;
    },
    supprimerContenu: (id) => deleteDoc(doc(db, 'contenus', id)),

    ecouterChapitres: (cb) => liste(collection(db, 'chapitres'), cb),
    async enregistrerChapitre({ id, ...c }) {
      if (id) {
        await setDoc(doc(db, 'chapitres', id), c);
        return id;
      }
      return (await addDoc(collection(db, 'chapitres'), c)).id;
    },
    // Les pèlerins du chapitre supprimé redeviennent « sans chapitre » (et perdent chef / adjoint sécurité).
    async supprimerChapitre(id) {
      const lot = writeBatch(db);
      (await getDocs(query(collection(db, 'membres'), where('chapitre', '==', id)))).forEach((d) =>
        lot.update(d.ref, { chapitre: null, roles: sansRolesDeChapitre(d.data().roles) }),
      );
      lot.delete(doc(db, 'chapitres', id));
      await lot.commit();
    },

    // Questionnaire d'inscription (lisible par tous, même sans connexion)
    ecouterQuestions: (cb) => liste(collection(db, 'questions'), cb),
    ecouterConfig: (cb) =>
      onSnapshot(
        doc(db, 'config', 'inscription'),
        (d) => cb(d.data() ?? false),
        () => cb(false),
      ),
    enregistrerQuestion: ({ id, ...q }) => setDoc(doc(db, 'questions', id), q),
    async enregistrerQuestions(questions) {
      const lot = writeBatch(db);
      questions.forEach(({ id, ...q }) => lot.set(doc(db, 'questions', id), q));
      await lot.commit();
    },
    supprimerQuestion: (id) => deleteDoc(doc(db, 'questions', id)),
    enregistrerConfig: (c) => setDoc(doc(db, 'config', 'inscription'), c),
    // Espace pèlerin du site : titres, textes, sections et ordre (lisible par tous, même avant connexion).
    ecouterEspace: (cb) =>
      onSnapshot(
        doc(db, 'config', 'espace'),
        (d) => cb(d.data() ?? {}),
        () => cb({}),
      ),
    enregistrerEspace: (c) => setDoc(doc(db, 'config', 'espace'), { ...c, maj: serverTimestamp() }),

    // Inscription publique : tout passe par le script Google, qui vérifie et calcule le prix.
    inscrire: (demande) => script('inscription', demande),
    etatInscription: (ref) => script('verifier', { ref }),
    payerInscription: (ref) => script('payer', { ref }),
    // Carte cadeau « Offrir le pèlerinage »
    offrir: (demande) => script('cadeau', demande),
    etatCadeau: (ref) => script('cadeauEtat', { ref }),
    payerCadeau: (ref) => script('cadeauPayer', { ref }),
    verifierCodeCadeau: (code) => script('cadeauCode', { code }),

    // Outils des équipes (les droits sont vérifiés par firebase/firestore.rules)
    ecouterConfigApp: (cb) =>
      onSnapshot(
        doc(db, 'config', 'app'),
        (d) => cb(d.data() ?? {}),
        () => cb({}),
      ),
    enregistrerConfigApp: (c) => setDoc(doc(db, 'config', 'app'), c),
    ecouterRepas: (cb) =>
      onSnapshot(
        doc(db, 'equipes', 'repas'),
        (d) => cb(d.data() ?? REPAS_CONFIG_DEPART),
        () => cb(null),
      ),
    enregistrerRepas: (c) => setDoc(doc(db, 'equipes', 'repas'), c),
    // Nombre par régime, calculé par le script Google toutes les 15 minutes (sans aucun nom).
    ecouterStatsRepas: (cb) =>
      onSnapshot(
        doc(db, 'stats', 'repas'),
        (d) => cb(d.data() ?? { total: 0, parRegime: {}, maj: null }),
        () => cb(null),
      ),
    ecouterListe: (nom, cb) => liste(collection(db, nom), cb),
    async enregistrerElement(nom, { id, ...el }) {
      if (id) {
        await setDoc(doc(db, nom, id), el);
        return id;
      }
      return (await addDoc(collection(db, nom), el)).id;
    },
    supprimerElement: (nom, id) => deleteDoc(doc(db, nom, id)),
    ecouterFil: (equipe, cb) => liste(collection(db, 'fils', equipe, 'messages'), (l) => cb(l.sort((a, b) => String(a.le).localeCompare(String(b.le))))),
    ecrireFil: (equipe, texte) =>
      addDoc(collection(db, 'fils', equipe, 'messages'), {
        auteur: auth.currentUser.uid,
        nom: `${session?.prenom ?? ''} ${session?.nom ?? ''}`.trim(),
        texte,
        le: new Date().toISOString(),
      }),
    async lancerAlerte({ message, position }) {
      const chapitre = session?.chapitre ? (await getDoc(doc(db, 'chapitres', session.chapitre))).data()?.nom ?? '' : '';
      const alerte = { auteur: auth.currentUser.uid, nom: `${session?.prenom ?? ''} ${session?.nom ?? ''}`.trim(), chapitre, message, position: position ?? null, le: new Date().toISOString(), traitee: false };
      const ref = await addDoc(collection(db, 'alertes'), alerte);
      let prevenus = null;
      try {
        prevenus = (await script('notifier', { idToken: await auth.currentUser.getIdToken(), cible: 'alerte', valeur: ref.id })).envoyes;
      } catch {}
      return { texte: texteAlerte(alerte), prevenus };
    },
    ecouterAlertes(cb) {
      const s = session;
      if (droits(s).admin || s?.roles?.includes('logistique')) return liste(collection(db, 'alertes'), cb);
      return liste(query(collection(db, 'alertes'), where('auteur', '==', s?.id ?? '-')), cb);
    },
    traiterAlerte: (id) => updateDoc(doc(db, 'alertes', id), { traitee: true }),
    // Le chef nomme (ou retire) l'adjoint sécurité de son chapitre.
    async nommerAdjoint(id, oui) {
      const m = (await getDoc(doc(db, 'membres', id))).data();
      const roles = new Set(m?.roles ?? []);
      oui ? roles.add('securite') : roles.delete('securite');
      await updateDoc(doc(db, 'membres', id), { roles: [...roles] });
    },
    notifications: cleVapid ? 'possible' : 'absent',
    async activerNotifications() {
      if (!cleVapid) throw new Error('Les notifications ne sont pas encore configurées.');
      if (!('Notification' in window) || !('serviceWorker' in navigator)) {
        throw new Error('Ce téléphone ne permet pas les notifications. Sur iPhone, installez d’abord l’app sur l’écran d’accueil.');
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('Notifications refusées. Vous pouvez les autoriser dans les réglages du navigateur.');
      const { getMessaging, getToken } = await import('firebase/messaging');
      const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/firebase-cloud-messaging-push-scope' });
      const token = await getToken(getMessaging(app), { vapidKey: cleVapid, serviceWorkerRegistration: registration });
      await setDoc(doc(db, 'jetons', auth.currentUser.uid), { token, maj: new Date().toISOString() });
      return 'Notifications activées sur ce téléphone.';
    },
    // Site himmelsweg.fr : lu et enregistré sur GitHub par le script Google (admins seulement).
    // Photos : envoyées au script Google, qui les range dans le Drive et crée la fiche photos/{id}.
    envoyerPhoto: async (p) => script('photo', { idToken: await auth.currentUser.getIdToken(), ...p }),
    trierPhoto: async (id, statut) => script('photoTri', { idToken: await auth.currentUser.getIdToken(), id, statut }),
    supprimerPhoto: async (id) => script('photoSupprimer', { idToken: await auth.currentUser.getIdToken(), id }),
    // quoi : 'galerie' (photos gardées), 'a_trier' (admins), 'miennes'. Les plus récentes d'abord.
    ecouterPhotos: (quoi, n, cb) => {
      const c = collection(db, 'photos');
      const q =
        quoi === 'miennes'
          ? query(c, where('auteur', '==', auth.currentUser?.uid ?? '-'))
          : query(c, where('statut', '==', quoi === 'galerie' ? 'publiee' : 'a_trier'), orderBy(documentId()), limit(n));
      return liste(q, (l) => cb(l.sort((a, b) => a.id.localeCompare(b.id)).slice(0, n)));
    },
    // Questionnaire de fin : questions et ouverture dans config/bilan, réponses dans bilan/{id},
    // « a répondu » dans bilanFait/{uid}. Réponse anonyme : identifiant tiré au hasard, sans nom.
    ecouterConfigBilan: (cb) =>
      onSnapshot(
        doc(db, 'config', 'bilan'),
        (d) => cb(d.data() ?? {}),
        () => cb({}),
      ),
    enregistrerConfigBilan: (c) => setDoc(doc(db, 'config', 'bilan'), c, { merge: true }),
    ecouterMonBilan: (cb) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return cb(false), () => {};
      return onSnapshot(
        doc(db, 'bilanFait', uid),
        (d) => cb(d.exists()),
        () => cb(false),
      );
    },
    async envoyerBilan(r) {
      const uid = auth.currentUser.uid;
      const id = r.anonyme ? Array.from(crypto.getRandomValues(new Uint8Array(12)), (o) => o.toString(16).padStart(2, '0')).join('') : uid;
      const lot = writeBatch(db);
      lot.set(doc(db, 'bilan', id), r);
      lot.set(doc(db, 'bilanFait', uid), { jour: r.jour });
      // Sans réseau, l'envoi part tout seul au retour du réseau : on n'attend pas plus de quelques secondes.
      const envoi = lot.commit();
      await Promise.race([envoi, new Promise((ok) => setTimeout(ok, 3000))]);
    },
    ecouterBilans: (cb) => liste(collection(db, 'bilan'), cb),
    ecouterBilansFaits: (cb) => liste(collection(db, 'bilanFait'), cb),
    retenirTemoignage: (id, retenu) => updateDoc(doc(db, 'bilan', id), { retenu }),
    // Recommandations d'entreprises laissées sur himmelsweg.fr (page Entreprises).
    ecouterRecommandations: (cb) =>
      liste(collection(db, 'recommandations'), (l) => cb(l.map((r) => ({ ...r, date: r.date?.toDate?.().toISOString() ?? '' })))),
    supprimerRecommandation: (id) => deleteDoc(doc(db, 'recommandations', id)),
    siteLire: async () => script('site', { op: 'lire', idToken: await auth.currentUser.getIdToken() }),
    siteEcrire: async (chemin, contenu, sha) => script('site', { op: 'ecrire', idToken: await auth.currentUser.getIdToken(), chemin, contenu, sha }),
    sitePhoto: async (chemin, base64) => script('site', { op: 'photo', idToken: await auth.currentUser.getIdToken(), chemin, base64 }),
    siteSupprimer: async (chemin, sha) => script('site', { op: 'supprimer', idToken: await auth.currentUser.getIdToken(), chemin, sha }),
    async envoyerNotification({ cible, valeur, titre, texte, modele }) {
      return script('notifier', { idToken: await auth.currentUser.getIdToken(), cible, valeur, titre, texte, modele });
    },
    // E-mail groupé depuis secretariat@ : envoyé par le script Google, suivi dans emailsGroupes (lecture seule).
    envoyerEmail: async (m) => script('email', { idToken: await auth.currentUser.getIdToken(), ...m }),
    essaiEmail: async (m) => script('emailEssai', { idToken: await auth.currentUser.getIdToken(), ...m }),
    ecouterEmailsGroupes: (cb) => liste(collection(db, 'emailsGroupes'), (l) => cb(l.sort((a, b) => String(b.le).localeCompare(String(a.le))))),
    // Notifications programmées : rangées ici par les admins, envoyées par le script Google (toutes les 15 min).
    ecouterProgrammees: (cb) => liste(collection(db, 'programmees'), cb),
    programmerNotification: (n) => addDoc(collection(db, 'programmees'), { ...n, par: session?.email ?? '', cree: new Date().toISOString() }),
    annulerProgrammee: (id) => deleteDoc(doc(db, 'programmees', id)),
    // Présidente et aumônier (config/responsables) : ils deviennent administrateurs (admins/{email}).
    ecouterResponsables: (cb) =>
      onSnapshot(
        doc(db, 'config', 'responsables'),
        (d) => cb(d.data() ?? {}),
        () => cb({}),
      ),
    async designerResponsable(quoi, personne) {
      const avant = (await getDoc(doc(db, 'config', 'responsables'))).data() ?? {};
      const apres = { ...avant, [quoi]: personne ?? null };
      const lot = writeBatch(db);
      lot.set(doc(db, 'config', 'responsables'), { ...apres, emails: emailsResponsables(apres), maj: new Date().toISOString(), par: session?.email ?? '' });
      const ancien = avant[quoi]?.email?.toLowerCase();
      const nouveau = personne?.email?.toLowerCase();
      // L'ancien responsable reste administrateur (on peut le retirer dans la liste), sans son titre.
      if (ancien && ancien !== nouveau && (await getDoc(doc(db, 'admins', ancien))).exists()) lot.update(doc(db, 'admins', ancien), { responsable: null });
      if (nouveau) lot.set(doc(db, 'admins', nouveau), { nom: personne.nom ?? '', responsable: quoi, par: session?.email ?? '', le: new Date().toISOString() }, { merge: true });
      await lot.commit();
    },
    ecouterAdmins: (cb) => liste(collection(db, 'admins'), cb),
    async ajouterAdmin({ email, nom }) {
      const id = email.trim().toLowerCase();
      if ((await getDoc(doc(db, 'admins', id))).exists()) return false;
      await setDoc(doc(db, 'admins', id), { nom: nom ?? '', par: session?.email ?? '', le: new Date().toISOString() });
      return true;
    },
    retirerAdmin: (email) => deleteDoc(doc(db, 'admins', email.toLowerCase())),
    // Invitations envoyées par les admins (pèlerins, membres d'équipe, administrateurs).
    ecouterInvitations: (cb) => liste(collection(db, 'invitations'), (l) => cb(l.sort((a, b) => String(b.le).localeCompare(String(a.le))))),
    enregistrerInvitation: async (inv) => (await addDoc(collection(db, 'invitations'), { ...inv, par: session?.email ?? '', le: new Date().toISOString() })).id,
    modifierInvitation: (id, champs) => updateDoc(doc(db, 'invitations', id), champs),
    // L'e-mail part du secrétariat, par le script Google (admins seulement).
    envoyerEmailInvitation: async (inv) => script('inviter', { idToken: await auth.currentUser.getIdToken(), ...inv }),

    // Désistement ou fiche de test : la fiche, ses infos protégées et son lien disparaissent.
    async supprimerMembre(id) {
      const cle = (await getDoc(doc(db, 'membres', id, 'admin', 'lien'))).data()?.cle;
      const lot = writeBatch(db);
      if (cle) lot.delete(doc(db, 'liens', cle));
      lot.delete(doc(db, 'membres', id, 'admin', 'lien'));
      lot.delete(doc(db, 'membres', id, 'prive', 'fiche'));
      lot.delete(doc(db, 'membres', id));
      await lot.commit();
    },
    async annulerDossier(ref) {
      const d = (await getDoc(doc(db, 'dossiers', ref))).data();
      for (const id of d?.membres ?? []) await this.supprimerMembre(id);
      await updateDoc(doc(db, 'dossiers', ref), { statut: 'annule', annuleLe: serverTimestamp() });
    },

    ecouterDossiers: (cb) => liste(collection(db, 'dossiers'), cb),
    ecouterCadeaux: (cb) =>
      liste(collection(db, 'cadeaux'), (l) => {
        const iso = (v) => v?.toDate?.().toISOString() ?? (v ? String(v) : '');
        cb(l.map((c) => ({ ...c, cree: iso(c.cree), payeLe: iso(c.payeLe), utilise: c.utilise ? { ...c.utilise, le: iso(c.utilise.le) } : null })).sort((a, b) => b.cree.localeCompare(a.cree)));
      }),
    adminCadeau: async (ref, op, plus = {}) => script('cadeauAdmin', { idToken: await auth.currentUser.getIdToken(), ref, op, ...plus }),
    // Chèque, espèces… : le script Google enverra les liens dans les 15 minutes.
    async validerDossier(ref, mode) {
      const lot = writeBatch(db);
      const d = (await getDoc(doc(db, 'dossiers', ref))).data();
      lot.update(doc(db, 'dossiers', ref), { statut: 'valide_main', mode, regleLe: serverTimestamp(), validePar: session?.email ?? '' });
      (d?.membres ?? []).forEach((id) => lot.update(doc(db, 'membres', id), { statut: 'inscrit' }));
      await lot.commit();
    },

    ecouterMembres(cb) {
      const s = session;
      if (!s || s.refuse) return cb([]), () => {};
      const r = s.roles ?? [];
      if (droits(s).voirTousLesMembres) return liste(collection(db, 'membres'), cb);
      if ((r.includes('chef') || r.includes('securite')) && s.chapitre) {
        return liste(query(collection(db, 'membres'), where('chapitre', '==', s.chapitre)), cb);
      }
      return liste(query(collection(db, 'membres'), where(documentId(), '==', s.id)), cb);
    },
    ecouterPrive: (id, cb) =>
      onSnapshot(
        doc(db, 'membres', id, 'prive', 'fiche'),
        (d) => cb(d.data() ?? {}),
        () => cb({ refuse: true }),
      ),

    async ajouterMembre(champs, prive) {
      const ref = await addDoc(collection(db, 'membres'), {
        roles: ['pelerin'],
        statut: 'inscrit',
        ...champs,
        inscritLe: new Date().toISOString().slice(0, 10),
      });
      await setDoc(doc(db, 'membres', ref.id, 'prive', 'fiche'), prive ?? {});
      return ref.id;
    },
    // Quand le chef d'un chapitre change, son nom est recopié sur le chapitre pour les pèlerins.
    async modifierMembre(id, champs) {
      const avant = 'roles' in champs || 'chapitre' in champs ? (await getDoc(doc(db, 'membres', id))).data() : null;
      await updateDoc(doc(db, 'membres', id), champs);
      if (!avant) return;
      for (const ch of new Set([avant.chapitre, 'chapitre' in champs ? champs.chapitre : avant.chapitre].filter(Boolean))) {
        const chef = (await getDocs(query(collection(db, 'membres'), where('chapitre', '==', ch)))).docs.map((d) => d.data()).find((m) => m.roles?.includes('chef'));
        await updateDoc(doc(db, 'chapitres', ch), { chef: chef ? `${chef.prenom ?? ''} ${chef.nom ?? ''}`.trim() : null }).catch(() => {});
      }
    },
    // Le pèlerin corrige ses réponses (la base n'autorise que ces champs-là).
    async modifierMesReponses(id, champs, prive) {
      await updateDoc(doc(db, 'membres', id), champs);
      await setDoc(doc(db, 'membres', id, 'prive', 'fiche'), prive);
    },
    modifierPrive: (id, champs) => setDoc(doc(db, 'membres', id, 'prive', 'fiche'), champs, { merge: true }),

    // Lien personnel : une clé secrète, rangée dans « liens » (illisible par les téléphones).
    // Le script Google vérifie la clé et ouvre la session du pèlerin.
    async lienPersonnel(id, { nouveau = false } = {}) {
      const refAdmin = doc(db, 'membres', id, 'admin', 'lien');
      const actuel = (await getDoc(refAdmin)).data()?.cle;
      let cle = actuel;
      if (!cle || nouveau) {
        const octets = crypto.getRandomValues(new Uint8Array(18));
        cle = btoa(String.fromCharCode(...octets)).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]);
        await setDoc(doc(db, 'liens', cle), { membreId: id, cree: serverTimestamp() });
        await setDoc(refAdmin, { cle });
        if (actuel) await deleteDoc(doc(db, 'liens', actuel));
      }
      return `${location.origin}/#cle=${cle}`;
    },
  };
}
