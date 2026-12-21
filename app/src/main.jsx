import '@fontsource/cinzel/700.css';
import '@fontsource-variable/source-sans-3';
import { render } from 'preact';
import { App } from './app.jsx';
import { chargerDonnees } from './donnees/index.js';
import { Inscription } from './ecrans/inscription.jsx';
import { Offrir } from './ecrans/offrir.jsx';
import './styles.css';

// app.himmelsweg.fr/inscription et /offrir (carte cadeau) : pages publiques, sans connexion.
const publique = location.pathname.startsWith('/inscription');
const offrir = location.pathname.startsWith('/offrir');
// « Offrir le pèlerinage » se fait sur le site : l'app n'en garde que la démo (?demo).
if (offrir && !new URLSearchParams(location.search).has('demo')) location.replace('https://himmelsweg.fr' + location.pathname + location.search);

chargerDonnees().then((donnees) =>
  render(
    publique ? <Inscription donnees={donnees} /> : offrir ? <Offrir donnees={donnees} /> : <App donnees={donnees} />,
    document.getElementById('app'),
  ),
);
