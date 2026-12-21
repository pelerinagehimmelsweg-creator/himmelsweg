// Espace admin : ses onglets (Tableau de bord, Pèlerins, Messages, Site, Réglages) et le bouton
// qui fait passer de l'espace pèlerin à l'espace admin pour les admins aussi inscrits.
import { useState } from 'preact/hooks';
import { useAbonnement } from '../composants/base.jsx';
import { CONFIG_DEPART } from '../donnees/questionnaire.js';
import { LIENS } from '../donnees/modele.js';
import { RESPONSABLES, titreDe } from '../donnees/responsables.js';
import { useResponsables } from './contenus.jsx';
import { ActiverNotifications, ReglageAlerte } from './equipe.jsx';
import { ReglageInvitation, ReglageSoutien } from './soutien.jsx';

const CLE_ESPACE = 'himmelsweg-espace';

/** L'espace ouvert la dernière fois ('pelerin' ou 'admin'), gardé sur ce téléphone. */
export function espaceMemorise() {
  try {
    return localStorage.getItem(CLE_ESPACE) === 'pelerin' ? 'pelerin' : 'admin';
  } catch {
    return 'admin';
  }
}
export function memoriserEspace(e) {
  try {
    localStorage.setItem(CLE_ESPACE, e);
  } catch {}
}

export const ONGLETS_ADMIN = [
  { id: 'admin', nom: 'Tableau', icone: 'tableau' },
  { id: 'pelerins', nom: 'Pèlerins', icone: 'pelerins' },
  { id: 'admin/messages', nom: 'Messages', icone: 'messages' },
  { id: 'admin/site', nom: 'Site', icone: 'site' },
  { id: 'admin/reglages', nom: 'Réglages', icone: 'reglages' },
];

/** Onglet admin actif d'après l'adresse (#/admin/inscriptions → Tableau, #/admin/inviter → Messages…). */
export function ongletAdminDe(page, sous) {
  if (page === 'pelerins' || page === 'equipe' || (page === 'admin' && sous === 'organisation')) return 'pelerins';
  if (page === 'admin' && ['messages', 'notification', 'email', 'inviter', 'recommandations'].includes(sous)) return 'admin/messages';
  if (['infos', 'prier'].includes(page)) return 'admin/messages';
  if (page === 'admin' && (sous === 'site' || sous === 'espace')) return 'admin/site';
  if (page === 'moi' || (page === 'admin' && ['reglages', 'responsables', 'questionnaire'].includes(sous))) return 'admin/reglages';
  return 'admin';
}

/** Bouton en haut de l'app : Espace pèlerin ⇄ Espace admin. */
export function BoutonEspace({ espace, changer }) {
  const vers = espace === 'admin' ? 'pelerin' : 'admin';
  return (
    <button type="button" class={`bouton-espace ${espace}`} onClick={() => changer(vers)} aria-label={`Passer à l’espace ${vers === 'admin' ? 'admin' : 'pèlerin'}`}>
      <span class={espace === 'pelerin' ? 'actif' : ''}>Pèlerin</span>
      <span class={espace === 'admin' ? 'actif' : ''}>Admin</span>
    </button>
  );
}

function Tuile({ href, titre, texte, compte }) {
  return (
    <a class="tuile" href={href}>
      <strong>
        {titre}
        {compte ? <span class="compte-tuile">{compte}</span> : null}
      </strong>
      <span>{texte}</span>
    </a>
  );
}

export function AdminTableau({ donnees, session }) {
  const dossiers = useAbonnement((cb) => donnees.ecouterDossiers(cb), [donnees], []);
  const alertes = useAbonnement((cb) => donnees.ecouterAlertes(cb), [donnees], []);
  const resp = useResponsables(donnees);
  const regle = (d) => ['paye', 'gratuit', 'valide_main'].includes(d.statut);
  const personnes = (f) => dossiers.filter(f).reduce((s, d) => s + (d.membres?.length ?? 0), 0);
  const montant = dossiers.filter(regle).reduce((s, d) => s + (d.montant ?? 0), 0);
  const attente = dossiers.filter((d) => d.statut === 'en_attente').length;
  const aValider = dossiers.filter((d) => d.statut === 'a_valider').length;
  const ouvertes = alertes.filter((a) => !a.traitee).length;
  const titre = titreDe(resp, session.email);

  return (
    <>
      <h1>Tableau de bord</h1>
      <p class="discret">
        {`${session.prenom ?? ''} ${session.nom ?? ''}`.trim()}
        {titre ? ` · ${RESPONSABLES[titre].libelle} du pèlerinage` : ' · Administrateur'}
      </p>
      {aValider > 0 && (
        <a class="encart" href="#/admin/inscriptions">
          {aValider} inscription{aValider > 1 ? 's' : ''} gratuite{aValider > 1 ? 's' : ''} à confirmer
        </a>
      )}
      {ouvertes > 0 && (
        <a class="encart alerte-encart" href="#/equipe/alertes">
          {ouvertes} alerte{ouvertes > 1 ? 's' : ''} accident en cours
        </a>
      )}
      <OuvertureInscriptions donnees={donnees} />
      <div class="chiffres">
        <div>
          <strong>{personnes(regle)}</strong>
          <span>inscrits confirmés</span>
        </div>
        <div>
          <strong>{attente}</strong>
          <span>paiement{attente > 1 ? 's' : ''} en attente</span>
        </div>
        <div>
          <strong>{(montant / 100).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} €</strong>
          <span>reçus</span>
        </div>
      </div>
      <h2>Inscriptions</h2>
      <div class="tuiles">
        <Tuile href="#/admin/inscriptions" titre="Inscriptions et paiements" texte="Dossiers, relances, chèques et espèces" compte={attente} />
        <Tuile href="#/admin/cadeaux" titre="Cartes cadeaux" texte="Places offertes, codes, envois" />
        <Tuile href="#/admin/organisation" titre="Chapitres et équipes" texte="Répartir les pèlerins, valider les chefs" />
        <Tuile href="#/equipe" titre="Outils des équipes" texte="Repas, logistique, parcours, discussions" />
      </div>
      <h2>Pendant et après</h2>
      <div class="tuiles">
        <Tuile href="#/carte" titre="Carte" texte="Parcours, repères, position des chefs" />
        <Tuile href="#/photos" titre="Photos à trier" texte="Garder ou écarter les photos déposées" />
        <Tuile href="#/admin/bilan" titre="Questionnaire de fin" texte="Réponses et témoignages" />
        <Tuile href="#/accueil" titre="Accueil des pèlerins" texte="Ce que voit un pèlerin, avant, pendant, après" />
      </div>
    </>
  );
}

