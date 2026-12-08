// Annonces programmées du site : elles remplacent le bandeau rouge entre deux dates.

/** « du 15 janv. au 31 janv. · en cours » pour une annonce programmée (dates AAAA-MM-JJ, heure de Paris). */
export function periode(debut, fin, maintenant = new Date()) {
  const j = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));
  const [d, f] = [j(debut), j(fin)];
  if (f < d) return 'la date de fin est avant la date de début';
  const court = (x) => new Date(`${x}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const aujourdhui = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(maintenant);
  const etat = aujourdhui < d ? 'à venir' : aujourdhui > f ? 'terminée' : 'en cours';
  return `du ${court(d)} au ${court(f)} · ${etat}`;
}
