// « Offrir le pèlerinage » : himmelsweg.fr/offrir/ (page du site, voir site/src/components/Offrir.jsx),
// aussi ouvert par app.himmelsweg.fr/offrir en démo. Public, sans connexion.
// La personne qui offre choisit la place, paie sur HelloAsso, puis reçoit une carte cadeau avec un code
// (à imprimer, enregistrer en image ou transférer). Le bénéficiaire s'inscrit avec ce code, sans payer.
import { useEffect, useState } from 'preact/hooks';
import { useAbonnement } from '../composants/base.jsx';
import { CoquePublique } from './inscription.jsx';
import { euros, jourParis, prixTarif, promoEnCours } from '../donnees/questionnaire.js';
import { CADEAU_ADRESSE_INSCRIPTION, CADEAU_MAX_MOT, jourCadeauLong, jourCadeauValide, texteCarteCadeau } from '../donnees/cadeau.js';
import pelerine from '../composants/photos/f3.jpg';
import pelerin from '../composants/photos/accueil-h.jpg';

// Dans l'app (Vite), une image importée est une adresse ; sur le site (Astro), un objet { src }.
const adresse = (x) => (typeof x === 'string' ? x : x.src);
const PHOTOS = { F: adresse(pelerine), H: adresse(pelerin) };
const BROUILLON = 'himmelsweg-offrir-brouillon';
const CLE_CARTES = 'himmelsweg-cartes-cadeaux';
const enDemo = () => new URLSearchParams(location.search).has('demo');
const lienOffrir = (chemin, params = {}) => {
  const p = new URLSearchParams(params);
  const q = p.toString() + (enDemo() ? `${p.toString() ? '&' : ''}demo` : '');
  return `/offrir${chemin}/${q ? `?${q}` : ''}`;
};

export function Offrir({ donnees }) {
  return (
    <CoquePublique donnees={donnees}>
      <ContenuOffrir donnees={donnees} />
    </CoquePublique>
  );
}

/** Formulaire, carte ou paiement simulé, selon l'adresse (/offrir/, /offrir/carte/?ref=…, /offrir/demo-paiement/?ref=…). */
export function ContenuOffrir({ donnees, intro = true }) {
  const chemin = location.pathname.replace(/\/+$/, '');
  const ref = new URLSearchParams(location.search).get('ref');
  if (chemin.endsWith('/carte') && ref) return <Carte donnees={donnees} ref_={ref} />;
  if (chemin.endsWith('/demo-paiement') && ref && donnees.simulerPaiement) return <PaiementDemo donnees={donnees} ref_={ref} />;
  return <Formulaire donnees={donnees} intro={intro} />;
}

