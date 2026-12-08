// Liens dans l'éditeur du site. Lancer : node --test tests/liens-site.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normaliserAdresse, problemesDocument, verifierAdresse, verifierLiens } from '../src/donnees/liens-site.js';

const pages = ['/programme/', '/don/', '/contact/'];

test('un lien bien écrit ne signale rien', () => {
  assert.deepEqual(verifierLiens('Voir [le programme](/programme/) et [la paroisse](https://www.croix-glorieuse.org/).', pages), []);
  assert.deepEqual(verifierLiens('Écrire à [nous](mailto:secretariat@himmelsweg.fr) ou [accueil](/).', pages), []);
});

test('le lien de ce matin : [texte].(adresse) est repéré et corrigé', () => {
  const t = 'organisé par la [Paroisse personnelle La Croix glorieuse].(https://www.croix-glorieuse.org/)';
  const [p, ...reste] = verifierLiens(t, pages);
  assert.equal(reste.length, 0);
  assert.match(p.message, /mal écrit/);
  assert.equal(t.replace(p.avant, p.apres), 'organisé par la [Paroisse personnelle La Croix glorieuse](https://www.croix-glorieuse.org/).');
});

test('espace entre ] et ( : corrigé', () => {
  const [p] = verifierLiens('[Don] (/don/)', pages);
  assert.equal(p.apres, '[Don](/don/)');
});

test('adresse sans https://, page sans barres, e-mail seul', () => {
  const t = '[paroisse](croix-glorieuse.org) [prog](programme) [mail](secretariat@himmelsweg.fr)';
  const ps = verifierLiens(t, pages);
  assert.deepEqual(ps.map((p) => p.apres), ['[paroisse](https://croix-glorieuse.org)', '[prog](/programme/)', '[mail](mailto:secretariat@himmelsweg.fr)']);
});

test('crochets sans adresse, parenthèse non fermée, page absente', () => {
  assert.match(verifierLiens('Voir [le programme] ici.', pages)[0].message, /crochets/);
  assert.match(verifierLiens('Voir [le programme](/programme/ ici.', pages)[0].message, /pas fermé/);
  assert.match(verifierLiens('[Boutique](/boutique/)', pages)[0].message, /n'existe pas/);
  assert.deepEqual(verifierLiens('[Lettre](/lettre/) [ancre](/programme/#samedi)', pages), []);
});

test('normaliserAdresse', () => {
  assert.equal(normaliserAdresse(' /don '), '/don/');
  assert.equal(normaliserAdresse('www.instagram.com/himmelsweg__/'), 'https://www.instagram.com/himmelsweg__/');
  assert.equal(normaliserAdresse('https://x.fr'), 'https://x.fr');
  assert.equal(normaliserAdresse('06 12 34 56 78'), 'tel:0612345678');
});

test('champs d’adresse et document entier', () => {
  assert.equal(verifierAdresse('/boutique', pages)[0].corrige, '/boutique/');
  const champs = [
    { name: 'body', label: 'Texte', type: 'rich-text' },
    { name: 'bouton', label: 'Bouton', type: 'object', fields: [{ name: 'lien', label: 'Lien', type: 'string' }] },
    { name: 'formulaire_google', label: 'Script', type: 'string' },
  ];
  const ps = problemesDocument(champs, { bouton: { lien: 'don' }, formulaire_google: 'script.google.com/x' }, '[a].(/don/)', pages);
  assert.equal(ps.length, 2);
  assert.match(ps[0], /^Texte : /);
  assert.match(ps[1], /^Bouton, Lien : /);
});

