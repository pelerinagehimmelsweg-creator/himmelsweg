// Admins : inviter des personnes (futur pèlerin, membre d'équipe, administrateur) et désigner
// la présidente et l'aumônier parmi les inscrits. Les droits sont revérifiés par firebase/firestore.rules.
import { useState } from 'preact/hooks';
import { useAbonnement } from '../composants/base.jsx';
import { GROUPES, nomRole } from '../donnees/modele.js';
import {
  RESPONSABLES,
  ROLES_INVITATION,
  TYPES_INVITATION,
  emailValide,
  emailsResponsables,
  lienInscription,
  majSignaturesSite,
  nomPropose,
  peutChangerResponsables,
  titreDe,
} from '../donnees/responsables.js';
import { useResponsables } from './contenus.jsx';

const nomComplet = (m) => `${m.prenom ?? ''} ${m.nom ?? ''}`.trim();
const parNom = (a, b) => nomComplet(a).localeCompare(nomComplet(b), 'fr');
const quand = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '');

/** Qui signe l'invitation : « Sarah du Bourg, présidente du pèlerinage », sinon le nom de l'admin. */
export function signataire(resp, session) {
  const t = titreDe(resp, session?.email);
  if (t) return `${resp[t].nom}, ${RESPONSABLES[t].titre} du pèlerinage`;
  return `${session?.prenom ?? ''} ${session?.nom ?? ''}`.trim();
}

function Retour({ vers }) {
  return (
    <a class="retour" href={vers}>
      ← Retour
    </a>
  );
}

/* ------------------------------------------------------------------ */
/* Inviter                                                             */
/* ------------------------------------------------------------------ */

const TYPE_COURT = { pelerin: 'futur pèlerin', equipe: 'équipe', admin: 'administrateur' };
const VIDE = { prenom: '', nom: '', email: '', groupe: '', roles: [], membreId: '', qui: 'nouveau' };