/** Jour proposé pour l'envoi au bénéficiaire : le 25 décembre s'il est à venir, sinon demain. */
function jourParDefaut() {
  const auj = jourParis(Date.now());
  const noel = `${auj.slice(0, 4)}-12-25`;
  if (noel >= auj) return noel;
  return new Date(Date.parse(`${auj}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
}

function lireBrouillon() {
  try {
    const b = JSON.parse(localStorage.getItem(BROUILLON));
    if (b?.pour) return b;
  } catch {}
  return { tarif: '', pour: { prenom: '', groupe: '' }, mot: '', de: { prenom: '', nom: '', email: '' }, parEmail: false, envoi: { email: '', jour: jourParDefaut() } };
}

function Formulaire({ donnees, intro }) {
  const config = useAbonnement((cb) => donnees.ecouterConfig(cb), [donnees], undefined);
  const [f, setF] = useState(lireBrouillon);
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    try {
      localStorage.setItem(BROUILLON, JSON.stringify(f));
    } catch {}
  }, [f]);

  if (config === undefined) return <p class="discret">Chargement…</p>;
  if (!config || !config.ouverte) {
    return (
      <section class="carte">
        <h1>Offrir le pèlerinage</h1>
        <p>Les inscriptions ne sont pas ouvertes pour le moment. Écrivez à <a href="mailto:secretariat@himmelsweg.fr">secretariat@himmelsweg.fr</a>.</p>
      </section>
    );
  }
  const promo = promoEnCours(config.promo) ? config.promo : null;
  // Places qu'on peut offrir : tous les tarifs payants (Adulte, Jeune, Soutien…), au prix du jour.
  const tarifs = (config.tarifs ?? []).filter((t) => t.actif !== false && prixTarif(t, promo) > 0);
  const tarif = tarifs.find((t) => t.id === f.tarif);
  const aujourdhui = jourParis(Date.now());
  const maj = (k, sous) => (e) => setF({ ...f, [k]: sous ? { ...f[k], [sous]: e.currentTarget.value } : e.currentTarget.value });

  const verifier = () => {
    const e = {};
    if (!tarif) e.tarif = 'Choisissez la place à offrir.';
    if (!f.pour.prenom.trim()) e.pourPrenom = 'Réponse obligatoire.';
    if (!f.pour.groupe) e.groupe = 'Choisissez le pèlerinage.';
    if (!f.de.prenom.trim()) e.dePrenom = 'Réponse obligatoire.';
    if (!f.de.nom.trim()) e.deNom = 'Réponse obligatoire.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.de.email.trim())) e.deEmail = 'Adresse e-mail incorrecte.';
    if (f.parEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.envoi.email.trim())) e.envoiEmail = 'Adresse e-mail incorrecte.';
    if (f.parEmail && !jourCadeauValide(f.envoi.jour, aujourdhui)) e.envoiJour = 'Choisissez un jour à venir.';
    return e;
  };
  const vivant = Object.keys(erreurs).length ? verifier() : {};

  const envoyer = async (ev) => {
    ev.preventDefault();
    const e = verifier();
    setErreurs(e);
    if (Object.keys(e).length) {
      setMessage('Il manque quelques réponses : elles sont signalées en rouge.');
      requestAnimationFrame(() => document.querySelector('.en-erreur')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    setEnvoi(true);
    setMessage('');
    try {
      const r = await donnees.offrir({
        tarif: f.tarif,
        pour: { prenom: f.pour.prenom.trim(), groupe: f.pour.groupe },
        de: { ...f.de, email: f.de.email.trim() },
        mot: f.mot.trim(),
        envoi: f.parEmail ? { email: f.envoi.email.trim(), jour: f.envoi.jour } : null,
        piege: ev.currentTarget.elements.site?.value ?? '',
      });
      try {
        localStorage.removeItem(BROUILLON);
        const cartes = JSON.parse(localStorage.getItem(CLE_CARTES) || '[]');
        localStorage.setItem(CLE_CARTES, JSON.stringify([r.ref, ...cartes].slice(0, 20)));
      } catch {}
      location.href = r.redirectUrl || lienOffrir('/carte', { ref: r.ref });
    } catch (err) {
      setMessage(err.message);
      setEnvoi(false);
    }
  };

  const apercu = { pour: f.pour, de: f.de, mot: f.mot, code: 'HIMM-····-····' };

  return (
    <form class="formulaire offrir" onSubmit={envoyer} noValidate>
      {intro && (
        <>
          <p class="etiquette-cadeau">Carte cadeau</p>
          <h1>Offrir le pèlerinage</h1>
          <p>
            Offrez à un proche trois jours de marche et de prière, les 7, 8 et 9 mai 2027, de Scherwiller à Colmar. Vous payez sa place
            maintenant ; vous recevez aussitôt une carte cadeau avec un code, à imprimer ou à transférer. La personne s’inscrit ensuite
            elle-même avec ce code, sans rien payer.
          </p>
        </>
      )}
      {promo && (
        <p class="promo-bandeau">
          <strong>{promo.nom || 'Tarif réduit'}</strong> jusqu’au {jourCadeauLong(promo.fin)} inclus.
        </p>
      )}

      <section class="carte">
        <h2>À qui l’offrez-vous ?</h2>
        <label class={`champ${vivant.pourPrenom ? ' en-erreur' : ''}`}>
          <span class="libelle">Son prénom *</span>
          <input value={f.pour.prenom} maxLength={40} onInput={maj('pour', 'prenom')} />
          {vivant.pourPrenom && <small class="erreur">{vivant.pourPrenom}</small>}
        </label>
        <fieldset class={`champ${vivant.groupe ? ' en-erreur' : ''}`}>
          <legend class="libelle">Pèlerinage des hommes ou des femmes ? *</legend>
          <div class="pilules grandes">
            {[
              ['F', 'Une femme'],
              ['H', 'Un homme'],
            ].map(([v, t]) => (
              <label key={v} class={f.pour.groupe === v ? 'choisi' : ''}>
                <input type="radio" name="groupe" checked={f.pour.groupe === v} onChange={() => setF({ ...f, pour: { ...f.pour, groupe: v } })} />
                {t}
              </label>
            ))}
          </div>
          {vivant.groupe && <small class="erreur">{vivant.groupe}</small>}
        </fieldset>
        <fieldset class={`champ${vivant.tarif ? ' en-erreur' : ''}`}>
          <legend class="libelle">Place offerte *</legend>
          <div class="tarifs">
            {tarifs.map((t) => (
              <label key={t.id} class={f.tarif === t.id ? 'choisi' : ''}>
                <input type="radio" name="tarif" checked={f.tarif === t.id} onChange={() => setF({ ...f, tarif: t.id })} />
                <span>
                  {t.nom}
                  {promo && t.montantPromo != null && Number(t.montantPromo) !== Number(t.montant) && (
                    <small class="promo-tarif">
                      {promo.nom || 'Tarif réduit'}, puis {euros(t.montant)}
                    </small>
                  )}
                </span>
                <strong>{euros(prixTarif(t, promo))}</strong>
              </label>
            ))}
          </div>
          {vivant.tarif && <small class="erreur">{vivant.tarif}</small>}
          <small class="aide">Le prix payé aujourd’hui est gardé : la place reste offerte même après la fin du tarif de Noël.</small>
        </fieldset>
        <label class="champ">
          <span class="libelle">Un petit mot sur la carte (facultatif)</span>
          <textarea rows={3} maxLength={CADEAU_MAX_MOT} value={f.mot} placeholder="Joyeux Noël ! Trois jours pour marcher ensemble vers le Ciel." onInput={maj('mot')} />
        </label>
      </section>

      <section class="carte">
        <h2>Aperçu de la carte</h2>
        <CarteCadeau c={apercu} />
        <p class="discret">Le code s’affiche une fois le paiement reçu.</p>
      </section>

      <section class="carte">
        <h2>Comment la carte arrive-t-elle ?</h2>
        <p class="discret">Vous recevez toujours la carte par e-mail, à imprimer ou à transférer.</p>
        <label class="case">
          <input type="checkbox" checked={f.parEmail} onChange={(e) => setF({ ...f, parEmail: e.currentTarget.checked })} />
          <span>L’envoyer aussi par e-mail à la personne, le jour de mon choix, à 8 h</span>
        </label>
        {f.parEmail && (
          <div class="deux">
            <label class={`champ${vivant.envoiEmail ? ' en-erreur' : ''}`}>
              <span class="libelle">Son e-mail *</span>
              <input type="email" value={f.envoi.email} onInput={maj('envoi', 'email')} />
              {vivant.envoiEmail && <small class="erreur">{vivant.envoiEmail}</small>}
            </label>
            <label class={`champ${vivant.envoiJour ? ' en-erreur' : ''}`}>
              <span class="libelle">Le *</span>
              <input type="date" min={aujourdhui} max="2027-05-01" value={f.envoi.jour} onInput={maj('envoi', 'jour')} />
              {vivant.envoiJour && <small class="erreur">{vivant.envoiJour}</small>}
            </label>
          </div>
        )}
      </section>

      <section class="carte">
        <h2>Vos coordonnées</h2>
        <div class="deux">
          <label class={`champ${vivant.dePrenom ? ' en-erreur' : ''}`}>
            <span class="libelle">Prénom *</span>
            <input value={f.de.prenom} autocomplete="given-name" maxLength={40} onInput={maj('de', 'prenom')} />
            {vivant.dePrenom && <small class="erreur">{vivant.dePrenom}</small>}
          </label>
          <label class={`champ${vivant.deNom ? ' en-erreur' : ''}`}>
            <span class="libelle">Nom *</span>
            <input value={f.de.nom} autocomplete="family-name" maxLength={60} onInput={maj('de', 'nom')} />
            {vivant.deNom && <small class="erreur">{vivant.deNom}</small>}
          </label>
        </div>
        <label class={`champ${vivant.deEmail ? ' en-erreur' : ''}`}>
          <span class="libelle">E-mail *</span>
          <input type="email" value={f.de.email} autocomplete="email" onInput={maj('de', 'email')} />
          {vivant.deEmail && <small class="erreur">{vivant.deEmail}</small>}
        </label>
        <small class="aide">La carte vous est envoyée à cette adresse. Votre prénom figure sur la carte.</small>
        <input class="piege" name="site" tabIndex={-1} autocomplete="off" aria-hidden="true" />
      </section>

      <section class="carte recap">
        {message && (
          <p class="alerte" role="alert">
            {message}
          </p>
        )}
        <button class="bouton large" disabled={envoi}>
          {envoi ? 'Un instant…' : tarif ? `Payer ${euros(prixTarif(tarif, promo))} sur HelloAsso` : 'Payer sur HelloAsso'}
        </button>
        <p class="discret">
          Paiement sécurisé par HelloAsso, la plateforme de paiement des associations. HelloAsso vous proposera de lui laisser une
          contribution : elle est facultative et va à HelloAsso, pas au pèlerinage.
        </p>
      </section>
    </form>
  );
}

/** La carte cadeau elle-même (écran et impression). */
export function CarteCadeau({ c }) {
  const t = texteCarteCadeau(c);
  return (
    <div class="carte-cadeau">
      <div class="cc-photo" style={{ backgroundImage: `url(${PHOTOS[c.pour?.groupe === 'H' ? 'H' : 'F']})` }} />
      <div class="cc-texte">
        <p class="cc-etiquette">Carte cadeau</p>
        <p class="cc-titre">{t.titre}</p>
        <p class="cc-phrase">{t.phrase}</p>
        <p class="cc-dates">
          {t.dates}
          <br />
          {t.trajet}
        </p>
        {t.mot && <p class="cc-mot">« {t.mot} »</p>}
        {c.de?.prenom?.trim() && <p class="cc-de">{t.de}</p>}
        <p class="cc-code">{t.code}</p>
        <p class="cc-mode">{t.mode}</p>
      </div>
    </div>
  );
}

function Carte({ donnees, ref_ }) {
  const p = new URLSearchParams(location.search);
  const [etat, setEtat] = useState(null);
  const [erreur, setErreur] = useState('');
  const [essais, setEssais] = useState(0);
  const [envoi, setEnvoi] = useState(false);
  const charger = () =>
    donnees
      .etatCadeau(ref_)
      .then(setEtat)
      .catch((e) => setErreur(e.message));
  useEffect(() => {
    charger();
  }, [ref_]);
  // Retour de HelloAsso : la confirmation peut prendre quelques secondes.
  useEffect(() => {
    if (etat?.statut !== 'en_attente' || !p.has('retour') || essais >= 4) return;
    const t = setTimeout(() => {
      setEssais(essais + 1);
      charger();
    }, 4000);
    return () => clearTimeout(t);
  }, [etat, essais]);

  if (erreur) return <p class="alerte">{erreur}</p>;
  if (!etat) return <p class="discret">Vérification du paiement…</p>;
  if (etat.statut === 'annule') return <p class="alerte">Cette carte cadeau a été annulée. Pour toute question : secretariat@himmelsweg.fr.</p>;
  if (etat.statut === 'en_attente') {
    const payer = async () => {
      setEnvoi(true);
      try {
        const r = await donnees.payerCadeau(ref_);
        if (r.redirectUrl) location.href = r.redirectUrl;
        else setEtat(r);
      } catch (e) {
        setErreur(e.message);
      }
    };
    return (
      <section class="carte">
        <h1>{p.has('retour') ? 'Paiement en cours de vérification' : 'Carte cadeau en attente de paiement'}</h1>
        {p.has('erreur') && <p class="alerte">Le paiement n’a pas abouti. Vous pouvez réessayer.</p>}
        <p>
          La carte pour <strong>{etat.pour.prenom}</strong> ({etat.tarifNom}, {euros(etat.montant)}) sera prête dès le paiement reçu.
          {p.has('retour') && ' Si vous venez de payer, la confirmation arrive en général en quelques minutes, avec un e-mail.'}
        </p>
        <div class="actions">
          <button type="button" class="bouton" disabled={envoi} onClick={payer}>
            {envoi ? 'Un instant…' : `Payer ${euros(etat.montant)} sur HelloAsso`}
          </button>
          <button type="button" class="bouton secondaire" onClick={charger}>
            Vérifier à nouveau
          </button>
        </div>
      </section>
    );
  }
  const c = { ...etat };
  return (
    <>
      <section class="ne-pas-imprimer">
        <p class="etiquette-cadeau">Merci !</p>
        <h1>Votre carte cadeau est prête</h1>
        <p>
          La place de <strong>{etat.pour.prenom}</strong> est payée. Imprimez la carte, enregistrez-la en image ou transférez l’e-mail que
          vous venez de recevoir.
          {etat.envoi?.email && (
            <>
              {' '}
              Elle partira aussi par e-mail à <strong>{etat.envoi.email}</strong> le {jourCadeauLong(etat.envoi.jour)} à 8 h.
            </>
          )}
        </p>
      </section>
      <CarteCadeau c={c} />
      <div class="actions ne-pas-imprimer cc-actions">
        <button type="button" class="bouton" onClick={() => print()}>
          Imprimer ou enregistrer en PDF
        </button>
        <button type="button" class="bouton secondaire" onClick={() => enregistrerImage(c)}>
          Enregistrer l’image
        </button>
      </div>
      <section class="carte ne-pas-imprimer">
        <h2>Et ensuite ?</h2>
        <p>
          {etat.pour.prenom} s’inscrit sur himmelsweg.fr, ou directement avec ce lien, en indiquant le code : sa place est déjà payée, il
          ne reste qu’à remplir la fiche d’inscription.
        </p>
        <p class="cc-lien">{CADEAU_ADRESSE_INSCRIPTION + encodeURIComponent(etat.code)}</p>
        {etat.utilise && <p class="encart">Ce code a déjà servi : {etat.pour.prenom} est {etat.pour.groupe === 'F' ? 'inscrite' : 'inscrit'}. Merci !</p>}
        <p class="discret">
          Gardez cette page : son adresse est aussi dans l’e-mail. Une question ? <a href="mailto:secretariat@himmelsweg.fr">secretariat@himmelsweg.fr</a>
        </p>
      </section>
    </>
  );
}

/** Carte en image (1600 × 1000), pour l'envoyer par message ou l'imprimer soi-même. */
async function enregistrerImage(c) {
  const t = texteCarteCadeau(c);
  const W = 1600;
  const H = 1000;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  await document.fonts?.ready;
  g.fillStyle = '#fbf7f2';
  g.fillRect(0, 0, W, H);
  const img = new Image();
  img.src = PHOTOS[c.pour?.groupe === 'H' ? 'H' : 'F'];
  await img.decode();
  // Photo à gauche (recadrée), texte à droite.
  const pw = 640;
  const k = Math.max(pw / img.width, H / img.height);
  const sw = pw / k;
  const sh = H / k;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, pw, H);
  g.fillStyle = '#b32d24';
  g.fillRect(pw, 0, 10, H);
  const cx = pw + (W - pw) / 2 + 5;
  g.textAlign = 'center';
  const ligne = (texte, y, police, couleur = '#231c18') => {
    g.font = police;
    g.fillStyle = couleur;
    g.fillText(texte, cx, y);
  };
  const lignes = (texte, y, police, larg, haut, couleur) => {
    g.font = police;
    const mots = texte.split(/\s+/);
    let l = '';
    const res = [];
    mots.forEach((m) => {
      const essai = l ? `${l} ${m}` : m;
      if (g.measureText(essai).width > larg && l) {
        res.push(l);
        l = m;
      } else l = essai;
    });
    if (l) res.push(l);
    res.forEach((x, i) => ligne(x, y + i * haut, police, couleur));
    return y + res.length * haut;
  };
  ligne('CARTE CADEAU', 130, '700 30px Cinzel, Georgia, serif', '#b32d24');
  let y = lignes(t.titre, 215, '700 58px Cinzel, Georgia, serif', 820, 70, '#8a1f18');
  y = lignes(t.phrase, y + 20, '40px Georgia, serif', 820, 50);
  y = lignes(t.dates, y + 30, '28px Georgia, serif', 820, 38, '#5d544d');
  y = lignes(t.trajet, y, '28px Georgia, serif', 820, 38, '#5d544d');
  if (t.mot) y = lignes(`« ${t.mot} »`, y + 40, 'italic 30px Georgia, serif', 760, 40);
  if (c.de?.prenom) y = lignes(t.de, y + 20, '30px Georgia, serif', 760, 40);
  const cy = Math.max(y + 50, 800);
  g.font = '700 46px "Courier New", monospace';
  const cw = g.measureText(t.code).width + 60;
  g.strokeStyle = '#b32d24';
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(cx - cw / 2, cy - 58, cw, 82, 14);
  g.stroke();
  ligne(t.code, cy, '700 46px "Courier New", monospace', '#b32d24');
  lignes(t.mode, cy + 70, '24px Georgia, serif', 820, 32, '#5d544d');
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92));
  const fichier = new File([blob], `carte-cadeau-himmelsweg-${(c.pour?.prenom || 'pelerinage').toLowerCase()}.jpg`, { type: 'image/jpeg' });
  try {
    if (navigator.canShare?.({ files: [fichier] })) return await navigator.share({ files: [fichier], title: 'Carte cadeau Himmelsweg' });
  } catch {
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fichier.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** En démo seulement : remplace la page de paiement HelloAsso. */
function PaiementDemo({ donnees, ref_ }) {
  return (
    <section class="carte paiement-demo">
      <p class="etiquette">Simulation</p>
      <h1>Ici, la page de paiement HelloAsso</h1>
      <p>En vrai, la personne paie par carte sur le site de HelloAsso, puis revient automatiquement sur sa carte cadeau.</p>
      <div class="actions">
        <button
          type="button"
          class="bouton"
          onClick={async () => {
            await donnees.simulerPaiement(ref_);
            location.href = lienOffrir('/carte', { ref: ref_, retour: 1 });
          }}
        >
          Payer (simulation)
        </button>
      </div>
    </section>
  );
}
