// E-mail groupé des admins : destinataires et contenu (mêmes règles que le script Google). Lancer : node --test tests/emails.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyserAdresses, blocsEmail, bonjourEmail, boutonsChoisis, boutonsCommuns, destinatairesEmail, libellesBoutons, prenomsEmail } from '../src/donnees/emails.js';

const MEMBRES = [
  { id: 'marie', prenom: 'Marie', email: 'Famille@Exemple.fr', chapitre: 'A', roles: ['pelerin'], statut: 'inscrit' },
  { id: 'paul', prenom: 'Paul', email: 'famille@exemple.fr', chapitre: 'B', roles: ['pelerin', 'repas'], statut: 'inscrit' },
  { id: 'jean', prenom: 'Jean', email: 'jean@exemple.fr', chapitre: 'A', roles: ['pelerin'], statut: 'inscrit', reponses: { chorale: 'Oui' } },
  { id: 'zoe', prenom: 'Zoé', email: 'zoe@exemple.fr', chapitre: 'A', roles: ['pelerin'], statut: 'en_attente' },
  { id: 'luc', prenom: 'Luc', email: 'luc@exemple.fr', chapitre: 'A', roles: ['pelerin'], statut: 'annule' },
  { id: 'sans', prenom: 'Léa', email: '', chapitre: 'A', roles: ['pelerin'], statut: 'inscrit' },
];
const DOSSIERS = [
  { id: 'd1', statut: 'en_attente', payeur: { prenom: 'Hélène', email: 'helene@exemple.fr' }, noms: ['Zoé Ott'] },
  { id: 'd2', statut: 'en_attente', payeur: { prenom: 'Hélène', email: 'Helene@exemple.fr' }, noms: ['Max Ott'] },
  { id: 'd3', statut: 'paye', payeur: { prenom: 'Jean', email: 'jean@exemple.fr' }, noms: ['Jean Roth'] },
  { id: 'd4', statut: 'a_valider', payeur: { prenom: 'Odile', email: 'odile@exemple.fr' }, noms: ['Sœur Odile'] },
];

test('une adresse = un e-mail, sans les inscriptions en attente ni annulées', () => {
  const d = destinatairesEmail(MEMBRES, DOSSIERS, 'tous');
  assert.deepEqual(d.groupes.map((g) => g.email), ['famille@exemple.fr', 'jean@exemple.fr']);
  assert.deepEqual(d.groupes[0].prenoms, ['Marie', 'Paul']);
  assert.equal(d.personnes, 4);
  assert.equal(d.sansAdresse, 1);
});

test('chapitre, équipe, chorale', () => {
  assert.deepEqual(destinatairesEmail(MEMBRES, [], 'chapitre', 'A').groupes.map((g) => g.prenoms.join()), ['Marie', 'Jean']);
  assert.deepEqual(destinatairesEmail(MEMBRES, [], 'role', 'repas').groupes.map((g) => g.prenoms.join()), ['Paul']);
  assert.deepEqual(destinatairesEmail(MEMBRES, [], 'role', 'chorale').groupes.map((g) => g.email), ['jean@exemple.fr']);
  assert.equal(destinatairesEmail(MEMBRES, [], 'chapitre', '').groupes.length, 0);
  assert.equal(destinatairesEmail(MEMBRES, [], 'n-importe').groupes.length, 0);
});

test('non payés : la personne qui a inscrit, un bouton par inscription à payer', () => {
  const d = destinatairesEmail(MEMBRES, DOSSIERS, 'non_payes');
  assert.deepEqual(d.groupes.map((g) => g.email), ['helene@exemple.fr']);
  assert.deepEqual(libellesBoutons(d.groupes[0], 'non_payes'), ['Payer l’inscription de Zoé Ott', 'Payer l’inscription de Max Ott']);
});