export function AdminInviter({ donnees, session, type: typeDepart }) {
  const resp = useResponsables(donnees);
  const membres = useAbonnement((cb) => donnees.ecouterMembres(cb), [donnees], []);
  const invitations = useAbonnement((cb) => donnees.ecouterInvitations(cb), [donnees], []);
  const [type, setType] = useState(TYPES_INVITATION[typeDepart] ? typeDepart : 'pelerin');
  const [f, setF] = useState(VIDE);
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [resultat, setResultat] = useState(null);
  const champ = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  const inscrits = membres.filter((m) => m.statut !== 'en_attente').sort(parNom);
  const choisi = f.qui === 'inscrit' ? inscrits.find((m) => m.id === f.membreId) : null;
  const de = signataire(resp, session);

  const changerType = (t) => {
    setType(t);
    setErreur('');
    setResultat(null);
  };
  const basculerRole = (r) => setF({ ...f, roles: f.roles.includes(r) ? f.roles.filter((x) => x !== r) : [...f.roles, r] });

  const envoyer = async (e) => {
    e.preventDefault();
    setErreur('');
    const email = (choisi ? f.email || choisi.email || '' : f.email).trim().toLowerCase();
    const prenom = choisi ? choisi.prenom ?? '' : f.prenom.trim();
    const nom = choisi ? choisi.nom ?? '' : f.nom.trim();
    if (type === 'equipe' && f.qui === 'inscrit' && !choisi) return setErreur('Choisissez la personne parmi les inscrits.');
    if (!choisi && !prenom) return setErreur('Écrivez au moins le prénom.');
    if (type === 'admin' && !emailValide(email)) return setErreur('Un administrateur reçoit son lien de connexion par e-mail : son adresse est indispensable.');
    if (email && !emailValide(email)) return setErreur('Cette adresse e-mail ne semble pas valable.');
    if (type === 'equipe' && !f.roles.length) return setErreur('Choisissez au moins une équipe.');
    if (type === 'equipe' && f.qui === 'nouveau' && !f.groupe) return setErreur('Indiquez s’il s’agit d’un homme ou d’une femme (chapitres non mixtes).');

    setEnvoi(true);
    try {
      let lien;
      let id;
      let note = '';
      const base = { type, prenom, nom, email, roles: type === 'equipe' ? f.roles : [] };
      if (type === 'pelerin') {
        id = await donnees.enregistrerInvitation(base);
        lien = lienInscription(location.origin, id, de.split(',')[0]);
      } else if (type === 'equipe') {
        let membreId = choisi?.id;
        if (choisi) {
          await donnees.modifierMembre(choisi.id, { roles: [...new Set([...(choisi.roles ?? []), ...f.roles])] });
        } else {
          // Personne qui ne marche pas forcément : fiche sans le rôle « pèlerin », avec ses équipes.
          membreId = await donnees.ajouterMembre({ prenom, nom, email, groupe: f.groupe, roles: f.roles, statut: 'inscrit' }, {});
        }
        lien = await donnees.lienPersonnel(membreId);
        id = await donnees.enregistrerInvitation({ ...base, membreId });
      } else {
        const nouveau = await donnees.ajouterAdmin({ email, nom: `${prenom} ${nom}`.trim() });
        if (!nouveau) note = 'Cette adresse était déjà administratrice.';
        id = await donnees.enregistrerInvitation(base);
      }

      let emailEnvoye = false;
      let emailErreur = '';
      if (type === 'admin') {
        // Son lien de connexion part directement par e-mail ; il n'est jamais affiché ici (usage unique, à son nom).
        try {
          await donnees.envoyerLienAdmin(email, de, { invitation: true, prenom });
          emailEnvoye = true;
          await donnees.modifierInvitation(id, { emailEnvoye: true });
        } catch (er) {
          emailErreur = er.message;
        }
      } else if (email) {
        try {
          await donnees.envoyerEmailInvitation({ type, email, prenom, de, equipe: f.roles.map(nomRole).join(', '), lien });
          emailEnvoye = true;
          await donnees.modifierInvitation(id, { emailEnvoye: true });
        } catch (er) {
          emailErreur = er.message;
        }
      }
      setResultat({ type, prenom, email, lien, emailEnvoye, emailErreur, note });
      setF(VIDE);
      scrollTo({ top: 0, behavior: 'smooth' });
    } catch (er) {
      setErreur(er.message);
    }
    setEnvoi(false);
  };

  return (
    <>
      <Retour vers="#/admin/messages" />
      <h1>Inviter des personnes</h1>
      <p class="discret">
        L’invitation part par e-mail au nom du secrétariat
        {type === 'admin' ? ', avec le lien de connexion de l’administrateur.' : ', et vous obtenez aussi un lien à envoyer vous-même.'}
      </p>

      {resultat && <ResultatInvitation r={resultat} de={de} fermer={() => setResultat(null)} />}

      <div class="types-invitation" role="radiogroup" aria-label="Qui invitez-vous ?">
        {Object.entries(TYPES_INVITATION).map(([id, t]) => (
          <label key={id} class={type === id ? 'choisi' : ''}>
            <input type="radio" name="type-invitation" checked={type === id} onChange={() => changerType(id)} />
            <strong>{t.nom}</strong>
            <span>{t.detail}</span>
          </label>
        ))}
      </div>

      <form class="formulaire carte" onSubmit={envoyer} noValidate>
        {erreur && <p class="alerte">{erreur}</p>}
        {type === 'equipe' && (
          <div class="pilules" role="radiogroup" aria-label="La personne est-elle inscrite ?">
            <label>
              <input type="radio" name="qui" checked={f.qui === 'nouveau'} onChange={() => setF({ ...f, qui: 'nouveau', membreId: '' })} /> Nouvelle personne
            </label>
            <label>
              <input type="radio" name="qui" checked={f.qui === 'inscrit'} onChange={() => setF({ ...f, qui: 'inscrit' })} /> Déjà inscrite comme pèlerin
            </label>
          </div>
        )}

        {f.qui === 'inscrit' && type === 'equipe' ? (
          <label>
            Personne inscrite
            <select value={f.membreId} onChange={(e) => setF({ ...f, membreId: e.currentTarget.value, email: '' })}>
              <option value="">Choisir…</option>
              {['F', 'H'].map((g) => (
                <optgroup key={g} label={GROUPES[g]}>
                  {inscrits
                    .filter((m) => m.groupe === g)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {nomComplet(m)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
        ) : (
          <div class="deux">
            <label>
              Prénom
              <input value={f.prenom} onInput={champ('prenom')} autocomplete="off" maxLength="40" />
            </label>
            <label>
              Nom
              <input value={f.nom} onInput={champ('nom')} autocomplete="off" maxLength="60" />
            </label>
          </div>
        )}

        <label>
          Adresse e-mail
          <input
            type="email"
            value={choisi && !f.email ? choisi.email ?? '' : f.email}
            onInput={champ('email')}
            placeholder={type === 'admin' ? 'prenom.nom@gmail.com' : 'Facultatif : sans e-mail, envoyez le lien vous-même'}
            autocomplete="off"
          />
        </label>
        {type === 'admin' && <small class="aide">Il reçoit à cette adresse, depuis secretariat@himmelsweg.fr, son lien admin : un seul lien, valable sur tous ses appareils.</small>}

        {type === 'equipe' && (
          <>
            {f.qui === 'nouveau' && (
              <fieldset class="champ">
                <legend class="libelle">Homme ou femme</legend>
                <div class="pilules">
                  {Object.entries(GROUPES).map(([g, t]) => (
                    <label key={g}>
                      <input type="radio" name="groupe" checked={f.groupe === g} onChange={() => setF({ ...f, groupe: g })} /> {t}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <fieldset class="champ">
              <legend class="libelle">Équipe</legend>
              <div class="pilules">
                {ROLES_INVITATION.map((r) => (
                  <label key={r}>
                    <input type="checkbox" checked={f.roles.includes(r)} onChange={() => basculerRole(r)} /> {nomRole(r)}
                  </label>
                ))}
              </div>
              <small class="aide">Chef de chapitre et adjoint sécurité : rangez ensuite la personne dans un chapitre (Chapitres et équipes).</small>
            </fieldset>
          </>
        )}

        <p class="discret">Signée : {de || 'le secrétariat'}</p>
        <div class="actions">
          <button class="bouton" disabled={envoi}>
            {envoi ? 'Envoi…' : 'Inviter'}
          </button>
        </div>
      </form>

      <section class="carte">
        <h2>Invitations envoyées</h2>
        {invitations.length === 0 ? (
          <p class="discret">Aucune pour l’instant.</p>
        ) : (
          <ul class="liste-simple">
            {invitations.slice(0, 30).map((i) => (
              <li key={i.id}>
                <strong>{`${i.prenom ?? ''} ${i.nom ?? ''}`.trim() || i.email}</strong>
                <span class="discret">
                  {' '}
                  · {TYPE_COURT[i.type] ?? i.type}
                  {i.roles?.length ? ` (${i.roles.map(nomRole).join(', ')})` : ''} · {quand(i.le)}
                  {i.emailEnvoye ? ' · e-mail envoyé' : ' · lien seulement'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function messagePartage(r, de) {
  if (r.type === 'pelerin') return `${de.split(',')[0]} vous invite au pèlerinage Himmelsweg, trois jours de marche et de prière en Alsace, les 7, 8 et 9 mai 2027. Pour vous inscrire : ${r.lien}`;
  if (r.type === 'equipe') return `Voici votre lien personnel vers l’application du pèlerinage Himmelsweg (merci de ne pas le transmettre) : ${r.lien}`;
  return '';
}

function ResultatInvitation({ r, de, fermer }) {
  const [copie, setCopie] = useState(false);
  const message = messagePartage(r, de);
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopie(true);
    } catch {}
  };
  const partager = async () => {
    try {
      await navigator.share({ text: message });
    } catch {}
  };
  return (
    <section class="carte resultat-invitation" role="status">
      <div class="carte-titre">
        <h2>{r.prenom ? `${r.prenom} est invité` : 'Invitation prête'}</h2>
        <button type="button" class="lien-bouton" onClick={fermer}>
          Fermer
        </button>
      </div>
      {r.note && <p>{r.note}</p>}
      {r.emailEnvoye && <p class="info">E-mail envoyé à {r.email} depuis secretariat@himmelsweg.fr.</p>}
      {r.type === 'admin' && !r.emailEnvoye && (
        <p class="alerte">L’e-mail n’est pas parti ({r.emailErreur}). Réessayez avec « Renvoyer son lien » dans Réglages → Présidente, aumônier et admins.</p>
      )}
      {r.type === 'admin' && r.emailEnvoye && <p class="discret">Il contient son lien admin, qui marche sur tous ses appareils.</p>}
      {r.type !== 'admin' && r.email && !r.emailEnvoye && <p class="alerte">L’e-mail n’est pas parti ({r.emailErreur}). Envoyez le lien ci-dessous vous-même.</p>}
      {r.type !== 'admin' && (
        <>
          {!r.email && <p>Pas d’adresse e-mail : envoyez ce lien vous-même.</p>}
          <p class="lien-invitation">{r.lien}</p>
          <div class="actions">
            {typeof navigator.share === 'function' && (
              <button type="button" class="bouton" onClick={partager}>
                Partager
              </button>
            )}
            <a class="bouton secondaire" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener">
              WhatsApp
            </a>
            <a class="bouton secondaire" href={`sms:?&body=${encodeURIComponent(message)}`}>
              SMS
            </a>
            <button type="button" class="bouton secondaire" onClick={copier}>
              {copie ? 'Copié' : 'Copier le message'}
            </button>
          </div>
        </>
      )}
      {r.type === 'equipe' && <p class="discret">Ce lien ouvre l’app au nom de la personne : ne l’envoyez qu’à elle.</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Présidente, aumônier et administrateurs                            */
/* ------------------------------------------------------------------ */

export function AdminResponsables({ donnees, session }) {
  const resp = useResponsables(donnees);
  const membres = useAbonnement((cb) => donnees.ecouterMembres(cb), [donnees], []);
  const admins = useAbonnement((cb) => donnees.ecouterAdmins(cb), [donnees], []);
  const [edition, setEdition] = useState(null);
  const [msg, setMsg] = useState('');
  const peutChanger = peutChangerResponsables(resp, session.email);
  const emails = emailsResponsables(resp);
  const monEmail = session.email?.toLowerCase();

  const [envoiLien, setEnvoiLien] = useState(null);
  const envoyerLien = async (a) => {
    setEnvoiLien(a.id);
    setMsg('');
    try {
      await donnees.envoyerLienAdmin(a.id, signataire(resp, session));
      setMsg(`Lien admin renvoyé à ${a.id === monEmail ? 'votre adresse' : a.nom || a.id}, depuis secretariat@himmelsweg.fr. C’est toujours le même lien, valable sur tous ses appareils.`);
    } catch (e) {
      setMsg(e.message);
    }
    setEnvoiLien(null);
  };

  const retirer = async (a) => {
    if (!confirm(`Retirer ${a.nom || a.id} des administrateurs ?`)) return;
    try {
      await donnees.retirerAdmin(a.id);
      setMsg(`${a.nom || a.id} n’est plus administrateur.`);
    } catch (e) {
      setMsg(e.message);
    }
  };

  if (edition) {
    return (
      <DesignerResponsable
        donnees={donnees}
        quoi={edition}
        resp={resp}
        membres={membres}
        fermer={(texte) => {
          setEdition(null);
          if (texte) setMsg(texte);
        }}
      />
    );
  }

  return (
    <>
      <Retour vers="#/admin/reglages" />
      <h1>Présidente, aumônier et admins</h1>
      {msg && <p class="info">{msg}</p>}
      <p class="discret">
        La présidente et l’aumônier sont administrateurs. Leur nom signe les textes de l’accueil, les notifications et, sur le site, la lettre aux
        entreprises.
      </p>

      {Object.entries(RESPONSABLES).map(([quoi, r]) => {
        const p = resp[quoi];
        const m = p?.membreId ? membres.find((x) => x.id === p.membreId) : null;
        return (
          <section class="carte responsable" key={quoi}>
            <div class="carte-titre">
              <h2>{r.libelle}</h2>
              {peutChanger && (
                <button type="button" class="lien-bouton" onClick={() => setEdition(quoi)}>
                  {p ? 'Changer' : 'Désigner'}
                </button>
              )}
            </div>
            {p ? (
              <>
                <p class="responsable-nom">{p.nom}</p>
                <p class="discret">
                  {p.email}
                  {m ? ` · inscrit${m.groupe === 'F' ? 'e' : ''} au pèlerinage${nomComplet(m) !== p.nom ? ` (${nomComplet(m)})` : ''}` : p.membreId ? '' : ' · pas inscrit au pèlerinage'}
                </p>
              </>
            ) : (
              <p class="discret">Personne n’est encore désigné.</p>
            )}
          </section>
        );
      })}
      {!peutChanger && <p class="discret">Seules la présidente et l’aumônier peuvent changer ce réglage.</p>}

      <section class="carte">
        <div class="carte-titre">
          <h2>Administrateurs</h2>
          <a class="lien-bouton" href="#/admin/inviter/admin">
            Inviter
          </a>
        </div>
        <ul class="liste-simple">
          {[...admins]
            .sort((a, b) => (a.nom || a.id).localeCompare(b.nom || b.id, 'fr'))
            .map((a) => {
              const titre = titreDe(resp, a.id);
              const protege = a.id === monEmail || emails.includes(a.id);
              return (
                <li key={a.id} class="ligne-admin">
                  <span>
                    <strong>{a.nom || a.id}</strong>
                    {titre && <span class="badge-titre">{RESPONSABLES[titre].libelle}</span>}
                    {a.id === monEmail && <span class="discret"> (vous)</span>}
                    <br />
                    <span class="discret">{a.id}</span>
                  </span>
                  <span class="actions-admin">
                    <button type="button" class="lien-bouton" disabled={envoiLien === a.id} onClick={() => envoyerLien(a)}>
                      {envoiLien === a.id ? 'Envoi…' : a.id === monEmail ? 'M’envoyer mon lien' : 'Renvoyer son lien'}
                    </button>
                    {!protege && (
                      <button type="button" class="lien-bouton danger" onClick={() => retirer(a)}>
                        Retirer
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
        </ul>
        <p class="discret">
          Chaque administrateur a un seul lien admin, envoyé par e-mail depuis secretariat@himmelsweg.fr. Il marche sur tous ses appareils, tant
          qu’il est dans cette liste. S’il l’a perdu, « Renvoyer son lien » lui renvoie le même.
          Les adresses ajoutées dans la console Firebase apparaissent aussi ici.
        </p>
      </section>
    </>
  );
}

function DesignerResponsable({ donnees, quoi, resp, membres, fermer }) {
  const r = RESPONSABLES[quoi];
  const actuel = resp[quoi];
  const [membreId, setMembreId] = useState(actuel?.membreId ?? '');
  const [nom, setNom] = useState(actuel?.nom ?? '');
  const [email, setEmail] = useState(actuel?.email ?? '');
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const inscrits = membres.filter((m) => m.statut !== 'en_attente').sort(parNom);
  // La présidente est cherchée d'abord chez les femmes, l'aumônier chez les hommes.
  const groupes = quoi === 'presidente' ? ['F', 'H'] : ['H', 'F'];

  const choisir = (id) => {
    setMembreId(id);
    const m = inscrits.find((x) => x.id === id);
    if (m) {
      setNom(nomPropose(quoi, m));
      setEmail(m.email ?? '');
    }
  };

  const enregistrer = async (e) => {
    e.preventDefault();
    if (quoi === 'presidente' && !membreId) return setErreur('Choisissez la présidente parmi les inscrits.');
    if (!nom.trim()) return setErreur('Écrivez le nom tel qu’il doit signer.');
    if (!emailValide(email)) return setErreur('L’adresse e-mail est indispensable : c’est avec elle qu’on se connecte comme administrateur.');
    setEnvoi(true);
    try {
      const personne = { nom: nom.trim(), email: email.trim().toLowerCase(), membreId: membreId || null };
      await donnees.designerResponsable(quoi, personne);
      let site = '';
      try {
        site = await majSignaturesSite(donnees, { ...resp, [quoi]: personne });
      } catch (er) {
        site = `Le site n’a pas pu être mis à jour (${er.message}). Réessayez plus tard depuis cet écran.`;
      }
      fermer(`${personne.nom} est ${r.titre} du pèlerinage et administrat${quoi === 'presidente' ? 'rice' : 'eur'} de l’app. ${site}`);
    } catch (er) {
      setErreur(er.message);
      setEnvoi(false);
    }
  };
  const retirer = async () => {
    if (!confirm(`Retirer ${actuel.nom} comme ${r.titre} ? Cette personne reste administratrice.`)) return;
    try {
      await donnees.designerResponsable(quoi, null);
      fermer(`Plus de ${r.titre} désigné${quoi === 'presidente' ? 'e' : ''}.`);
    } catch (er) {
      setErreur(er.message);
    }
  };

  return (
    <form class="formulaire" onSubmit={enregistrer} noValidate>
      <button type="button" class="retour lien-bouton" onClick={() => fermer()}>
        ← Retour
      </button>
      <h1>{quoi === 'presidente' ? 'Choisir la présidente' : 'Choisir l’aumônier'}</h1>
      {erreur && <p class="alerte">{erreur}</p>}
      <label>
        Parmi les inscrits
        <select value={membreId} onChange={(e) => choisir(e.currentTarget.value)}>
          <option value="">{quoi === 'aumonier' ? 'Pas inscrit au pèlerinage' : 'Choisir…'}</option>
          {groupes.map((g) => (
            <optgroup key={g} label={GROUPES[g]}>
              {inscrits
                .filter((m) => m.groupe === g)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {nomComplet(m)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label>
        Nom pour signer
        <input value={nom} onInput={(e) => setNom(e.currentTarget.value)} maxLength="60" placeholder={quoi === 'presidente' ? 'Sarah du Bourg' : 'Abbé Molin'} />
      </label>
      <small class="aide">Il apparaît sous les textes, les notifications et la lettre aux entreprises.</small>
      <label>
        Adresse e-mail
        <input type="email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} autocomplete="off" />
      </label>
      <small class="aide">
        {quoi === 'presidente' ? 'Elle' : 'Il'} devient administrat{quoi === 'presidente' ? 'rice' : 'eur'} et se connecte avec le lien envoyé à cette adresse
        (« Renvoyer son lien » dans la liste des administrateurs). Son lien personnel de pèlerin continue de marcher.
      </small>
      <div class="actions">
        <button class="bouton" disabled={envoi}>
          {envoi ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <button type="button" class="bouton secondaire" onClick={() => fermer()}>
          Annuler
        </button>
        {actuel && (
          <button type="button" class="lien-bouton danger" onClick={retirer}>
            Retirer
          </button>
        )}
      </div>
    </form>
  );
}
