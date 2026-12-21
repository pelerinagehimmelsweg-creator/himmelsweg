// MODE DÉMO : tout est gardé dans le navigateur (localStorage), avec des pèlerins fictifs.
// Il applique les mêmes droits que la vraie base, pour que la démo montre ce que voit chaque rôle.

import { CHAPITRES, CONTENUS, PERSONAS, bilanExemple, dossiersExemple, membresExemple } from './exemples.js';
import { droits, estChoriste, sansRolesDeChapitre } from './modele.js';
import { destinatairesEmail } from './emails.js';
import { REPERES_EXEMPLE, TRACES_EXEMPLE } from './carte.js';
import { PARCOURS_DEPART, REPAS_CONFIG_DEPART, compterRegimes, texteAlerte } from './equipes.js';
import { CONFIG_DEPART, QUESTIONS_DEPART, codeCadeauPropre, erreursPersonne, jourParis, prixTarif, totalPanier, versFiche } from './questionnaire.js';
import { jourCadeauValide } from './cadeau.js';
import { personnaliser } from './notifications.js';
import { emailsResponsables, peutChangerResponsables } from './responsables.js';

const CLE = 'himmelsweg-demo-v11';
// Espace pèlerin du site, en démo aussi (même navigateur : himmelsweg.fr/mon-espace/?demo).
const ESPACE_DEMO = 'https://himmelsweg.fr/mon-espace/?demo';
const CLE_SESSION = 'himmelsweg-demo-session';

function lireEtat() {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) return JSON.parse(brut);
  } catch {}
  const membres = membresExemple();
  const prive = Object.fromEntries(membres.map((m) => [m.id, m.prive]));
  membres.forEach((m) => delete m.prive);
  const liens = Object.fromEntries(membres.map((m) => [`demo-${m.id}`, m.id]));
  // Lien « payeur » de chaque dossier (celui que la page Merci ouvre) : demo-d-…
  dossiersExemple(membres, CONFIG_DEPART.tarifs).forEach((d) => (liens[`demo-${d.id}`] = { dossier: d.id }));
  const config = structuredClone(CONFIG_DEPART);
  const dossiers = dossiersExemple(membres, config.tarifs);
  return {
    membres,
    prive,
    liens,
    dossiers,
    contenus: CONTENUS,
    chapitres: CHAPITRES,
    questions: structuredClone(QUESTIONS_DEPART),
    config,
    configApp: { smsAlerte: '06 00 00 00 00' },
    repas: { ...structuredClone(REPAS_CONFIG_DEPART), extras: 8 },
    listes: {
      fournisseurs: [
        { id: 'f1', nom: 'Boulangerie Muller', tel: '03 88 00 00 01', livre: 'Pain, viennoiseries', quand: 'Samedi et dimanche, 6 h 30', prix: 'Environ 1 € la baguette' },
        { id: 'f2', nom: 'Traiteur du Ried', tel: '03 89 00 00 02', livre: 'Plat chaud du samedi soir', quand: 'Samedi 18 h', prix: '9 € par personne' },
      ],
      parcours: structuredClone(PARCOURS_DEPART),
      traces: structuredClone(TRACES_EXEMPLE),
      reperes: structuredClone(REPERES_EXEMPLE),
      positions: [
        ...membres
          .filter((m) => m.id === 'm-F1')
          .map((m) => ({ id: m.id, lat: 48.2391, lng: 7.3655, precision: 15, maj: new Date(Date.now() - 4 * 60000).toISOString(), nom: `${m.prenom} ${m.nom}`, chapitre: m.chapitre })),
      ],
      prevoyance: [
        { id: 'p1', objet: 'Tentes de secours', quantite: '4', responsable: 'Damien', fait: true },
        { id: 'p2', objet: 'Trousses de premiers secours', quantite: '1 par chapitre', responsable: 'Damien', fait: false },
        { id: 'p3', objet: 'Camionnette pour les gros sacs', quantite: '1', responsable: 'Louis', fait: false },
      ],
    },
    fils: {
      logistique: [{ id: 'x1', auteur: 'm-H4', nom: 'Damien Weber', texte: 'Qui peut récupérer la camionnette jeudi soir ?', le: '2027-05-01T18:00:00Z' }],
      repas: [{ id: 'x2', auteur: 'm-F4', nom: 'Domitille Hartmann', texte: 'J’ai appelé la boulangerie, c’est bon pour samedi.', le: '2027-04-28T09:30:00Z' }],
      chef: [],
      securite: [],
      admins: [],
    },
    alertes: [],
    photos: [],
    configBilan: {},
    programmees: [],
    responsables: {},
    admins: [{ id: 'secretariat@exemple.fr', nom: 'Secrétariat', par: '', le: '2026-11-26T10:00:00Z' }],
    invitations: [],
    cadeaux: [
      { id: 'c-ex1', cree: '2026-12-20T18:04:00Z', statut: 'paye', payeLe: '2026-12-20T18:06:00Z', montant: 5500, tarif: 'adulte', tarifNom: 'Adulte', code: 'HIMM-7K3Q-M9PX', de: { prenom: 'Bernadette', nom: 'Muller', email: 'bernadette@exemple.fr' }, pour: { prenom: 'Claire', groupe: 'F' }, mot: 'Joyeux Noël ! Trois jours pour marcher ensemble vers le Ciel.', envoi: { email: 'claire@exemple.fr', jour: '2026-12-25', fait: false }, carteEnvoyee: true },
      { id: 'c-ex2', cree: '2026-12-19T09:12:00Z', statut: 'paye', payeLe: '2026-12-19T09:15:00Z', montant: 3500, tarif: 'jeune', tarifNom: 'Jeune (15 à 17 ans)', code: 'HIMM-R4TW-2HNC', de: { prenom: 'Jean', nom: 'Schmitt', email: 'jean@exemple.fr' }, pour: { prenom: 'Louis', groupe: 'H' }, mot: '', envoi: null, carteEnvoyee: true, utilise: { membre: 'i-louis', dossier: 'd-x', le: '2026-12-20T11:00:00Z', nom: 'Louis Schmitt' } },
      { id: 'c-ex3', cree: '2026-12-21T08:40:00Z', statut: 'en_attente', montant: 7000, tarif: 'soutien', tarifNom: 'Tarif de soutien', code: 'HIMM-W8KD-PQ3M', de: { prenom: 'Odile', nom: 'Weber', email: 'odile@exemple.fr' }, pour: { prenom: 'Marc', groupe: 'H' }, mot: '', envoi: null, carteEnvoyee: false },
    ],
    recommandations: [
      { id: 'r1', de: 'Paul', email: 'paul@exemple.fr', entreprise: 'Boulangerie Muller', mot: 'Vous aimez notre région et ses traditions, je pense que ce projet vous plaira.', date: '2026-11-27T18:12:00Z' },
      { id: 'r2', de: 'Claire', email: 'claire@exemple.fr', entreprise: 'Garage Schmitt', mot: '', date: '2026-11-26T09:40:00Z' },
    ],
    ...bilanExemple(membres),
  };
}

