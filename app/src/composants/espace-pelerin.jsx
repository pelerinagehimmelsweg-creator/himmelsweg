// Espace pèlerin (himmelsweg.fr/mon-espace/) : la page elle-même, partagée entre le site et l'admin de l'app.
// Sur le site, elle s'ouvre avec le lien personnel ; dans l'admin, elle sert d'aperçu (pèlerin fictif ou vrai pèlerin),
// en lecture seule. Ses titres, textes, sections et leur ordre viennent de config/espace (voir donnees/espace.js).
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Texte, useAbonnement } from './base.jsx';
import { ChampQuestion } from './champs.jsx';
import { espaceComplet } from '../donnees/espace.js';
import { joursAvant, momentDu, rubriqueDe } from '../donnees/modele.js';
import { enTexte, erreursPersonne, estVisible, euros, questionsTriees, reponsesDe, versFiche } from '../donnees/questionnaire.js';
import { lienInscription, texteSignature } from '../donnees/responsables.js';

export const ADRESSE_APP = 'https://app.himmelsweg.fr';
const ADRESSE_SITE = 'https://himmelsweg.fr';
const MSG_APERCU = 'Aperçu : rien ne peut être modifié ici.';

/** Réglages de l'espace (config/espace, complétés par les textes d'origine). */
export const useReglagesEspace = (donnees) =>
  espaceComplet(useAbonnement((cb) => (donnees.ecouterEspace ? donnees.ecouterEspace(cb) : (cb({}), () => {})), [donnees], {}));

/* ------------------------------------------------------------------ */
/* Sans session : lien personnel, ou lien perdu renvoyé par e-mail     */
/* ------------------------------------------------------------------ */