/** Inscriptions ouvertes ou fermées, en un geste depuis le tableau de bord. */
function OuvertureInscriptions({ donnees }) {
  const config = useAbonnement((cb) => donnees.ecouterConfig(cb), [donnees], undefined);
  const [msg, setMsg] = useState('');
  const [envoi, setEnvoi] = useState(false);
  if (!config) return null;
  const ouverte = !!config.ouverte;
  const reglementParDefaut = !config.reglement?.trim() || config.reglement === CONFIG_DEPART.reglement;
  const basculer = async () => {
    const question = ouverte
      ? 'Fermer les inscriptions ? Le formulaire ne sera plus accessible ; les inscriptions déjà faites ne changent pas.'
      : `Ouvrir les inscriptions ? Le formulaire sera accessible à tous depuis himmelsweg.fr.${reglementParDefaut ? '\n\nAttention : le règlement n’a pas encore été écrit (Réglages → Questionnaire et tarifs).' : ''}`;
    if (!confirm(question)) return;
    setEnvoi(true);
    try {
      await donnees.enregistrerConfig({ ...config, ouverte: !ouverte });
      setMsg(ouverte ? 'Inscriptions fermées.' : 'Inscriptions ouvertes.');
    } catch (e) {
      setMsg(e.message);
    } finally {
      setEnvoi(false);
    }
  };
  return (
    <section class={`carte ouverture ${ouverte ? 'ouverture-oui' : 'ouverture-non'}`}>
      <div>
        <strong>{ouverte ? 'Inscriptions ouvertes' : 'Inscriptions fermées'}</strong>
        <span class="discret">
          {ouverte ? 'Le formulaire est accessible depuis himmelsweg.fr.' : 'Personne ne peut s’inscrire pour le moment.'}
          {!ouverte && reglementParDefaut ? ' Pensez d’abord à écrire le règlement.' : ''}
        </span>
        {msg && (
          <span class="discret" role="status">
            {msg}
          </span>
        )}
      </div>
      <button type="button" class={`bouton petit ${ouverte ? 'secondaire' : ''}`} onClick={basculer} disabled={envoi}>
        {ouverte ? 'Fermer' : 'Ouvrir'}
      </button>
    </section>
  );
}

export function AdminMessages() {
  return (
    <>
      <h1>Messages</h1>
      <div class="tuiles">
        <Tuile href="#/admin/email" titre="Envoyer un e-mail" texte="Depuis le secrétariat : à tous, un chapitre, une équipe, les non payés" />
        <Tuile href="#/admin/notification" titre="Envoyer une notification" texte="Sur les téléphones qui ont l’app" />
        <Tuile href="#/admin/inviter" titre="Inviter des personnes" texte="Futur pèlerin, membre d’équipe, administrateur" />
        <Tuile href="#/admin/recommandations" titre="Recommandations d’entreprises" texte="Laissées sur himmelsweg.fr" />
      </div>
      <h2>Textes de l’app</h2>
      <div class="tuiles">
        <Tuile href="#/accueil" titre="Accueil" texte="Mot de l’aumônier ou de la présidente, merci" />
        <Tuile href="#/infos" titre="Infos" texte="Affaires, horaires, transport" />
        <Tuile href="#/prier" titre="Prier" texte="Chants et prières" />
      </div>
    </>
  );
}

export function AdminReglages({ donnees }) {
  return (
    <>
      <h1>Réglages</h1>
      <div class="tuiles">
        <a class="tuile" href="#/admin/responsables">
          <strong>Présidente, aumônier et admins</strong>
          <span>Qui signe, qui administre</span>
        </a>
        <a class="tuile" href="#/admin/questionnaire">
          <strong>Questionnaire et tarifs</strong>
          <span>Formulaire d’inscription, ouverture</span>
        </a>
      </div>
      <ActiverNotifications donnees={donnees} />
      <ReglageAlerte donnees={donnees} />
      <ReglageSoutien donnees={donnees} />
      <ReglageInvitation donnees={donnees} />
      <section class="carte">
        <h2>Ancien éditeur du site</h2>
        <p class="discret">Pages CMS reste disponible si besoin.</p>
        <a class="lien-bouton" href={LIENS.editeurSite} target="_blank" rel="noopener">
          Ouvrir Pages CMS
        </a>
      </section>
      <div class="actions">
        <button type="button" class="bouton secondaire" onClick={() => donnees.deconnexion()}>
          {donnees.mode === 'demo' ? 'Changer de personne' : 'Se déconnecter'}
        </button>
      </div>
    </>
  );
}
