import '@fontsource/cinzel/700.css';
import '@fontsource-variable/source-sans-3';
import { render } from 'preact';
import { App } from './app.jsx';
import { chargerDonnees } from './donnees/index.js';
import { CoquePublique, Inscription } from './ecrans/inscription.jsx';
import { Inviter } from './ecrans/inviter.jsx';
import './styles.css';

// app.himmelsweg.fr/inscription : formulaire public, sans connexion.
const publique = location.pathname.startsWith('/inscription');
// app.himmelsweg.fr/inviter : la belle invitation à partager, sans connexion (bouton « Inviter des amis » des e-mails).
const invitation = location.pathname.startsWith('/inviter');

chargerDonnees().then((donnees) =>
  render(
    publique ? (
      <Inscription donnees={donnees} />
    ) : invitation ? (
      <CoquePublique donnees={donnees}>
        <Inviter donnees={donnees} publique />
      </CoquePublique>
    ) : (
      <App donnees={donnees} />
    ),
    document.getElementById('app'),
  ),
);
