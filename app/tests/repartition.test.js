// Répartition automatique en chapitres, par tranche d'âge. Lancer : node --test tests/repartition.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repartitionParAge, trancheAges } from '../src/donnees/repartition.js';

const ne = (annee) => `${annee}-01-01`;
const p = (id, annee, chapitre = null) => ({ id, prenom: id, nom: 'X', groupe: 'F', dateNaissance: annee ? ne(annee) : undefined, chapitre });
const ch = (id, nom) => ({ id, nom, groupe: 'F' });

test('chapitres vides : tranches d’âge consécutives, tailles égales à un près', () => {
  const membres = [2009, 1960, 1990, 2008, 1975, 1985, 1955, 2000, 1999, 1970].map((a, i) => p('p' + i, a));
  const r = repartitionParAge([ch('b', 'Sainte-Odile'), ch('a', 'Notre-Dame'), ch('c', 'Saint-Joseph')], membres);
  assert.deepEqual(r.map((x) => x.chapitre.nom), ['Notre-Dame', 'Saint-Joseph', 'Sainte-Odile']);
  assert.deepEqual(r.map((x) => x.ajouts.length), [4, 3, 3]);
  const annees = r.map((x) => x.ajouts.map((m) => Number(m.dateNaissance.slice(0, 4))));
  // Les plus jeunes (nés le plus tard) dans le premier, les plus âgés dans le dernier.
  assert.deepEqual(annees[0], [2009, 2008, 2000, 1999]);
  assert.deepEqual(annees[2], [1970, 1960, 1955]);
  assert.equal(trancheAges(r[0].ajouts), '18 à 28 ans');
  assert.equal(trancheAges([p('q', null)]), '');
});

test('déjà placés : personne ne bouge, on complète d’abord les chapitres les moins remplis', () => {
  const membres = [p('vieux', 1950, 'a'), p('v2', 1952, 'a'), p('v3', 1951, 'a'), p('j1', 2005, 'b'), ...[2006, 2004, 1949, 1953, 1980].map((a, i) => p('n' + i, a))];
  const r = repartitionParAge([ch('a', 'A'), ch('b', 'B')], membres);
  // Ordre par âge moyen : B (jeunes) puis A (âgés). 9 personnes : 5 et 4.
  assert.deepEqual(r.map((x) => x.chapitre.id), ['b', 'a']);
  assert.deepEqual(r.map((x) => x.total), [5, 4]);
  assert.deepEqual(r[0].ajouts.map((m) => m.id), ['n0', 'n1', 'n4', 'n3']);
  assert.deepEqual(r[1].ajouts.map((m) => m.id), ['n2']);
  // Aucun pèlerin déjà placé n'apparaît dans les ajouts.
  assert.ok(r.every((x) => x.ajouts.every((m) => !m.chapitre)));
});

test('chapitre déjà trop rempli et âges inconnus : tout le monde est placé, aucun doublon', () => {
  const membres = [p('a1', 1980, 'a'), p('a2', 1981, 'a'), p('a3', 1982, 'a'), p('a4', 1983, 'a'), p('x', null), p('y', 1990), p('z', 2001)];
  const r = repartitionParAge([ch('a', 'A'), ch('b', 'B'), ch('c', 'C')], membres);
  const ajoutes = r.flatMap((x) => x.ajouts.map((m) => m.id)).sort();
  assert.deepEqual(ajoutes, ['x', 'y', 'z']);
  assert.equal(r.find((x) => x.chapitre.id === 'a').ajouts.length, 0);
});

test('aucun chapitre : rien à proposer', () => {
  assert.deepEqual(repartitionParAge([], [p('x', 1990)]), []);
});