export function ConnexionEspace({ donnees, erreur, reglages: r, apercu = false }) {
  const [email, setEmail] = useState('');
  const [etat, setEtat] = useState('');
  const [msg, setMsg] = useState('');
  const envoyer = async (e) => {
    e.preventDefault();
    if (apercu) return setMsg(MSG_APERCU);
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
      {r.connexionSurtitre && <p class="surtitre centre">{r.connexionSurtitre}</p>}
      <h1 class="centre">{r.connexionTitre || 'Mon espace pèlerin'}</h1>
      {erreur && <p class="alerte">{erreur}</p>}
      <section class="carte">
        <h2>Votre lien personnel</h2>
        <Texte texte={r.connexionLien} />
      </section>
      <section class="carte">
        <h2>Lien perdu ?</h2>
        {r.connexionPerdu && <Texte texte={r.connexionPerdu} />}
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
        Pas encore inscrit ? <a href={`${ADRESSE_APP}/inscription`} target={apercu ? '_blank' : undefined} rel="noopener">S’inscrire au pèlerinage</a>
      </p>
      {donnees.mode === 'demo' && !apercu && (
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

/**
 * apercu : vue de l'admin (lecture seule, liens ouverts dans un nouvel onglet).
 * moment : 'avant' | 'pendant' | 'apres', pour l'aperçu ; sinon d'après la date du jour.
 */
export function EspaceConnecte({ donnees, session, reglages: r, apercu = false, moment: momentForce }) {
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
  const moment = momentForce ?? momentDu();
  const textes = (rub) => (contenus ?? []).filter((c) => rubriqueDe(c) === rub);
  const jours = joursAvant();
  const nomChapitre = (id) => chapitres.find((c) => c.id === id)?.nom;
  // Le sommaire reste collé juste sous l'en-tête du site (dont la hauteur change avec l'écran).
  useEffect(() => {
    if (apercu) return;
    const maj = () => {
      const h = document.querySelector('.entete')?.getBoundingClientRect().height ?? 0;
      document.documentElement.style.setProperty('--haut-entete', `${Math.round(h)}px`);
    };
    maj();
    addEventListener('resize', maj);
    return () => removeEventListener('resize', maj);
  }, []);

  // Sections que cette personne voit : réglées visibles, et qui la concernent.
  const concerne = {
    mot: textes(moment === 'apres' ? 'apres' : 'accueil').length > 0,
    fiche: !session.payeurSeul,
    inscrits: autres.length > 0,
    application: session.app === true,
  };
  const sections = r.sections.filter((s) => s.visible && concerne[s.id] !== false);
  const sommaire = sections.filter((s) => s.menu.trim());

  // Dans l'aperçu, la page est dans un cadre : on défile sans changer d'adresse.
  const allerA = (e, id) => {
    if (!apercu) return;
    e.preventDefault();
    e.currentTarget.ownerDocument.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const env = { donnees, session, questions, config, resp, apercu, autres, nomChapitre, textes, contenus, moment, allerA };

  return (
    <div class="espace">
      <header class="espace-tete">
        {r.surtitre && <p class="surtitre">{r.surtitre}</p>}
        <h1>
          {r.bonjour ? `${r.bonjour} ` : ''}
          {session.prenom}
        </h1>
        {!session.payeurSeul && (
          <p class="espace-statut">
            <span class={session.statut === 'en_attente' ? 'espace-attente' : 'espace-ok'}>
              {session.statut === 'en_attente' ? 'Paiement en attente' : 'Inscription confirmée'}
            </span>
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

      {sommaire.length > 0 && (
        <nav class="espace-sommaire" aria-label="Sommaire de mon espace">
          {sommaire.map((s) => (
            <a key={s.id} href={`#${s.id}`} onClick={(e) => allerA(e, s.id)}>
              {s.menu}
            </a>
          ))}
        </nav>
      )}

      {sections.map((s) => (
        <Section key={s.id} s={s} env={env} />
      ))}

      <footer class="espace-pied">
        {r.pied && <Texte texte={r.pied} />}
        <button type="button" class="lien-bouton" onClick={() => !apercu && donnees.deconnexion()} disabled={apercu}>
          {donnees.mode === 'demo' && !apercu ? 'Changer de personne' : 'Me déconnecter de cet appareil'}
        </button>
      </footer>
    </div>
  );
}

function Intro({ s }) {
  return s.intro ? (
    <div class="espace-intro">
      <Texte texte={s.intro} />
    </div>
  ) : null;
}

function Section({ s, env }) {
  const { donnees, session, questions, config, resp, apercu, autres, nomChapitre, textes, contenus, moment, allerA } = env;
  const lien = (chemin) => (apercu ? { href: `${ADRESSE_SITE}${chemin}`, target: '_blank', rel: 'noopener' } : { href: chemin });

  if (s.id === 'mot')
    return (
      <div id="mot" class="espace-mots">
        <Intro s={s} />
        {textes(moment === 'apres' ? 'apres' : 'accueil').map((c) => (
          <TexteSigne key={c.id} c={c} resp={resp} classe="espace-mot" />
        ))}
      </div>
    );

  if (s.id === 'fiche')
    return (
      <section id="fiche" class="espace-section">
        <h2>{s.titre}</h2>
        <Intro s={s} />
        <Fiche donnees={donnees} membre={session} questions={questions} config={config} note={s.note} apercu={apercu} moi />
      </section>
    );

  if (s.id === 'inscrits')
    return (
      <section id="inscrits" class="espace-section">
        <h2>{s.titre}</h2>
        <Intro s={s} />
        {autres.map((m) => (
          <details key={m.id} class="carte espace-personne">
            <summary>
              <strong>{`${m.prenom ?? ''} ${m.nom ?? ''}`.trim()}</strong>
              <span class={m.statut === 'en_attente' ? 'espace-attente' : 'espace-ok'}>
                {m.statut === 'en_attente' ? 'Paiement en attente' : 'Inscription confirmée'}
              </span>
            </summary>
            <Fiche donnees={donnees} membre={m} questions={questions} config={config} chapitre={nomChapitre(m.chapitre)} apercu={apercu} />
          </details>
        ))}
      </section>
    );

  if (s.id === 'infos') {
    const liste = textes('infos');
    return (
      <section id="infos" class="espace-section">
        <h2>{s.titre}</h2>
        <Intro s={s} />
        {contenus === null && <p class="discret">Chargement…</p>}
        {contenus !== null && liste.length === 0 && s.vide && <p class="discret">{s.vide}</p>}
        {liste.length > 2 && (
          <ul class="espace-index">
            {liste.map((c) => (
              <li key={c.id}>
                <a href={`#t-${c.id}`} onClick={(e) => allerA(e, `t-${c.id}`)}>
                  {c.titre}
                </a>
              </li>
            ))}
          </ul>
        )}
        {liste.map((c) => (
          <TexteSigne key={c.id} c={c} resp={resp} />
        ))}
      </section>
    );
  }

  if (s.id === 'prier') {
    const liste = textes('prier');
    return (
      <section id="prier" class="espace-section">
        <h2>{s.titre}</h2>
        <Intro s={s} />
        {contenus !== null && liste.length === 0 && s.vide && <p class="discret">{s.vide}</p>}
        {liste.map((c) => (
          <details key={c.id} class="carte espace-chant" id={`t-${c.id}`}>
            <summary>{c.titre}</summary>
            <Texte texte={c.texte} />
            {texteSignature(resp, c.signature) && <p class="signature-texte">{texteSignature(resp, c.signature)}</p>}
          </details>
        ))}
      </section>
    );
  }

  if (s.id === 'inviter') return <Inviter s={s} session={session} apercu={apercu} />;

  if (s.id === 'soutenir')
    return (
      <section id="soutenir" class="espace-section">
        <h2>{s.titre}</h2>
        <Intro s={s} />
        <div class="espace-deux">
          <a class="carte espace-lien" {...lien('/don/')}>
            <strong>{s.donTitre}</strong>
            <span>{s.donTexte}</span>
          </a>
          <a class="carte espace-lien" {...lien('/boutique/')}>
            <strong>{s.boutiqueTitre}</strong>
            <span>{s.boutiqueTexte}</span>
          </a>
        </div>
      </section>
    );

  if (s.id === 'application') return <Application s={s} donnees={donnees} apercu={apercu} />;
  return null;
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

function Fiche({ donnees, membre, questions, config, moi = false, chapitre, note, apercu }) {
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
              {(membre.prix ?? tarif.montant) > 0 ? `, ${euros(membre.prix ?? tarif.montant)}${membre.statut === 'en_attente' ? '' : ', réglé sur HelloAsso'}` : ', gratuit'}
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
        <p class={apercu ? 'alerte' : 'info'} role="status">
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
        <button type="button" class="bouton bouton-ligne" onClick={() => (apercu ? setMsg(MSG_APERCU) : setEdition(true))}>
          {moi ? 'Corriger mes réponses' : 'Corriger ses réponses'}
        </button>
      </div>
      {moi && note && (
        <div class="discret petit">
          <Texte texte={note} />
        </div>
      )}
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

function Inviter({ s, session, apercu }) {
  const [copie, setCopie] = useState(false);
  // Lien d'inscription à son nom : l'ami voit « Bernadette vous invite », et l'invitation est comptée.
  const lien = session.payeurSeul ? `${ADRESSE_APP}/inscription` : lienInscription(ADRESSE_APP, session.id, session.prenom);
  const texte = s.message;
  const amis = Number(session.amisInscrits) || 0;
  const partager = async () => {
    if (apercu) return;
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
      <h2>{s.titre}</h2>
      <div class="carte">
        <Intro s={s} />
        {amis > 0 && (
          <p>
            <strong>
              Déjà {amis} {amis > 1 ? 'amis inscrits' : 'ami inscrit'} grâce à vous, merci !
            </strong>
          </p>
        )}
        <div class="boutons">
          <button type="button" class="bouton" onClick={partager}>
            Partager mon invitation
          </button>
          <a class="bouton bouton-ligne" href={`https://wa.me/?text=${encodeURIComponent(`${texte} ${lien}`)}`} target="_blank" rel="noopener">
            WhatsApp
          </a>
          <a class="bouton bouton-ligne" href={`mailto:?subject=${encodeURIComponent(s.objet)}&body=${encodeURIComponent(`${texte}\n\n${lien}`)}`}>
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

function Application({ s, donnees, apercu }) {
  const [msg, setMsg] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const ouvrir = async () => {
    if (apercu) return setMsg(MSG_APERCU);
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
      <h2>{s.titre}</h2>
      <div class="carte espace-app">
        <Intro s={s} />
        {msg && <p class="alerte">{msg}</p>}
        <button type="button" class="bouton" onClick={ouvrir} disabled={envoi}>
          {envoi ? 'Ouverture…' : s.bouton || 'Ouvrir l’application'}
        </button>
      </div>
    </section>
  );
}