export function creerDemo() {
  let etat = lireEtat();
  etat.cadeaux ??= [];
  const abonnes = new Set();
  const sauver = () => {
    try {
      localStorage.setItem(CLE, JSON.stringify(etat));
    } catch {}
    abonnes.forEach((f) => f());
  };
  const ecouter = (calcul, cb) => {
    const f = () => cb(calcul());
    abonnes.add(f);
    f();
    return () => abonnes.delete(f);
  };

  let sessionId = null;
  try {
    sessionId = localStorage.getItem(CLE_SESSION);
  } catch {}

  const session = () => {
    if (!sessionId) return null;
    // Deux admins fictifs : la présidente (désignée ou non) et le secrétariat.
    if (sessionId === 'admin-presidente') {
      const p = etat.responsables?.presidente;
      // Désignée parmi les inscrits : comme dans la vraie app, elle a sa fiche de pèlerine et les droits d'admin.
      const fiche = p?.membreId ? etat.membres.find((x) => x.id === p.membreId) : null;
      if (fiche) return { ...fiche, email: p.email, estAdmin: true, aFiche: true };
      return { id: sessionId, prenom: p?.nom || 'La présidente', nom: '', email: p?.email || 'presidente@exemple.fr', estAdmin: true, roles: [] };
    }
    if (sessionId === 'admin-secretariat') {
      return { id: sessionId, prenom: 'Le secrétariat', nom: '', email: 'secretariat@exemple.fr', estAdmin: true, roles: [] };
    }
    if (sessionId.startsWith('payeur-')) {
      const d = etat.dossiers.find((x) => x.id === sessionId.slice(7));
      return d ? { id: sessionId, payeurSeul: true, prenom: d.payeur.prenom, nom: '', roles: [], estAdmin: false, dossierPayeur: d.id } : null;
    }
    const m = etat.membres.find((x) => x.id === sessionId);
    return m ? { ...m, estAdmin: false, dossierPayeur: dossierPayeDe(m) } : null;
  };
  // Comme le script Google : la personne qui a payé une inscription de plusieurs pèlerins voit tout son dossier.
  const dossierPayeDe = (m) => {
    const d = etat.dossiers.find((x) => x.id === m.dossier);
    return d && d.membres.length > 1 && d.payeur.email === m.email && !['en_attente', 'a_valider'].includes(d.statut) ? d.id : undefined;
  };
  const deMonDossier = (s, m) => !!s?.dossierPayeur && m.dossier === s.dossierPayeur;

  const choisirSession = (id) => {
    sessionId = id;
    try {
      if (id) localStorage.setItem(CLE_SESSION, id);
      else localStorage.removeItem(CLE_SESSION);
    } catch {}
    abonnes.forEach((f) => f());
  };

  // Mêmes règles que firebase/firestore.rules
  const peutVoirMembre = (s, m) => {
    if (!s) return false;
    const d = droits(s);
    if (d.voirTousLesMembres || s.id === m.id || deMonDossier(s, m)) return true;
    const r = s.roles ?? [];
    return (r.includes('chef') || r.includes('securite')) && !!s.chapitre && m.chapitre === s.chapitre;
  };
  const peutVoirPrive = (s, m) => {
    if (!s) return false;
    const d = droits(s);
    if (d.voirSanteDeTous || s.id === m.id || deMonDossier(s, m)) return true;
    return d.voirSanteDeSonChapitre && !!s.chapitre && m.chapitre === s.chapitre;
  };
  const exigerAdmin = () => {
    if (!session()?.estAdmin) throw new Error('Réservé aux administrateurs');
  };
  const aRole = (...r) => {
    const s = session();
    return !!s && (s.estAdmin || r.some((x) => s.roles?.includes(x)));
  };
  const exigerRole = (...r) => {
    if (!aRole(...r)) throw new Error('Réservé à l’équipe concernée.');
  };
  const DROITS_LISTES = {
    fournisseurs: { lire: ['repas'], ecrire: ['repas'] },
    parcours: { lire: ['pelerin', 'logistique', 'chef', 'securite'], ecrire: ['logistique'] },
    traces: { lire: ['pelerin', 'logistique', 'chef', 'securite'], ecrire: ['logistique'] },
    reperes: { lire: ['pelerin', 'logistique', 'chef', 'securite'], ecrire: ['logistique'] },
    positions: { lire: ['logistique'], ecrire: ['chef'] },
    prevoyance: { lire: ['logistique'], ecrire: ['logistique'] },
  };
  const lienDe = (id) => Object.keys(etat.liens).find((k) => etat.liens[k] === id);
  // Comme le script : l'ami qui a invité gagne +1 par personne, une fois l'inscription confirmée.
  const compterInvites = (ref) => {
    const d = etat.dossiers.find((x) => x.id === ref);
    if (!d?.invitePar) return;
    etat.membres = etat.membres.map((m) => (m.id === d.invitePar ? { ...m, amisInscrits: (m.amisInscrits ?? 0) + d.membres.length } : m));
  };
  const regler = (ref, statut, extra = {}) => {
    const d = etat.dossiers.find((x) => x.id === ref);
    etat.dossiers = etat.dossiers.map((x) => (x.id === ref ? { ...x, statut, regleLe: new Date().toISOString(), liensEnvoyes: true, ...extra } : x));
    if (!d.liensEnvoyes) compterInvites(ref);
    etat.membres = etat.membres.map((m) => (d.membres.includes(m.id) ? { ...m, statut: 'inscrit' } : m));
    sauver();
  };
  const etatDossier = (ref) => {
    const d = etat.dossiers.find((x) => x.id === ref);
    if (!d) throw new Error('Inscription introuvable.');
    // En démo, on montre les liens que chacun recevrait par e-mail.
    const liensDemo = ['paye', 'gratuit', 'valide_main'].includes(d.statut)
      ? d.membres.map((id, i) => ({ nom: d.noms[i], url: `${ESPACE_DEMO}#cle=${lienDe(id)}` }))
      : [];
    const inscrits = etat.membres.filter((m) => m.statut === 'inscrit').length;
    return { statut: d.statut, montant: d.montant, noms: d.noms, liensDemo, inscrits };
  };

  return {
    mode: 'demo',
    personas: PERSONAS,

    surSession: (cb) => ecouter(session, cb),
    connexionDemo: (id) => choisirSession(id),
    async connexionLien(cle) {
      const id = etat.liens[cle];
      if (!id) throw new Error('Ce lien n’est plus valable. Demandez-en un nouveau au secrétariat.');
      if (id.dossier) {
        const d = etat.dossiers.find((x) => x.id === id.dossier);
        if (!d) throw new Error('Ce lien n’est plus valable. Demandez-en un nouveau au secrétariat.');
        if (['en_attente', 'a_valider'].includes(d.statut)) throw new Error('Votre espace s’ouvrira dès réception du paiement.');
        const moi = d.membres.find((m) => etat.membres.find((x) => x.id === m)?.email === d.payeur.email);
        return choisirSession(moi ?? `payeur-${d.id}`);
      }
      choisirSession(id);
    },
    async lienEspaceParEmail(email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) throw new Error('Adresse e-mail invalide.');
      await new Promise((r) => setTimeout(r, 300));
      return { envoye: true, demo: true };
    },
    async lienApp() {
      const s = session();
      if (!s?.app) throw new Error('L’application n’est pas ouverte pour vous. Tout est dans votre espace.');
      return `https://app.himmelsweg.fr/?demo#cle=${lienDe(s.id)}`;
    },
    ecouterMonDossier: (ref, cb) =>
      ecouter(() => (session()?.dossierPayeur === ref ? etat.membres.filter((m) => m.dossier === ref) : []), cb),
    async envoyerLienAdmin() {
      return { envoye: true, demo: true };
    },
    async connexionLienAdmin() {
      choisirSession('admin-presidente');
    },
    async deconnexion() {
      choisirSession(null);
    },
    reinitialiser() {
      try {
        localStorage.removeItem(CLE);
      } catch {}
      etat = lireEtat();
      sauver();
    },

    ecouterContenus: (cb) =>
      ecouter(() => (session() ? [...etat.contenus].sort((a, b) => a.ordre - b.ordre) : []), cb),
    async enregistrerContenu(c) {
      exigerAdmin();
      const id = c.id || `c-${Date.now()}`;
      etat.contenus = [...etat.contenus.filter((x) => x.id !== id), { ...c, id }];
      sauver();
      return id;
    },
    async supprimerContenu(id) {
      exigerAdmin();
      etat.contenus = etat.contenus.filter((x) => x.id !== id);
      sauver();
    },

    // Le nom du chef est recopié sur le chapitre (les pèlerins ne lisent pas les fiches des autres).
    ecouterChapitres: (cb) =>
      ecouter(() => {
        if (!session()) return [];
        return etat.chapitres.map((c) => {
          const chef = etat.membres.find((m) => m.chapitre === c.id && m.roles?.includes('chef'));
          return { ...c, chef: chef ? `${chef.prenom} ${chef.nom}` : null };
        });
      }, cb),
    async enregistrerChapitre({ id, ...c }) {
      exigerAdmin();
      const cle = id || `ch-${Date.now().toString(36)}`;
      etat.chapitres = [...etat.chapitres.filter((x) => x.id !== cle), { ...c, id: cle }];
      sauver();
      return cle;
    },
    async supprimerChapitre(id) {
      exigerAdmin();
      etat.membres = etat.membres.map((m) => (m.chapitre === id ? { ...m, chapitre: null, roles: sansRolesDeChapitre(m.roles) } : m));
      etat.chapitres = etat.chapitres.filter((x) => x.id !== id);
      sauver();
    },

    // Questionnaire d'inscription (lisible par tous, même sans connexion)
    ecouterQuestions: (cb) => ecouter(() => etat.questions, cb),
    ecouterConfig: (cb) => ecouter(() => etat.config, cb),
    ecouterEspace: (cb) => ecouter(() => etat.espace ?? {}, cb),
    async enregistrerEspace(c) {
      exigerAdmin();
      etat.espace = c;
      sauver();
    },
    async enregistrerQuestion(q) {
      exigerAdmin();
      etat.questions = [...etat.questions.filter((x) => x.id !== q.id), q];
      sauver();
    },
    async enregistrerQuestions(liste) {
      exigerAdmin();
      const parId = Object.fromEntries(liste.map((q) => [q.id, q]));
      etat.questions = etat.questions.map((q) => parId[q.id] ?? q);
      sauver();
    },
    async supprimerQuestion(id) {
      exigerAdmin();
      etat.questions = etat.questions.filter((x) => x.id !== id || x.systeme);
      sauver();
    },
    async enregistrerConfig(c) {
      exigerAdmin();
      etat.config = c;
      sauver();
    },

    // Inscription publique : même contrôle que le script Google, paiement simulé.
    async inscrire({ personnes, payeur, don, reglement, invite }) {
      await new Promise((r) => setTimeout(r, 400));
      if (!etat.config.ouverte) throw new Error('Les inscriptions sont fermées pour le moment.');
      const cadeaux = {};
      for (const p of personnes) {
        if (!p.cadeau) continue;
        const v = await this.verifierCodeCadeau(p.cadeau);
        if (cadeaux[v.code]) throw new Error('Un même code cadeau ne sert qu’à une seule personne.');
        cadeaux[v.code] = etat.cadeaux.find((x) => x.code === v.code);
        p.cadeau = v.code;
        p.tarif = v.tarif;
      }
      if (reglement !== true) throw new Error('Le règlement doit être accepté.');
      if (personnes.some((p) => Object.keys(erreursPersonne(etat.questions, p, etat.config.tarifs)).length)) {
        throw new Error('Certaines réponses sont incomplètes.');
      }
      const donOk = etat.config.don ? Math.max(0, Math.round(Number(don) || 0)) : 0;
      const total = totalPanier(personnes, etat.config.tarifs, donOk, etat.config.promo);
      const ref = `d-${Date.now().toString(36)}`;
      const ids = [];
      const noms = [];
      personnes.forEach((p, i) => {
        const id = `i-${Date.now().toString(36)}-${i}`;
        const { membre, prive } = versFiche(etat.questions, p.groupe, p.reponses);
        etat.membres.push({
          ...membre,
          id,
          email: membre.email || payeur.email.toLowerCase(),
          chapitre: null,
          roles: ['pelerin'],
          inscritLe: new Date().toISOString().slice(0, 10),
          statut: 'en_attente',
          tarif: p.tarif,
          prix: p.cadeau ? cadeaux[p.cadeau].montant : prixTarif(etat.config.tarifs.find((t) => t.id === p.tarif), etat.config.promo),
          dossier: ref,
          ...(p.cadeau ? { cadeau: p.cadeau } : {}),
          ...(etat.membres.some((m) => m.id === invite) ? { invitePar: invite } : {}),
        });
        etat.prive[id] = prive;
        etat.liens[`demo-${id}`] = id;
        if (p.cadeau) cadeaux[p.cadeau].utilise = { membre: id, dossier: ref, le: new Date().toISOString(), nom: `${membre.prenom} ${membre.nom}` };
        ids.push(id);
        noms.push(`${membre.prenom} ${membre.nom}`);
      });
      etat.dossiers.push({
        id: ref,
        cree: new Date().toISOString(),
        statut: total === 0 ? 'a_valider' : 'en_attente',
        montant: total,
        don: donOk,
        payeur: { ...payeur, email: payeur.email.toLowerCase() },
        membres: ids,
        noms,
        relances: 0,
        liensEnvoyes: false,
        ...(etat.membres.some((m) => m.id === invite) ? { invitePar: invite } : {}),
      });
      const cleEspace = `demo-${ref}`;
      etat.liens[cleEspace] = { dossier: ref };
      sauver();
      if (total === 0 && personnes.every((p) => p.cadeau)) {
        regler(ref, 'paye');
        return { ref, offert: true, cleEspace };
      }
      if (total === 0) return { ref, gratuit: true, aValider: true, cleEspace };
      return { ref, redirectUrl: `/inscription/demo-paiement?demo&ref=${ref}`, cleEspace };
    },
    async etatInscription(ref) {
      return etatDossier(ref);
    },
    async payerInscription(ref) {
      const e = etatDossier(ref);
      return e.statut === 'en_attente' ? { ...e, redirectUrl: `/inscription/demo-paiement?demo&ref=${ref}` } : e;
    },
    async simulerPaiement(ref) {
      if (ref.startsWith('c-')) {
        etat.cadeaux = etat.cadeaux.map((c) => (c.id === ref && c.statut === 'en_attente' ? { ...c, statut: 'paye', payeLe: new Date().toISOString(), carteEnvoyee: true } : c));
        return sauver();
      }
      regler(ref, 'paye');
    },

    // Carte cadeau : mêmes contrôles que le script Google, paiement simulé.
    async offrir({ tarif, pour = {}, de = {}, mot = '', envoi = null }) {
      await new Promise((r) => setTimeout(r, 300));
      if (!etat.config.ouverte) throw new Error('Les inscriptions sont fermées pour le moment.');
      const t = etat.config.tarifs.find((x) => x.id === tarif && x.actif !== false);
      const montant = prixTarif(t, etat.config.promo);
      if (!t || !montant) throw new Error('Choisissez la place à offrir.');
      if (!pour.prenom?.trim() || !['F', 'H'].includes(pour.groupe)) throw new Error('Indiquez le prénom de la personne et le pèlerinage (hommes ou femmes).');
      if (!de.prenom?.trim() || !de.nom?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(de.email?.trim() ?? '')) throw new Error('Indiquez vos prénom, nom et e-mail.');
      if (envoi && !jourCadeauValide(envoi.jour, jourParis(Date.now()))) throw new Error('Choisissez un jour d’envoi à venir, avant le pèlerinage.');
      const ref = `c-${Date.now().toString(36)}`;
      const code = codeCadeauPropre(Math.random().toString(36).slice(2, 6) + Date.now().toString(36).slice(-4));
      etat.cadeaux.push({ id: ref, cree: new Date().toISOString(), statut: 'en_attente', montant, tarif: t.id, tarifNom: t.nom, code, de: { ...de, email: de.email.trim().toLowerCase() }, pour, mot: mot.trim(), envoi: envoi ? { ...envoi, fait: false } : null, carteEnvoyee: false });
      sauver();
      return { ref, redirectUrl: `/offrir/demo-paiement/?demo&ref=${ref}` };
    },
    async etatCadeau(ref) {
      const c = etat.cadeaux.find((x) => x.id === ref);
      if (!c) throw new Error('Carte cadeau introuvable.');
      const { code, de, ...reste } = c;
      return { ...reste, de: { prenom: de.prenom, nom: de.nom }, ...(c.statut !== 'en_attente' ? { code } : {}), utilise: !!c.utilise };
    },
    async payerCadeau(ref) {
      const e = await this.etatCadeau(ref);
      return e.statut === 'en_attente' ? { ...e, redirectUrl: `/offrir/demo-paiement/?demo&ref=${ref}` } : e;
    },
    async verifierCodeCadeau(texte) {
      await new Promise((r) => setTimeout(r, 300));
      const code = codeCadeauPropre(texte);
      const c = code && etat.cadeaux.find((x) => x.code === code && x.statut !== 'annule');
      if (!c) throw new Error('Ce code cadeau n’est pas reconnu. Vérifiez-le (il ressemble à HIMM-7K3Q-M9PX).');
      if (c.statut !== 'paye') throw new Error('Cette carte cadeau n’est pas encore payée. Réessayez dans quelques minutes.');
      if (c.utilise) throw new Error('Ce code cadeau a déjà servi à une inscription.');
      return { code, tarif: c.tarif, tarifNom: c.tarifNom, prenom: c.pour.prenom, groupe: c.pour.groupe, de: c.de.prenom };
    },
    ecouterCadeaux: (cb) => ecouter(() => (session()?.estAdmin ? [...etat.cadeaux].sort((a, b) => b.cree.localeCompare(a.cree)) : []), cb),
    async adminCadeau(ref, op, plus = {}) {
      exigerAdmin();
      const c = etat.cadeaux.find((x) => x.id === ref);
      if (op === 'paye') Object.assign(c, { statut: 'paye', payeLe: new Date().toISOString(), payeA: 'main', carteEnvoyee: true });
      else if (op === 'annuler') {
        if (c.utilise) throw new Error('Ce code a déjà servi à une inscription.');
        c.statut = 'annule';
      }
      sauver();
      return { ok: true, a: op === 'renvoyer' ? (plus.a === 'beneficiaire' ? plus.email || c.envoi?.email : c.de.email) : undefined };
    },

    // Outils des équipes
    ecouterConfigApp: (cb) => ecouter(() => (session() ? etat.configApp : {}), cb),
    async enregistrerConfigApp(c) {
      exigerAdmin();
      etat.configApp = c;
      sauver();
    },
    ecouterRepas: (cb) => ecouter(() => (aRole('repas') ? etat.repas : null), cb),
    async enregistrerRepas(c) {
      exigerRole('repas');
      etat.repas = c;
      sauver();
    },
    ecouterStatsRepas: (cb) =>
      ecouter(() => (aRole('repas', 'logistique') ? { ...compterRegimes(etat.membres, etat.prive), maj: new Date().toISOString() } : null), cb),
    ecouterListe: (nom, cb) => ecouter(() => (aRole(...DROITS_LISTES[nom].lire) ? [...etat.listes[nom]] : []), cb),
    async enregistrerElement(nom, el) {
      exigerRole(...DROITS_LISTES[nom].ecrire);
      const id = el.id || `${nom[0]}-${Date.now().toString(36)}`;
      etat.listes[nom] = [...etat.listes[nom].filter((x) => x.id !== id), { ...el, id }];
      sauver();
      return id;
    },
    async supprimerElement(nom, id) {
      exigerRole(...DROITS_LISTES[nom].ecrire);
      etat.listes[nom] = etat.listes[nom].filter((x) => x.id !== id);
      sauver();
    },
    // Photos : en démo, la « photo en grand » est la vignette (rien ne part dans un Drive).
    async envoyerPhoto(p) {
      const s = session();
      if (!s) throw new Error('Session expirée.');
      await new Promise((ok) => setTimeout(ok, 300));
      if (etat.photos.some((x) => x.id === p.id)) return;
      etat.photos = [
        ...etat.photos,
        { id: p.id, auteur: s.id, nom: `${s.prenom} ${s.nom}`.trim(), chapitre: s.chapitre ?? null, statut: 'a_trier', vignette: p.vignette, largeur: p.largeur, hauteur: p.hauteur, prise: p.prise, le: new Date().toISOString() },
      ];
      sauver();
    },
    async trierPhoto(id, statut) {
      exigerAdmin();
      etat.photos = etat.photos.map((x) => (x.id === id ? { ...x, statut, trieeLe: new Date().toISOString() } : x));
      sauver();
    },
    async supprimerPhoto(id) {
      const s = session();
      const p = etat.photos.find((x) => x.id === id);
      if (p && !s?.estAdmin && !(p.auteur === s?.id && p.statut === 'a_trier')) throw new Error('Vous ne pouvez plus retirer cette photo.');
      etat.photos = etat.photos.filter((x) => x.id !== id);
      sauver();
    },
    // Questionnaire de fin
    ecouterConfigBilan: (cb) => ecouter(() => (session() ? etat.configBilan : {}), cb),
    async enregistrerConfigBilan(c) {
      exigerAdmin();
      etat.configBilan = { ...etat.configBilan, ...c };
      sauver();
    },
    ecouterMonBilan: (cb) => ecouter(() => !!session() && etat.bilanFait.some((f) => f.id === session().id), cb),
    async envoyerBilan(r) {
      const s = session();
      if (!s || s.estAdmin) throw new Error('Réservé aux pèlerins.');
      if (etat.bilanFait.some((f) => f.id === s.id)) throw new Error('Vous avez déjà répondu.');
      etat.bilan.push({ ...r, id: r.anonyme ? `b-${Date.now().toString(36)}` : s.id });
      etat.bilanFait.push({ id: s.id, jour: r.jour });
      sauver();
    },
    ecouterRecommandations: (cb) => ecouter(() => (session()?.estAdmin ? [...(etat.recommandations ?? [])] : []), cb),
    async supprimerRecommandation(id) {
      exigerAdmin();
      etat.recommandations = (etat.recommandations ?? []).filter((r) => r.id !== id);
      sauver();
    },
    ecouterBilans: (cb) => ecouter(() => (session()?.estAdmin ? [...etat.bilan] : []), cb),
    ecouterBilansFaits: (cb) => ecouter(() => (session()?.estAdmin ? [...etat.bilanFait] : []), cb),
    async retenirTemoignage(id, retenu) {
      exigerAdmin();
      etat.bilan = etat.bilan.map((b) => (b.id === id ? { ...b, retenu } : b));
      sauver();
    },
    ecouterPhotos: (quoi, n, cb) =>
      ecouter(() => {
        const s = session();
        if (!s) return [];
        const l =
          quoi === 'miennes'
            ? etat.photos.filter((p) => p.auteur === s.id)
            : quoi === 'galerie'
              ? etat.photos.filter((p) => p.statut === 'publiee')
              : s.estAdmin
                ? etat.photos.filter((p) => p.statut === 'a_trier')
                : [];
        return [...l].sort((a, b) => a.id.localeCompare(b.id)).slice(0, n);
      }, cb),
    ecouterFil: (equipe, cb) =>
      ecouter(() => {
        const s = session();
        const ok = s && (s.estAdmin || (equipe !== 'admins' && s.roles?.includes(equipe)));
        return ok ? [...etat.fils[equipe]].sort((a, b) => a.le.localeCompare(b.le)) : [];
      }, cb),
    async ecrireFil(equipe, texte) {
      const s = session();
      if (!s || !(s.estAdmin || (equipe !== 'admins' && s.roles?.includes(equipe)))) throw new Error('Non autorisé');
      etat.fils[equipe] = [...etat.fils[equipe], { id: `x-${Date.now()}`, auteur: s.id, nom: `${s.prenom} ${s.nom}`.trim(), texte, le: new Date().toISOString() }];
      sauver();
    },
    async lancerAlerte({ message, position }) {
      exigerRole('securite');
      const s = session();
      const chapitre = etat.chapitres.find((c) => c.id === s.chapitre)?.nom ?? '';
      const alerte = { id: `al-${Date.now()}`, auteur: s.id, nom: `${s.prenom} ${s.nom}`.trim(), chapitre, message, position, le: new Date().toISOString(), traitee: false };
      etat.alertes = [alerte, ...etat.alertes];
      sauver();
      const prevenus = etat.membres.filter((m) => m.roles?.includes('logistique')).length;
      return { texte: texteAlerte(alerte), prevenus };
    },
    ecouterAlertes: (cb) =>
      ecouter(() => {
        const s = session();
        if (!s) return [];
        return aRole('logistique') ? [...etat.alertes] : etat.alertes.filter((a) => a.auteur === s.id);
      }, cb),
    async traiterAlerte(id) {
      exigerRole('logistique');
      etat.alertes = etat.alertes.map((a) => (a.id === id ? { ...a, traitee: true } : a));
      sauver();
    },
    async nommerAdjoint(id, oui) {
      const s = session();
      const m = etat.membres.find((x) => x.id === id);
      if (!s?.roles?.includes('chef') || !s.chapitre || m?.chapitre !== s.chapitre) throw new Error('Réservé au chef de ce chapitre.');
      const roles = new Set(m.roles ?? []);
      oui ? roles.add('securite') : roles.delete('securite');
      etat.membres = etat.membres.map((x) => (x.id === id ? { ...x, roles: [...roles] } : x));
      sauver();
    },
    notifications: 'demo',
    async activerNotifications() {
      return 'Notifications activées (démo).';
    },
    // Site : en démo, on part des vrais textes du site et rien ne part sur GitHub.
    async siteLire() {
      exigerAdmin();
      return (await import('./site-demo.js')).lireDemo();
    },
    async siteEcrire(chemin, contenu) {
      exigerAdmin();
      return (await import('./site-demo.js')).ecrireDemo(chemin, contenu);
    },
    async sitePhoto(chemin) {
      exigerAdmin();
      return (await import('./site-demo.js')).photoDemo(chemin);
    },
    async siteSupprimer(chemin) {
      exigerAdmin();
      return (await import('./site-demo.js')).supprimerDemo(chemin);
    },
    async envoyerNotification({ cible, valeur, titre, texte, modele }) {
      exigerAdmin();
      const n = etat.membres.filter(
        (m) => m.statut !== 'en_attente' && (cible === 'tous' || (cible === 'chapitre' && m.chapitre === valeur) || (cible === 'role' && (m.roles?.includes(valeur) || (valeur === 'chorale' && estChoriste(m))))),
      ).length;
      // Démo : la bannière s'affiche sur cet écran, comme chez les pèlerins qui ont l'app ouverte.
      dispatchEvent(new CustomEvent('himmelsweg-notification', { detail: { modele, titre: personnaliser(titre, 'Anne'), texte: personnaliser(texte, 'Anne') } }));
      return { envoyes: cible === 'moi' ? 1 : n, demo: true };
    },
    // E-mail groupé : en démo, rien ne part ; l'envoi apparaît dans le suivi comme s'il était parti.
    async envoyerEmail({ cible, valeur, sujet, texte, signature, nomCible }) {
      exigerAdmin();
      const d = destinatairesEmail(etat.membres, etat.dossiers, cible, valeur);
      if (!d.groupes.length) throw new Error('Personne à qui envoyer.');
      const r = { id: `e-${Date.now().toString(36)}`, sujet, texte, signature, cible, valeur, nomCible, par: session()?.email ?? 'demo', le: new Date().toISOString(), total: d.groupes.length, personnes: d.personnes, sansAdresse: d.sansAdresse, envoyes: d.groupes.length, echecs: [], restants: [], fini: new Date().toISOString() };
      etat.emailsGroupes = [r, ...(etat.emailsGroupes ?? [])];
      sauver();
      return { ...r, restants: 0, echecs: 0, demo: true };
    },
    async essaiEmail() {
      exigerAdmin();
      return { envoye: true, a: session()?.email ?? 'vous', demo: true };
    },
    ecouterEmailsGroupes: (cb) => ecouter(() => (session()?.estAdmin ? [...(etat.emailsGroupes ?? [])] : []), cb),
    ecouterProgrammees: (cb) => ecouter(() => (session()?.estAdmin ? [...etat.programmees] : []), cb),
    async programmerNotification(n) {
      exigerAdmin();
      etat.programmees.push({ ...n, id: `p-${Date.now().toString(36)}`, par: 'demo', cree: new Date().toISOString() });
      sauver();
    },
    async annulerProgrammee(id) {
      exigerAdmin();
      etat.programmees = etat.programmees.filter((p) => p.id !== id);
      sauver();
    },
    // Présidente et aumônier, administrateurs et invitations (mêmes règles que la vraie base).
    ecouterResponsables: (cb) => ecouter(() => (session() ? { ...(etat.responsables ?? {}) } : {}), cb),
    async designerResponsable(quoi, personne) {
      exigerAdmin();
      const avant = etat.responsables ?? {};
      if (!peutChangerResponsables(avant, session().email)) throw new Error('Seules la présidente et l’aumônier peuvent changer ce réglage.');
      const apres = { ...avant, [quoi]: personne ?? null };
      etat.responsables = { ...apres, emails: emailsResponsables(apres), maj: new Date().toISOString() };
      const ancien = avant[quoi]?.email?.toLowerCase();
      const nouveau = personne?.email?.toLowerCase();
      etat.admins = (etat.admins ?? []).map((a) => (a.id === ancien && ancien !== nouveau ? { ...a, responsable: null } : a));
      if (nouveau) {
        const a = { id: nouveau, nom: personne.nom ?? '', responsable: quoi, par: session().email, le: new Date().toISOString() };
        etat.admins = [...etat.admins.filter((x) => x.id !== nouveau), a];
      }
      sauver();
    },
    ecouterAdmins: (cb) => ecouter(() => (session()?.estAdmin ? [...(etat.admins ?? [])] : []), cb),
    async ajouterAdmin({ email, nom }) {
      exigerAdmin();
      const id = email.trim().toLowerCase();
      if ((etat.admins ?? []).some((a) => a.id === id)) return false;
      etat.admins = [...(etat.admins ?? []), { id, nom: nom ?? '', par: session().email, le: new Date().toISOString() }];
      sauver();
      return true;
    },
    async retirerAdmin(email) {
      exigerAdmin();
      const id = email.toLowerCase();
      if (emailsResponsables(etat.responsables).includes(id)) throw new Error('Changez d’abord la présidente ou l’aumônier.');
      if (id === session().email) throw new Error('Vous ne pouvez pas vous retirer vous-même.');
      etat.admins = etat.admins.filter((a) => a.id !== id);
      sauver();
    },
    ecouterInvitations: (cb) => ecouter(() => (session()?.estAdmin ? [...(etat.invitations ?? [])].sort((a, b) => b.le.localeCompare(a.le)) : []), cb),
    async enregistrerInvitation(inv) {
      exigerAdmin();
      const id = `i-${Date.now().toString(36)}`;
      etat.invitations = [...(etat.invitations ?? []), { ...inv, id, par: session().email, le: new Date().toISOString() }];
      sauver();
      return id;
    },
    async modifierInvitation(id, champs) {
      exigerAdmin();
      etat.invitations = etat.invitations.map((i) => (i.id === id ? { ...i, ...champs } : i));
      sauver();
    },
    async envoyerEmailInvitation() {
      exigerAdmin();
      return { envoye: true, demo: true };
    },
    async supprimerMembre(id) {
      exigerAdmin();
      etat.membres = etat.membres.filter((m) => m.id !== id);
      delete etat.prive[id];
      Object.keys(etat.liens).forEach((k) => etat.liens[k] === id && delete etat.liens[k]);
      etat.dossiers = etat.dossiers.map((d) => (d.membres.includes(id) ? { ...d, membres: d.membres.filter((x) => x !== id) } : d));
      sauver();
    },
    async annulerDossier(ref) {
      exigerAdmin();
      const d = etat.dossiers.find((x) => x.id === ref);
      for (const id of d?.membres ?? []) await this.supprimerMembre(id);
      etat.dossiers = etat.dossiers.map((x) => (x.id === ref ? { ...x, statut: 'annule' } : x));
      sauver();
    },

    ecouterDossiers: (cb) => ecouter(() => (session()?.estAdmin ? [...etat.dossiers] : []), cb),
    async validerDossier(ref, mode) {
      exigerAdmin();
      regler(ref, 'valide_main', { mode });
    },

    ecouterMembres: (cb) =>
      ecouter(() => {
        const s = session();
        return etat.membres.filter((m) => peutVoirMembre(s, m));
      }, cb),
    ecouterPrive: (id, cb) =>
      ecouter(() => {
        const s = session();
        const m = etat.membres.find((x) => x.id === id);
        if (!m || !peutVoirPrive(s, m)) return { refuse: true };
        return etat.prive[id] ?? {};
      }, cb),

    async ajouterMembre(champs, prive) {
      exigerAdmin();
      const id = `m-${Date.now()}`;
      etat.membres = [...etat.membres, { roles: ['pelerin'], statut: 'inscrit', ...champs, id, inscritLe: new Date().toISOString().slice(0, 10) }];
      etat.prive = { ...etat.prive, [id]: prive ?? {} };
      sauver();
      return id;
    },
    async modifierMembre(id, champs) {
      exigerAdmin();
      etat.membres = etat.membres.map((m) => (m.id === id ? { ...m, ...champs } : m));
      sauver();
    },
    async modifierMesReponses(id, champs, prive) {
      const s = session();
      if (s?.id !== id && !s?.estAdmin && !deMonDossier(s, etat.membres.find((m) => m.id === id) ?? {})) throw new Error('Non autorisé');
      etat.membres = etat.membres.map((m) => (m.id === id ? { ...m, ...champs } : m));
      etat.prive = { ...etat.prive, [id]: prive };
      sauver();
    },
    async modifierPrive(id, champs) {
      exigerAdmin();
      etat.prive = { ...etat.prive, [id]: { ...etat.prive[id], ...champs } };
      sauver();
    },
    async lienPersonnel(id, { nouveau = false } = {}) {
      exigerAdmin();
      let cle = lienDe(id);
      if (!cle || nouveau) {
        if (cle) delete etat.liens[cle];
        cle = `demo-${id}-${Math.random().toString(36).slice(2, 8)}`;
        etat.liens = { ...etat.liens, [cle]: id };
        sauver();
      }
      return `${location.origin}/?demo#cle=${cle}`;
    },
  };
}