test('bonjour avec les prénoms, un bouton par personne, signature', () => {
  assert.equal(bonjourEmail([]), 'Bonjour,');
  assert.equal(bonjourEmail(['Marie']), 'Bonjour Marie,');
  assert.equal(bonjourEmail(['Marie', 'Paul']), 'Bonjour Marie et Paul,');
  assert.equal(bonjourEmail(['Marie', 'Paul', 'Jean']), 'Bonjour Marie, Paul et Jean,');
  const [famille, jean] = destinatairesEmail(MEMBRES, [], 'tous').groupes;
  assert.deepEqual(libellesBoutons(famille, 'tous'), ['Espace de Marie', 'Espace de Paul']);
  assert.deepEqual(libellesBoutons(jean, 'tous'), ['Ouvrir mon espace']);
  const blocs = blocsEmail(['Marie'], 'Premier.\n\n\nDeuxième\nligne.', '', [{ libelle: 'Ouvrir mon espace', url: 'u' }]);
  assert.deepEqual(blocs.map((b) => b.type), ['texte', 'texte', 'texte', 'bouton', 'signature']);
  assert.equal(blocs[2].texte, 'Deuxième\nligne.');
  assert.equal(blocs.at(-1).texte, 'Le secrétariat du pèlerinage Himmelsweg');
});

test('liste d’adresses collée : noms, numéros et doublons enlevés', () => {
  const { adresses, refusees } = analyserAdresses('1. Anne Martin <Anne@Exemple.fr>,\n2. "paul@exemple.fr" <paul@exemple.fr>,\n3. anne@exemple.fr,\n4. pas une adresse@,\nMartin, Jean <jean@exemple.fr>; zoe@exemple.fr');
  assert.deepEqual(adresses, ['anne@exemple.fr', 'paul@exemple.fr', 'jean@exemple.fr', 'zoe@exemple.fr']);
  assert.deepEqual(refusees, ['4. pas une adresse@']);
});

test('liste d’adresses : ceux qui sont déjà inscrits ne reçoivent rien, un bouton pour s’inscrire, pas de bonjour', () => {
  const d = destinatairesEmail(MEMBRES, DOSSIERS, 'adresses', ['jean@exemple.fr', 'famille@exemple.fr', 'odile@exemple.fr', 'luc@exemple.fr', 'nouvelle@exemple.fr']);
  assert.deepEqual(d.groupes.map((g) => g.email), ['luc@exemple.fr', 'nouvelle@exemple.fr']);
  assert.equal(d.dejaInscrits, 3);
  assert.deepEqual(libellesBoutons(d.groupes[0], 'adresses'), []);
  assert.equal(prenomsEmail(d.groupes[0], 'adresses'), null);
  const blocs = blocsEmail(null, 'Chères pèlerines,\n\nÀ bientôt.', 'Sarah', [{ libelle: 'Je m’inscris', url: 'u' }]);
  assert.deepEqual(blocs.map((b) => b.texte), ['Chères pèlerines,', 'À bientôt.', 'Je m’inscris', 'Sarah']);
});

test('boutons cochés : par défaut, nettoyés, dans l’ordre, liens don/boutique du réglage', () => {
  assert.deepEqual(boutonsChoisis('tous', undefined), ['perso']);
  assert.deepEqual(boutonsChoisis('adresses', undefined), ['inscrire']);
  assert.deepEqual(boutonsChoisis('adresses', ['perso', 'don', 'inviter', 'pirate', 'inscrire']), ['inscrire', 'inviter', 'don']);
  assert.deepEqual(boutonsChoisis('tous', []), []);
  const b = boutonsCommuns(['perso', 'inviter', 'don'], { don: 'https://exemple.fr/don', boutique: 'javascript:alert(1)' });
  assert.deepEqual(b, [
    { libelle: 'Inviter des amis', url: 'https://himmelsweg.fr/inviter/' },
    { libelle: 'Faire un don', url: 'https://exemple.fr/don' },
  ]);
  assert.equal(boutonsCommuns(['boutique'], { boutique: 'javascript:alert(1)' })[0].url.startsWith('https://www.helloasso.com/'), true);
});

test('bonjour avec le prénom : ajouté par défaut, enlevé si décoché', () => {
  const g = { prenoms: ['Marie'] };
  assert.deepEqual(prenomsEmail(g, 'tous', undefined), ['Marie']);
  assert.deepEqual(prenomsEmail(g, 'tous', true), ['Marie']);
  assert.equal(prenomsEmail(g, 'tous', false), null);
  assert.equal(prenomsEmail(g, 'adresses', true), null);
});
