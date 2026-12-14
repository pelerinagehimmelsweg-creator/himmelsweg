// Espace pèlerin de himmelsweg.fr/mon-espace/ : tout ce qu'il faut au pèlerin après son inscription, sur une page.
// Il s'ouvre avec le lien personnel reçu par e-mail (#cle=…) et réutilise la base et les écrans de l'app (app/src).
// ?demo : pèlerins fictifs, rien n'est envoyé nulle part.
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Texte, useAbonnement } from '../../../../app/src/composants/base.jsx';
import { ChampQuestion } from '../../../../app/src/composants/champs.jsx';
import { joursAvant, momentDu, rubriqueDe } from '../../../../app/src/donnees/modele.js';
import { enTexte, erreursPersonne, estVisible, euros, questionsTriees, reponsesDe, versFiche } from '../../../../app/src/donnees/questionnaire.js';
import { lienInscription, texteSignature } from '../../../../app/src/donnees/responsables.js';

const demo = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
const ADRESSE_APP = 'https://app.himmelsweg.fr';

async function chargerDonnees() {
  if (demo) return (await import('../../../../app/src/donnees/demo.js')).creerDemo();
  const { creerFirebase } = await import('../../../../app/src/donnees/firebase.js');
  return creerFirebase(__ESPACE__.firebase, __ESPACE__.script);
}

export default function Espace() {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    chargerDonnees()
      .then(setDonnees)
      .catch(() => setErreur('Impossible d’ouvrir votre espace. Vérifiez votre connexion internet puis rechargez la page.'));
  }, []);
  if (erreur) return <p class="alerte">{erreur}</p>;
  if (!donnees) return <p class="discret centre">Chargement de votre espace…</p>;
  return <EspaceAvec donnees={donnees} />;
}

function cleDuLien() {
  const m = /^#cle=([A-Za-z0-9_-]+)$/.exec(location.hash);
  return m ? m[1] : '';
}

function EspaceAvec({ donnees }) {
  const session = useAbonnement((cb) => donnees.surSession(cb), [donnees], undefined);
  const [enCours, setEnCours] = useState(() => !!cleDuLien());
  const [erreur, setErreur] = useState('');

  // Arrivée par le lien personnel : himmelsweg.fr/mon-espace/#cle=…
  useEffect(() => {
    const ouvrir = () => {
      const cle = cleDuLien();
      if (!cle) return;
      setEnCours(true);
      setErreur('');
      donnees
        .connexionLien(cle)
        .then(() => history.replaceState(null, '', location.pathname + location.search))
        .catch((e) => setErreur(e.message))
        .finally(() => setEnCours(false));
    };
    ouvrir();
    // Lien collé dans la barre d'adresse alors que la page est déjà ouverte.
    addEventListener('hashchange', ouvrir);
    return () => removeEventListener('hashchange', ouvrir);
  }, []);

  if (session === undefined || enCours) return <p class="discret centre">Ouverture de votre espace…</p>;
  // Un admin connecté avec Google n'a pas d'espace pèlerin ici : il passe par l'app.
  if (!session || session.refuse || (session.estAdmin && !session.aFiche)) {
    return <Connexion donnees={donnees} erreur={erreur || session?.refuse} />;
  }
  return <EspaceConnecte donnees={donnees} session={{ ...session, estAdmin: false }} />;
}

/* ------------------------------------------------------------------ */
/* Sans session : lien personnel, ou lien perdu renvoyé par e-mail     */
/* ------------------------------------------------------------------ */

