// « Offrir le pèlerinage » sur himmelsweg.fr : formulaire (/offrir/), carte cadeau (/offrir/carte/?ref=…)
// et paiement simulé en démo (/offrir/demo-paiement/). Les écrans viennent de l'app (app/src/ecrans/offrir.jsx).
// ?demo : rien n'est envoyé ni payé.
import { useEffect, useState } from 'preact/hooks';
import { ContenuOffrir } from '../../../app/src/ecrans/offrir.jsx';

const demo = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');

async function chargerDonnees() {
  if (demo) return (await import('../../../app/src/donnees/demo.js')).creerDemo();
  const { creerFirebase } = await import('../../../app/src/donnees/firebase.js');
  return creerFirebase(__ESPACE__.firebase, __ESPACE__.script);
}

export default function Offrir({ intro = false }) {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    chargerDonnees()
      .then(setDonnees)
      .catch(() => setErreur('Impossible de charger le formulaire. Vérifiez votre connexion internet puis rechargez la page.'));
  }, []);
  if (erreur) return <p class="alerte">{erreur}</p>;
  if (!donnees) return <p class="discret centre">Chargement…</p>;
  return <ContenuOffrir donnees={donnees} intro={intro} />;
}
