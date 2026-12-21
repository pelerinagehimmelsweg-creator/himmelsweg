import { useEffect, useState } from 'preact/hooks';
import { Icone, useAbonnement, useEnLigne } from './composants/base.jsx';
import logo from './composants/logo.png';
import { droits } from './donnees/modele.js';
import { usePartagePosition } from './donnees/partage.js';
import { envoyer as envoyerPhotos } from './donnees/photos.js';
import { Photos } from './ecrans/photos.jsx';
import { PageHelloAsso } from './ecrans/soutien.jsx';
import { Connexion, VersEspace } from './ecrans/connexion.jsx';
import { Rubrique } from './ecrans/contenus.jsx';
import { Accueil } from './ecrans/accueil.jsx';
import { FicheMembre, ListeMembres } from './ecrans/membres.jsx';
import { AdminInscriptions, AdminQuestionnaire } from './ecrans/admin.jsx';
import { AdminBilan, Bilan } from './ecrans/bilan.jsx';
import { AdminRecommandations } from './ecrans/recommandations.jsx';
import { AdminOrganisation } from './ecrans/organisation.jsx';
import { EnvoiNotification, Equipe, voitEquipe } from './ecrans/equipe.jsx';
import { EnvoiEmail } from './ecrans/email.jsx';
import { AdminCadeaux } from './ecrans/cadeaux.jsx';
import { Moi, ModifierMesReponses } from './ecrans/moi.jsx';
import { AdminInviter, AdminResponsables } from './ecrans/responsables.jsx';
import { AdminMessages, AdminReglages, AdminTableau, BoutonEspace, ONGLETS_ADMIN, espaceMemorise, memoriserEspace, ongletAdminDe } from './ecrans/espace-admin.jsx';
import { BanniereNotification } from './composants/banniere.jsx';

// Écrans chargés seulement à leur ouverture : l'éditeur du site (admins) et la carte.
function aLaDemande(charger) {
  return function Ecran(props) {
    const [E, setE] = useState(null);
    const [erreur, setErreur] = useState(false);
    useEffect(() => {
      charger()
        .then((c) => setE(() => c))
        .catch(() => setErreur(true));
    }, []);
    if (erreur) return <p class="alerte">Impossible d’ouvrir cet écran sans réseau. Réessayez une fois connecté.</p>;
    return E ? <E {...props} /> : <p class="discret">Chargement…</p>;
  };
}
const EditeurSite = aLaDemande(() => import('./ecrans/site.jsx').then((m) => m.AdminSite));
const EditeurEspace = aLaDemande(() => import('./ecrans/espace-editeur.jsx').then((m) => m.AdminEspace));
const Carte = aLaDemande(() => import('./ecrans/carte.jsx').then((m) => m.Carte));
const Inviter = aLaDemande(() => import('./ecrans/inviter.jsx').then((m) => m.Inviter));