function Connexion({ donnees, erreur }) {
  const [email, setEmail] = useState('');
  const [etat, setEtat] = useState('');
  const [msg, setMsg] = useState('');
  const envoyer = async (e) => {
    e.preventDefault();
    setEtat('envoi');
    setMsg('');
    try {
      await donnees.lienEspaceParEmail(email.trim());
      setEtat('envoye');
    } catch (er) {
      setMsg(er.message);
      setEtat('');
    }
  };

  return (
    <div class="espace-connexion">
      <p class="surtitre centre">Pèlerinage des 7, 8 et 9 mai 2027</p>
      <h1 class="centre">Mon espace pèlerin</h1>
      {erreur && <p class="alerte">{erreur}</p>}
      <section class="carte">
        <h2>Votre lien personnel</h2>
        <p>
          Votre espace s’ouvre avec le <strong>lien personnel</strong> reçu par e-mail après votre inscription, sans mot
          de passe.
        </p>
      </section>
      <section class="carte">
        <h2>Lien perdu ?</h2>
        {etat === 'envoye' ? (
          <p class="info" role="status">
            Si cette adresse correspond à une inscription confirmée, un e-mail vient de partir avec votre lien. Pensez à
            regarder dans les indésirables.
          </p>
        ) : (
          <form class="espace-form" onSubmit={envoyer}>
            <label>
              Adresse e-mail utilisée pour l’inscription
              <input type="email" required autocomplete="email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} />
            </label>
            {msg && <p class="alerte">{msg}</p>}
            <button class="bouton" disabled={etat === 'envoi'}>
              {etat === 'envoi' ? 'Envoi…' : 'Recevoir mon lien par e-mail'}
            </button>
          </form>
        )}
      </section>
      <p class="centre discret">
        Pas encore inscrit ? <a href={`${ADRESSE_APP}/inscription`}>S’inscrire au pèlerinage</a>
      </p>
      {donnees.mode === 'demo' && (
        <section class="carte">
          <h2>Démo : choisir une personne</h2>
          <p class="discret">Personnes fictives, pour voir l’espace tel qu’ils le verront.</p>
          <div class="boutons">
            <button type="button" class="bouton bouton-ligne" onClick={() => donnees.connexionDemo('m-F2')}>
              Bernadette, qui a inscrit sa fille
            </button>
            <button type="button" class="bouton bouton-ligne" onClick={() => donnees.connexionDemo('m-H2')}>
              Benoît, pèlerin
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* L'espace                                                            */
/* ------------------------------------------------------------------ */

function EspaceConnecte({ donnees, session }) {
  const contenus = useAbonnement((cb) => donnees.ecouterContenus(cb), [donnees], null);
  const questions = useAbonnement((cb) => donnees.ecouterQuestions(cb), [donnees], null);
  const config = useAbonnement((cb) => donnees.ecouterConfig(cb), [donnees], null);
  const resp = useAbonnement((cb) => donnees.ecouterResponsables(cb), [donnees], {});
  const chapitres = useAbonnement((cb) => (session.payeurSeul ? (cb([]), () => {}) : donnees.ecouterChapitres(cb)), [donnees, session.id], []);
  const dossier = useAbonnement(
    (cb) => (session.dossierPayeur ? donnees.ecouterMonDossier(session.dossierPayeur, cb) : (cb([]), () => {})),
    [donnees, session.dossierPayeur],
    [],
  );
  const autres = dossier.filter((m) => m.id !== session.id).sort((a, b) => (a.prenom ?? '').localeCompare(b.prenom ?? '', 'fr'));
  const moment = momentDu();
  const textes = (r) => (contenus ?? []).filter((c) => rubriqueDe(c) === r);
  const jours = joursAvant();
  const nomChapitre = (id) => chapitres.find((c) => c.id === id)?.nom;
  // Le sommaire reste collé juste sous l'en-tête du site (dont la hauteur change avec l'écran).
  useEffect(() => {
    const maj = () => {
      const h = document.querySelector('.entete')?.getBoundingClientRect().height ?? 0;
      document.documentElement.style.setProperty('--haut-entete', `${Math.round(h)}px`);
    };
    maj();
    addEventListener('resize', maj);
    return () => removeEventListener('resize', maj);
  }, []);

  const sommaire = [
    !session.payeurSeul && ['fiche', 'Ma fiche'],
    autres.length > 0 && ['inscrits', session.payeurSeul ? 'Les inscrits' : 'Vos inscrits'],
    ['infos', 'Infos pratiques'],
    ['prier', 'Chants et prières'],
    ['inviter', 'Inviter'],
    ['soutenir', 'Don et boutique'],
    session.app === true && ['application', 'Application'],
  ].filter(Boolean);

  return (
    <div class="espace">
      <header class="espace-tete">
        <p class="surtitre">Mon espace pèlerin</p>
        <h1>Bonjour {session.prenom}</h1>
        {!session.payeurSeul && (
          <p class="espace-statut">
            <span class="espace-ok">Inscription confirmée</span>
            {session.groupe === 'F' ? ' · Pèlerine' : session.groupe === 'H' ? ' · Pèlerin' : ''}
            {nomChapitre(session.chapitre) && ` · Chapitre ${nomChapitre(session.chapitre)}`}
          </p>
        )}
        {moment === 'avant' && jours > 0 && (
          <p class="espace-jours">
            <strong>{jours}</strong> jour{jours > 1 ? 's' : ''} avant le départ, le vendredi 7 mai 2027
          </p>
        )}
      </header>

      <nav class="espace-sommaire" aria-label="Sommaire de mon espace">
        {sommaire.map(([id, nom]) => (
          <a key={id} href={`#${id}`}>
            {nom}
          </a>
        ))}
      </nav>

      {textes(moment === 'apres' ? 'apres' : 'accueil').map((c) => (
        <TexteSigne key={c.id} c={c} resp={resp} classe="espace-mot" />
      ))}

      {!session.payeurSeul && (
        <section id="fiche" class="espace-section">
          <h2>Ma fiche</h2>
          <Fiche donnees={donnees} membre={session} questions={questions} config={config} moi />
        </section>
      )}

      {autres.length > 0 && (
        <section id="inscrits" class="espace-section">
          <h2>{session.payeurSeul ? 'Les personnes inscrites' : 'Les personnes que vous avez inscrites'}</h2>
          <p class="discret">Chacune a aussi reçu son propre lien. Vous pouvez suivre et corriger leurs fiches ici.</p>
          {autres.map((m) => (
            <details key={m.id} class="carte espace-personne">
              <summary>
                <strong>{`${m.prenom ?? ''} ${m.nom ?? ''}`.trim()}</strong>
                <span class={m.statut === 'en_attente' ? 'espace-attente' : 'espace-ok'}>
                  {m.statut === 'en_attente' ? 'Paiement en attente' : 'Inscription confirmée'}
                </span>
              </summary>
              <Fiche donnees={donnees} membre={m} questions={questions} config={config} chapitre={nomChapitre(m.chapitre)} />
            </details>
          ))}
        </section>
      )}

      <section id="infos" class="espace-section">
        <h2>Infos pratiques</h2>
        {contenus === null && <p class="discret">Chargement…</p>}
        {contenus !== null && textes('infos').length === 0 && <p class="discret">Les informations arrivent bientôt.</p>}
        {textes('infos').length > 2 && (
          <ul class="espace-index">
            {textes('infos').map((c) => (
              <li key={c.id}>
                <a href={`#t-${c.id}`}>{c.titre}</a>
              </li>
            ))}
          </ul>
        )}
        {textes('infos').map((c) => (
          <TexteSigne key={c.id} c={c} resp={resp} />
        ))}
      </section>

      <section id="prier" class="espace-section">
        <h2>Chants et prières</h2>
        {contenus !== null && textes('prier').length === 0 && <p class="discret">Les chants et les prières arrivent bientôt.</p>}
        {textes('prier').map((c) => (
          <details key={c.id} class="carte espace-chant" id={`t-${c.id}`}>
            <summary>{c.titre}</summary>
            <Texte texte={c.texte} />
            {texteSignature(resp, c.signature) && <p class="signature-texte">{texteSignature(resp, c.signature)}</p>}
          </details>
        ))}
      </section>

      <Inviter session={session} />

      <section id="soutenir" class="espace-section">
        <h2>Don et boutique</h2>
        <div class="espace-deux">
          <a class="carte espace-lien" href="/don/">
            <strong>Faire un don</strong>
            <span>Aidez d’autres pèlerins à venir et le pèlerinage à grandir.</span>
          </a>
          <a class="carte espace-lien" href="/boutique/">
            <strong>La boutique</strong>
            <span>Options payantes et souvenirs du pèlerinage.</span>
          </a>
        </div>
      </section>

      {session.app === true && <Application donnees={donnees} />}

      <footer class="espace-pied">
        <p>
          Une question ? Écrivez au secrétariat : <a href="mailto:secretariat@himmelsweg.fr">secretariat@himmelsweg.fr</a>
        </p>
        <button type="button" class="lien-bouton" onClick={() => donnees.deconnexion()}>
          {donnees.mode === 'demo' ? 'Changer de personne' : 'Me déconnecter de cet appareil'}
        </button>
      </footer>
    </div>
  );
}

function TexteSigne({ c, resp, classe = '' }) {
  const signe = texteSignature(resp, c.signature);
  return (
    <article class={`carte espace-texte ${classe}`} id={`t-${c.id}`}>
      <h3>{c.titre}</h3>
      <Texte texte={c.texte} />
      {signe && <p class="signature-texte">{signe}</p>}
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Fiche : inscription, paiement, réponses (modifiables)               */
/* ------------------------------------------------------------------ */

// Réponses que le pèlerin ne change pas lui-même (identité, documents signés) : comme dans l'app.
const VERROUILLEES = ['prenom', 'nom', 'dateNaissance'];

function Fiche({ donnees, membre, questions, config, moi = false, chapitre }) {
  const prive = useAbonnement((cb) => donnees.ecouterPrive(membre.id, cb), [donnees, membre.id], null);
  const [edition, setEdition] = useState(false);
  const [msg, setMsg] = useState('');
  if (!prive || !questions) return <p class="discret">Chargement…</p>;
  if (prive.refuse) return <p class="discret">Fiche inaccessible.</p>;

  const reponses = reponsesDe(membre, prive);
  const visibles = questionsTriees(questions).filter((q) => q.type !== 'info' && q.type !== 'signature' && estVisible(q, membre.groupe, reponses));
  const tarif = config?.tarifs?.find((t) => t.id === membre.tarif);

  if (edition) {
    return (
      <Modifier
        donnees={donnees}
        membre={membre}
        prive={prive}
        questions={questions}
        moi={moi}
        fermer={(ok) => {
          setEdition(false);
          setMsg(ok ? 'Vos modifications sont enregistrées.' : '');
        }}
      />
    );
  }

  return (
    <div class={moi ? 'carte' : ''}>
      <dl class="fiche espace-paiement">
        <dt>Inscription</dt>
        <dd>
          {membre.statut === 'en_attente' ? 'En attente de paiement' : 'Confirmée'}
          {membre.inscritLe && ` (faite le ${new Date(membre.inscritLe).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })})`}
        </dd>
        {tarif && (
          <>
            <dt>Tarif</dt>
            <dd>
              {tarif.nom}
              {tarif.montant > 0 ? `, ${euros(tarif.montant)}${membre.statut === 'en_attente' ? '' : ', réglé sur HelloAsso'}` : ', gratuit'}
            </dd>
          </>
        )}
        {chapitre && (
          <>
            <dt>Chapitre</dt>
            <dd>{chapitre}</dd>
          </>
        )}
      </dl>
      {msg && (
        <p class="info" role="status">
          {msg}
        </p>
      )}
      <details class="espace-reponses">
        <summary>{moi ? 'Mes réponses à l’inscription' : 'Ses réponses à l’inscription'}</summary>
        <dl class="fiche">
          {visibles.map((q) => (
            <Fragment key={q.id}>
              <dt>{q.libelle}</dt>
              <dd>{enTexte(q, reponses[q.id])}</dd>
            </Fragment>
          ))}
        </dl>
      </details>
      <div class="boutons">
        <button type="button" class="bouton bouton-ligne" onClick={() => setEdition(true)}>
          {moi ? 'Corriger mes réponses' : 'Corriger ses réponses'}
        </button>
      </div>
      <p class="discret petit">
        Les informations protégées (santé, contacts d’urgence…) ne sont visibles que par les responsables qui en ont
        besoin, et effacées après le pèlerinage.
      </p>
    </div>
  );
}

function Modifier({ donnees, membre, prive, questions, moi, fermer }) {
  const [modifs, setModifs] = useState({});
  const [erreurs, setErreurs] = useState({});
  const [msg, setMsg] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const reponses = { ...reponsesDe(membre, prive), ...modifs };
  const triees = questionsTriees(questions);

  const enregistrer = async (e) => {
    e.preventDefault();
    const err = erreursPersonne(triees, { groupe: membre.groupe, reponses });
    setErreurs(err);
    if (Object.keys(err).length) return setMsg('Il manque des réponses : elles sont signalées en rouge.');
    const { membre: m, prive: p } = versFiche(triees, membre.groupe, reponses);
    setEnvoi(true);
    try {
      await donnees.modifierMesReponses(membre.id, { tel: m.tel ?? '', email: m.email ?? membre.email ?? '', reponses: m.reponses, volontaireChef: m.volontaireChef }, p);
      fermer(true);
    } catch (er) {
      setMsg(er.message);
      setEnvoi(false);
    }
  };

  return (
    <form class="carte formulaire espace-modifier" onSubmit={enregistrer} noValidate>
      <h3>{moi ? 'Corriger mes réponses' : `Corriger les réponses de ${membre.prenom}`}</h3>
      <p class="discret">Pour changer un nom ou une date de naissance, écrivez au secrétariat.</p>
      {msg && <p class="alerte">{msg}</p>}
      {triees
        .filter((q) => q.type !== 'info' && estVisible(q, membre.groupe, reponses))
        .map((q) => (
          <ChampQuestion
            key={q.id}
            q={q}
            valeur={reponses[q.id]}
            erreur={erreurs[q.id]}
            verrouille={VERROUILLEES.includes(q.id) || (q.type === 'signature' && !!prive[q.id])}
            changer={(v) => setModifs({ ...modifs, [q.id]: v })}
          />
        ))}
      <div class="boutons">
        <button class="bouton" disabled={envoi}>
          {envoi ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <button type="button" class="bouton bouton-ligne" onClick={() => fermer(false)}>
          Annuler
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Inviter, application                                                */
/* ------------------------------------------------------------------ */

function Inviter({ session }) {
  const [copie, setCopie] = useState(false);
  // Lien d'inscription à son nom : l'ami voit « Bernadette vous invite », et l'invitation est comptée.
  const lien = session.payeurSeul ? `${ADRESSE_APP}/inscription` : lienInscription(ADRESSE_APP, session.id, session.prenom);
  const texte = 'Je pars en pèlerinage sur le chemin du Ciel, les 7, 8 et 9 mai 2027, à travers l’Alsace. Venez marcher avec moi !';
  const amis = Number(session.amisInscrits) || 0;
  const partager = async () => {
    try {
      if (navigator.share) await navigator.share({ text: texte, url: lien });
      else open(`https://wa.me/?text=${encodeURIComponent(`${texte} ${lien}`)}`, '_blank', 'noopener');
    } catch {
      // partage annulé
    }
  };
  const copier = () =>
    navigator.clipboard?.writeText(lien).then(() => {
      setCopie(true);
      setTimeout(() => setCopie(false), 2500);
    });

  return (
    <section id="inviter" class="espace-section">
      <h2>Inviter des amis</h2>
      <div class="carte">
        <p>
          Envoyez votre invitation personnelle : vos amis arrivent sur le formulaire d’inscription, avec votre nom.
          {amis > 0 && (
            <strong>
              {' '}
              Déjà {amis} {amis > 1 ? 'amis inscrits' : 'ami inscrit'} grâce à vous, merci !
            </strong>
          )}
        </p>
        <div class="boutons">
          <button type="button" class="bouton" onClick={partager}>
            Partager mon invitation
          </button>
          <a class="bouton bouton-ligne" href={`https://wa.me/?text=${encodeURIComponent(`${texte} ${lien}`)}`} target="_blank" rel="noopener">
            WhatsApp
          </a>
          <a class="bouton bouton-ligne" href={`mailto:?subject=${encodeURIComponent('Venez au pèlerinage Himmelsweg')}&body=${encodeURIComponent(`${texte}\n\n${lien}`)}`}>
            E-mail
          </a>
          <button type="button" class="bouton bouton-ligne" onClick={copier}>
            {copie ? 'Lien copié' : 'Copier le lien'}
          </button>
        </div>
      </div>
    </section>
  );
}

function Application({ donnees }) {
  const [msg, setMsg] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const ouvrir = async () => {
    setEnvoi(true);
    setMsg('');
    try {
      location.href = await donnees.lienApp();
    } catch (e) {
      setMsg(e.message);
      setEnvoi(false);
    }
  };
  return (
    <section id="application" class="espace-section">
      <h2>L’application</h2>
      <div class="carte espace-app">
        <p>
          L’application du pèlerinage vous est ouverte : carte du parcours, outils de votre équipe, notifications, et tout
          ce qui fonctionne sans réseau pendant la marche.
        </p>
        {msg && <p class="alerte">{msg}</p>}
        <button type="button" class="bouton" onClick={ouvrir} disabled={envoi}>
          {envoi ? 'Ouverture…' : 'Ouvrir l’application'}
        </button>
      </div>
    </section>
  );
}
