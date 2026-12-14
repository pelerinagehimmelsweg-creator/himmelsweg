// Répartition automatique des pèlerins sans chapitre, par tranche d'âge (choix du 14/12/2026) :
// les plus jeunes ensemble, les plus âgés ensemble, en chapitres de taille égale.
// Les pèlerins déjà placés ne bougent pas ; on ne fait que compléter.
import { age } from './modele.js';

const ageDe = (m) => age(m?.dateNaissance);
const moyenne = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

/**
 * chapitres : ceux d'un seul groupe (H ou F) ; membres : tous les pèlerins de ce groupe.
 * Rend [{ chapitre, ajouts: [membre…] }] dans l'ordre des âges, plus jeunes d'abord.
 */
export function repartitionParAge(chapitres, membres) {
  if (!chapitres.length) return [];
  const ids = new Set(chapitres.map((c) => c.id));
  const places = (c) => membres.filter((m) => m.chapitre === c.id);
  const libres = membres.filter((m) => !m.chapitre || !ids.has(m.chapitre));
  // Âge inconnu : rangé au milieu, pour ne fausser aucune tranche.
  const ages = libres.map(ageDe).filter((x) => x !== null).sort((a, b) => a - b);
  const milieu = ages.length ? ages[Math.floor(ages.length / 2)] : 40;
  const cle = (m) => ageDe(m) ?? milieu;
  const tries = [...libres].sort((a, b) => cle(a) - cle(b) || `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));

  // Chapitres rangés par âge moyen de ceux qui y sont déjà (les plus jeunes d'abord) ;
  // les chapitres encore vides suivent, par ordre alphabétique.
  const parNom = [...chapitres].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const pleins = parNom.filter((c) => places(c).length).sort((a, b) => moyenne(places(a).map(cle)) - moyenne(places(b).map(cle)));
  const ordre = [...pleins, ...parNom.filter((c) => !places(c).length)];

  // Taille cible : même nombre pour tous (à un près), sans jamais retirer personne.
  const total = membres.length;
  const n = chapitres.length;
  const cibles = ordre.map((c, i) => Math.floor(total / n) + (i < total % n ? 1 : 0));
  const manque = ordre.map((c, i) => Math.max(0, cibles[i] - places(c).length));
  // Si des chapitres sont déjà trop remplis, les places manquent : on complète un par un les plus petits.
  let reste = tries.length - manque.reduce((s, x) => s + x, 0);
  while (reste > 0) {
    let k = 0;
    ordre.forEach((c, i) => {
      if (places(c).length + manque[i] < places(ordre[k]).length + manque[k]) k = i;
    });
    manque[k]++;
    reste--;
  }
  while (reste < 0) {
    let k = manque.findIndex((x) => x > 0);
    ordre.forEach((c, i) => {
      if (manque[i] > 0 && places(c).length + manque[i] > places(ordre[k]).length + manque[k]) k = i;
    });
    manque[k]--;
    reste++;
  }
  let i = 0;
  return ordre.map((c, j) => {
    const ajouts = tries.slice(i, i + manque[j]);
    i += manque[j];
    return { chapitre: c, ajouts, total: places(c).length + ajouts.length };
  });
}

/** « 18 à 25 ans », « 42 ans », ou rien si les âges sont inconnus. */
export function trancheAges(membres) {
  const a = membres.map(ageDe).filter((x) => x !== null);
  if (!a.length) return '';
  const min = Math.min(...a);
  const max = Math.max(...a);
  return min === max ? `${min} ans` : `${min} à ${max} ans`;
}
