// Réglages de l'espace pèlerin. Lancer : node --test tests/espace.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SECTIONS_ESPACE, espaceAEnregistrer, espaceComplet } from '../src/donnees/espace.js';

test('sans réglage : textes, titres et ordre d’origine, tout est affiché', () => {
  const r = espaceComplet(undefined);
  assert.deepEqual(r.sections.map((s) => s.id), SECTIONS_ESPACE.map((s) => s.id));
  assert.ok(r.sections.every((s) => s.visible));
  assert.equal(r.surtitre, 'Mon espace pèlerin');
  assert.equal(r.sections.find((s) => s.id === 'soutenir').donTitre, 'Faire un don');
});

test('ordre, sections masquées et textes réglés ; une section inconnue est ignorée, une nouvelle vient à la fin', () => {
  const r = espaceComplet({
    bonjour: 'Bienvenue',
    sections: [{ id: 'inviter', titre: 'Invitez vos amis', menu: '' }, { id: 'inconnue' }, { id: 'fiche', visible: false }],
  });
  assert.deepEqual(r.sections.slice(0, 2).map((s) => s.id), ['inviter', 'fiche']);
  assert.equal(r.sections.length, SECTIONS_ESPACE.length);
  assert.equal(r.bonjour, 'Bienvenue');
  assert.equal(r.sections[0].titre, 'Invitez vos amis');
  assert.equal(r.sections[0].menu, '', 'un nom de sommaire vidé reste vide');
  assert.equal(r.sections[1].visible, false);
});

test('un titre vidé reprend le titre d’origine', () => {
  const r = espaceComplet({ sections: [{ id: 'infos', titre: '  ' }] });
  assert.equal(r.sections.find((s) => s.id === 'infos').titre, 'Infos pratiques');
});

test('on n’enregistre que ce qui change, et l’aller-retour garde tout', () => {
  const origine = espaceAEnregistrer(espaceComplet({}));
  assert.deepEqual(Object.keys(origine), ['sections']);
  assert.ok(origine.sections.every((s) => Object.keys(s).length === 1));
  const r = espaceComplet({});
  r.sections.reverse();
  r.sections[0] = { ...r.sections[0], visible: false, intro: 'Bonjour' };
  r.pied = 'Merci';
  const aller = espaceAEnregistrer(r);
  assert.equal(aller.pied, 'Merci');
  assert.deepEqual(espaceComplet(aller), r);
});
