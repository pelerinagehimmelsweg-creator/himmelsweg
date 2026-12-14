// E-mail groupé des admins : destinataires et contenu (mêmes règles que le script Google). Lancer : node --test tests/emails.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocsEmail, bonjourEmail, destinatairesEmail, libellesBoutons } from '../src/donnees/emails.js';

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
