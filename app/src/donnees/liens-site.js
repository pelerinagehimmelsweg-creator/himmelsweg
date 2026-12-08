// Liens dans les textes du site : vérification avant d'enregistrer et corrections en un clic.
// Un lien s'écrit [texte du lien](adresse) ; l'adresse est une page du site (/programme/),
// une adresse internet (https://…), un e-mail (mailto:…) ou un téléphone (tel:…).

/** Adresses du site qui ne sont pas des pages modifiables. */
export const ADRESSES_FIXES = ['/', '/lettre/'];

/** Adresse d'une page d'après son fichier (site/src/content/pages/programme.md → /programme/). */
export const adressePage = (chemin) => `/${chemin.split('/').pop().replace(/\.md$/, '')}/`;

/** Complète une adresse tapée à la main : e-mail, site sans https://, page sans barres. */
export function normaliserAdresse(brute) {
  const a = String(brute ?? '').trim();
  if (!a) return '';
  if (/^(https?:|mailto:|tel:|#)/i.test(a)) return a;
  if (/^[^\s@/]+@[^\s@/]+\.[a-z]{2,}$/i.test(a)) return `mailto:${a}`;
  if (/^\+?[\d .]{8,}$/.test(a)) return `tel:${a.replace(/[ .]/g, '')}`;
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/.*)?$/i.test(a)) return `https://${a}`;
  if (a.startsWith('/')) return a.includes('#') || a.includes('?') || /\.[a-z0-9]+$/i.test(a) || a.endsWith('/') ? a : `${a}/`;
  return `/${a.replace(/^\/+|\/+$/g, '')}/`;
}

/**
 * Problèmes de liens dans un texte. Chaque problème a un message lisible et, quand c'est sûr,
 * une correction : { message, avant, apres } (remplacer « avant » par « apres » dans le texte).
 * `pages` : adresses connues du site (/programme/, …) pour repérer un lien vers une page absente.
 */
export function verifierLiens(texte, pages = null) {
  const t = String(texte ?? '');
  const res = [];
  const vu = new Set();
  const ajouter = (p) => {
    if (vu.has(p.message)) return;
    vu.add(p.message);
    res.push(p);
  };

  // [texte].(adresse) ou [texte] (adresse) : le lien ne marche pas, crochet et parenthèse doivent se toucher.
  for (const m of t.matchAll(/\[([^\]\n]+)\]([.,;:!?]?)\s*([.,;:!?]?)\s*\(([^)\s]+)\)/g)) {
    if (!m[2] && !m[3] && m[0].indexOf('](') !== -1) continue;
    const ponctuation = m[2] || m[3];
    ajouter({
      message: `Le lien « ${m[1]} » est mal écrit : rien ne doit séparer ] et (.`,
      avant: m[0],
      apres: `[${m[1]}](${normaliserAdresse(m[4])})${ponctuation}`,
    });
  }

  // [texte] seul, sans adresse derrière : il s'affichera avec ses crochets.
  for (const m of t.matchAll(/\[([^\]\n]+)\](?![(\s.,;:!?]*\()/g)) {
    ajouter({ message: `« [${m[1]}] » n'a pas d'adresse : il s'affichera avec ses crochets. Utilisez le bouton Lien.` });
  }

  // [texte](adresse : parenthèse jamais fermée.
  for (const m of t.matchAll(/\[([^\]\n]+)\]\(([^)\s]*)(?=\s|$)/g)) {
    ajouter({ message: `Le lien « ${m[1]} » n'est pas fermé : il manque une parenthèse ) après l'adresse.` });
  }

  // Les adresses des liens bien écrits.
  for (const m of t.matchAll(/\[([^\]\n]+)\]\(([^)\s]*)\)/g)) {
    const [entier, libelle, adresse] = m;
    if (!adresse) {
      ajouter({ message: `Le lien « ${libelle} » n'a pas d'adresse.` });
      continue;
    }
    const bonne = normaliserAdresse(adresse);
    if (bonne !== adresse) {
      const quoi = bonne.startsWith('https://')
        ? 'il manque https:// au début'
        : bonne.startsWith('mailto:')
          ? 'il manque mailto: devant l’e-mail'
          : bonne.startsWith('tel:')
            ? 'il manque tel: devant le numéro'
            : `une page du site s'écrit ${bonne}`;
      ajouter({ message: `Le lien « ${libelle} » ne marchera pas : ${quoi}.`, avant: entier, apres: `[${libelle}](${bonne})` });
      continue;
    }
    if (pages && adresse.startsWith('/')) {
      const chemin = adresse.split(/[#?]/)[0];
      if (chemin && !/\.[a-z0-9]+$/i.test(chemin) && !pages.includes(chemin) && !ADRESSES_FIXES.includes(chemin)) {
        ajouter({ message: `Le lien « ${libelle} » mène à ${chemin}, qui n'existe pas sur le site.` });
      }
    }
  }
  return res;
}

/** Vérifie une adresse seule (champ « Lien » d'un bouton ou du menu). */
export function verifierAdresse(adresse, pages = null, libelle = 'Le lien') {
  const a = String(adresse ?? '').trim();
  if (!a) return [];
  return verifierLiens(`[${libelle}](${a})`, pages).map((p) => ({
    message: p.message.replace(`Le lien « ${libelle} »`, libelle),
    corrige: p.apres ? /\]\((.*)\)$/.exec(p.apres)[1] : undefined,
  }));
}

/** Tous les problèmes de liens d'un document : textes mis en forme et champs d'adresse. */
export function problemesDocument(champs, donnees, corps, pages, prefixe = '') {
  const res = [];
  for (const c of champs ?? []) {
    if (c.hidden) continue;
    const v = c.name === 'body' ? corps : donnees?.[c.name];
    if (v === undefined || v === null || v === '') continue;
    const nom = prefixe + (c.label ?? c.name);
    if (c.type === 'rich-text' || c.type === 'text') verifierLiens(v, pages).forEach((p) => res.push(`${nom} : ${p.message}`));
    else if (estChampAdresse(c)) verifierAdresse(v, pages).forEach((p) => res.push(`${nom} : ${p.message}`));
    else if (c.type === 'object') {
      const items = c.list ? v : [v];
      items.forEach((item, i) => res.push(...problemesDocument(c.fields, item, '', pages, `${c.label}${c.list ? ` n° ${i + 1}` : ''}, `)));
    }
  }
  return res;
}

/** Un champ texte qui contient une adresse de lien (lien, don_lien…), mais pas l'adresse du script Google. */
export const estChampAdresse = (c) => (c.type ?? 'string') === 'string' && /(^|_)lien$/.test(c.name);