function useRoute() {
  const lire = () => location.hash.replace(/^#\/?/, '');
  const [route, setRoute] = useState(lire);
  useEffect(() => {
    const maj = () => setRoute(lire());
    addEventListener('hashchange', maj);
    return () => removeEventListener('hashchange', maj);
  }, []);
  return route;
}

export function App({ donnees }) {
  const session = useAbonnement((cb) => donnees.surSession(cb), [donnees], undefined);
  const route = useRoute();
  const enLigne = useEnLigne();
  const [erreurLien, setErreurLien] = useState('');
  // Admin aussi inscrit : espace pèlerin ou espace admin, rouvert tel qu'il était la dernière fois.
  const [espace, setEspace] = useState(espaceMemorise);
  const [lienEnCours, setLienEnCours] = useState(false);
  // Clé du lien reçu : si l'app n'est pas ouverte pour cette personne, on la renvoie avec vers son espace pèlerin.
  const [cleRecue, setCleRecue] = useState('');
  // Un chef qui a activé le partage envoie sa position tant que l'app est ouverte, quel que soit l'onglet.
  usePartagePosition(donnees, session && !session.refuse ? session : null);
  // Photos déposées sans réseau : elles partent dès que l'app est ouverte avec du réseau.
  useEffect(() => {
    if (!session?.id || session.refuse || !enLigne) return;
    envoyerPhotos(donnees, session.id);
  }, [session?.id, enLigne]);

  // Arrivée par le lien personnel reçu par e-mail : app.himmelsweg.fr/#cle=...
  useEffect(() => {
    // Ou lien admin (un seul par admin, permanent) : app.himmelsweg.fr/#admin=...
    const m = /^(cle|admin)=(.+)$/.exec(route);
    if (!m) return;
    setLienEnCours(true);
    if (m[1] === 'cle') setCleRecue(decodeURIComponent(m[2]));
    (m[1] === 'admin' ? donnees.connexionLienAdmin(decodeURIComponent(m[2])) : donnees.connexionLien(decodeURIComponent(m[2])))
      .then(() => history.replaceState(null, '', '#/'))
      .catch((e) => setErreurLien(e.message))
      .finally(() => setLienEnCours(false));
  }, [route]);

  if (session === undefined || lienEnCours) return <div class="chargement">Chargement…</div>;
  if (!session || session.refuse) {
    return <Connexion donnees={donnees} erreur={erreurLien || session?.refuse} />;
  }

  // L'app est réservée aux personnes qu'un admin a cochées (fiche → « Accès à l'application ») et aux admins.
  // Les autres ont tout dans leur espace pèlerin, sur le site.
  if (!session.estAdmin && (session.payeurSeul || session.app !== true)) {
    return <VersEspace donnees={donnees} session={session} cle={cleRecue} />;
  }

  const deuxEspaces = !!session.estAdmin && !!session.aFiche;
  const enAdmin = !!session.estAdmin && (!deuxEspaces || espace === 'admin');
  // Dans l'espace pèlerin, l'admin voit l'app exactement comme un pèlerin.
  const vue = session.estAdmin && !enAdmin ? { ...session, estAdmin: false } : session;
  const changerEspace = (e) => {
    memoriserEspace(e);
    setEspace(e);
    location.hash = e === 'admin' ? '#/admin' : '#/';
  };

  const d = droits(vue);
  const voitDesPelerins = d.voirTousLesMembres || ['chef', 'securite'].some((r) => vue.roles?.includes(r));
  const [page, sous, detail] = route.split('/');
  const onglets = enAdmin
    ? ONGLETS_ADMIN
    : [
        { id: 'accueil', nom: 'Accueil' },
        { id: 'infos', nom: 'Infos' },
        { id: 'prier', nom: 'Prier' },
        { id: 'carte', nom: 'Carte' },
        ...(voitDesPelerins ? [{ id: 'pelerins', nom: d.voirTousLesMembres ? 'Pèlerins' : 'Chapitre' }] : []),
        ...(voitEquipe(vue) ? [{ id: 'equipe', nom: 'Équipe' }] : []),
        { id: 'moi', nom: 'Moi' },
      ];
  const actif = enAdmin ? ongletAdminDe(page, sous) : onglets.some((o) => o.id === page) ? page : 'accueil';

  let contenu;
  if (page === 'admin' && enAdmin) {
    contenu =
      sous === 'questionnaire' ? (
        <AdminQuestionnaire donnees={donnees} />
      ) : sous === 'site' ? (
        <EditeurSite donnees={donnees} />
      ) : sous === 'espace' ? (
        <EditeurEspace donnees={donnees} membreId={detail} key={detail ?? ''} />
      ) : sous === 'organisation' ? (
        <AdminOrganisation donnees={donnees} chapitreId={detail} />
      ) : sous === 'bilan' ? (
        <AdminBilan donnees={donnees} />
      ) : sous === 'recommandations' ? (
        <AdminRecommandations donnees={donnees} />
      ) : sous === 'inviter' ? (
        <AdminInviter donnees={donnees} session={vue} type={detail} key={detail} />
      ) : sous === 'responsables' ? (
        <AdminResponsables donnees={donnees} session={vue} />
      ) : sous === 'email' ? (
        <EnvoiEmail donnees={donnees} session={vue} />
      ) : sous === 'notification' ? (
        <EnvoiNotification donnees={donnees} session={vue} />
      ) : sous === 'inscriptions' ? (
        <AdminInscriptions donnees={donnees} />
      ) : sous === 'cadeaux' ? (
        <AdminCadeaux donnees={donnees} />
      ) : sous === 'messages' ? (
        <AdminMessages />
      ) : sous === 'reglages' ? (
        <AdminReglages donnees={donnees} />
      ) : (
        <AdminTableau donnees={donnees} session={vue} />
      );
  } else if (page === 'bilan') contenu = <Bilan donnees={donnees} session={vue} />;
  else if (page === 'inviter') contenu = <Inviter donnees={donnees} session={vue} />;
  else if (page === 'boutique' || page === 'don') contenu = <PageHelloAsso donnees={donnees} quoi={page} />;
  else if (page === 'photos') contenu = <Photos donnees={donnees} session={vue} />;
  else if (enAdmin && page === 'moi') contenu = <AdminReglages donnees={donnees} />;
  else if (page === 'moi' && sous === 'modifier' && !vue.estAdmin) contenu = <ModifierMesReponses donnees={donnees} session={vue} />;
  else if (page === 'equipe' && voitEquipe(vue)) contenu = <Equipe donnees={donnees} session={vue} sous={sous} detail={detail} />;
  else if (page === 'pelerins' && voitDesPelerins && sous) contenu = <FicheMembre donnees={donnees} session={vue} id={sous} />;
  else if (page === 'pelerins' && voitDesPelerins) contenu = <ListeMembres donnees={donnees} session={vue} />;
  else if (page === 'carte') contenu = <Carte donnees={donnees} session={vue} />;
  else if (page === 'moi') contenu = <Moi donnees={donnees} session={vue} />;
  else if (page === 'infos' || page === 'prier') contenu = <Rubrique donnees={donnees} session={vue} rubrique={page} ancre={sous} />;
  else if (enAdmin && page !== 'accueil') contenu = <AdminTableau donnees={donnees} session={vue} />;
  else contenu = <Accueil donnees={donnees} session={vue} />;

  return (
    <div class="coque">
      <BanniereNotification />
      <header class="entete">
        <a class="marque" href="#/">
          <img src={logo} alt="" width="40" height="40" />
          <span>
            <span class="marque-nom">Himmelsweg</span>
            <span class="marque-sous">7 · 8 · 9 mai 2027</span>
          </span>
        </a>
        <span class="entete-droite">
          {deuxEspaces && <BoutonEspace espace={enAdmin ? 'admin' : 'pelerin'} changer={changerEspace} />}
          {donnees.mode === 'demo' && <span class="badge-demo">Démo</span>}
        </span>
      </header>
      {!enLigne && (
        <div class="hors-ligne" role="status">
          Hors ligne. Tout ce que vous avez déjà ouvert reste disponible, vos changements partiront au retour du réseau.
        </div>
      )}
      <main class={`page${page === 'admin' && (sous === 'site' || sous === 'espace') ? ' large' : ''}${page === 'carte' ? ' page-carte' : ''}`} key={`${session.id}-${enAdmin}`}>
        {contenu}
      </main>
      <nav class="onglets" aria-label="Navigation">
        {onglets.map((o) => (
          <a key={o.id} href={`#/${o.id}`} aria-current={o.id === actif ? 'page' : undefined}>
            <Icone nom={o.icone ?? o.id} />
            <span>{o.nom}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
