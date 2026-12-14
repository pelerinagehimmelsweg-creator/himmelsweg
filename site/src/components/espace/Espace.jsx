// Espace pèlerin de himmelsweg.fr/mon-espace/ : tout ce qu'il faut au pèlerin après son inscription, sur une page.
// Il s'ouvre avec le lien personnel reçu par e-mail (#cle=…) et réutilise la base et les écrans de l'app (app/src).
// La page elle-même (sections, textes réglés dans l'admin de l'app) est dans app/src/composants/espace-pelerin.jsx.
// ?demo : pèlerins fictifs, rien n'est envoyé nulle part.
import { useEffect, useState } from 'preact/hooks';
import { useAbonnement } from '../../../../app/src/composants/base.jsx';
import { ConnexionEspace, EspaceConnecte, useReglagesEspace } from '../../../../app/src/composants/espace-pelerin.jsx';

const demo = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');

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
  const reglages = useReglagesEspace(donnees);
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
  // Un admin entré par son lien admin n'a pas d'espace pèlerin ici : il passe par l'app.
  if (!session || session.refuse || (session.estAdmin && !session.aFiche)) {
    return <ConnexionEspace donnees={donnees} reglages={reglages} erreur={erreur || session?.refuse} />;
  }
  return <EspaceConnecte donnees={donnees} reglages={reglages} session={{ ...session, estAdmin: false }} />;
}
