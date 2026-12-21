// Recopie dans Code.gs les « noyaux » partagés avec l'app, pour que le script Google applique exactement
// les mêmes règles :
//  - le questionnaire (app/src/donnees/questionnaire.js), pour vérifier les inscriptions ;
//  - l'e-mail groupé des admins (app/src/donnees/emails.js), destinataires et contenu ;
//  - la carte cadeau (app/src/donnees/cadeau.js), son e-mail et sa date d'envoi.
// Lancer depuis la racine du dépôt : node google/app/copier-noyau.mjs
import { readFileSync, writeFileSync } from 'node:fs';

export const NOYAUX = [
  { debut: '// ---- NOYAU DÉBUT ----', fin: '// ---- NOYAU FIN ----', source: new URL('../../app/src/donnees/questionnaire.js', import.meta.url) },
  { debut: '// ---- E-MAILS DÉBUT ----', fin: '// ---- E-MAILS FIN ----', source: new URL('../../app/src/donnees/emails.js', import.meta.url) },
  { debut: '// ---- CADEAU DÉBUT ----', fin: '// ---- CADEAU FIN ----', source: new URL('../../app/src/donnees/cadeau.js', import.meta.url) },
];
const cible = new URL('./Code.gs', import.meta.url);

export function noyau(texte, { debut, fin } = NOYAUX[0]) {
  const i = texte.indexOf(debut);
  const j = texte.indexOf(fin);
  if (i === -1 || j === -1) throw new Error('Marqueurs introuvables : ' + debut);
  return texte.slice(i, j + fin.length);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let code = readFileSync(cible, 'utf8');
  for (const n of NOYAUX) code = code.replace(noyau(code, n), () => noyau(readFileSync(n.source, "utf8"), n));
  writeFileSync(cible, code);
  console.log('Noyaux recopiés dans Code.gs');
}
