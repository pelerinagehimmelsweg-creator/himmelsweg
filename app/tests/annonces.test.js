// Annonces programmées. Lancer : node --test tests/annonces.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { periode } from '../src/donnees/annonces.js';

test('période et état d\u2019une annonce, à l\u2019heure de Paris', () => {
  const midi = new Date('2027-01-20T11:00:00Z');
  assert.match(periode('2027-01-15', '2027-01-31', midi), /^du 15 janv\. 2027 au 31 janv\. 2027 · en cours$/);
  assert.match(periode('2027-02-01', '2027-02-10', midi), /à venir$/);
  assert.match(periode('2027-01-01', '2027-01-19', midi), /terminée$/);
  // 23 h 30 UTC le 31 = 0 h 30 le 1er février à Paris : l'annonce est terminée.
  assert.match(periode('2027-01-15', '2027-01-31', new Date('2027-01-31T23:30:00Z')), /terminée$/);
  assert.equal(periode('2027-01-31', '2027-01-15', midi), 'la date de fin est avant la date de début');
});
