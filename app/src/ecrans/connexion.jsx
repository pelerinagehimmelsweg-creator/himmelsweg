import { useState } from 'preact/hooks';
import logo from '../composants/logo.png';

// Écran de connexion : seulement le lien personnel. Les admins entrent par le lien qu'un admin leur envoie.
// Secours : app.himmelsweg.fr/#/secours garde la connexion Google (adresse à ne pas diffuser).
export function Connexion({ donnees, erreur, secours }) {
  const [msg, setMsg] = useState('');
  const google = () =>
    donnees
      .connexionGoogle()
      .then(() => history.replaceState(null, '', '#/'))
      .catch((e) => setMsg(e.message));

  return (
    <div class="connexion">
      <img src={logo} alt="Himmelsweg" width="120" height="120" />
      <h1>Himmelsweg</h1>
      <p class="intro">L’application du pèlerinage, 7, 8 et 9 mai 2027.</p>

      {(erreur || msg) && <p class="alerte">{erreur || msg}</p>}

      <section class="carte">
        <h2>Votre lien personnel</h2>
        <p>
          Ouvrez le <strong>lien personnel</strong> reçu par e-mail. L’application s’ouvre
          directement, sans mot de passe.
        </p>
        <p class="discret">Lien perdu ? Écrivez à <a href="mailto:secretariat@himmelsweg.fr">secretariat@himmelsweg.fr</a>.</p>
      </section>

      {donnees.mode === 'demo' && (
        <section class="carte">
          <h2>Mode démo : choisir une personne</h2>
          <p class="discret">Pèlerins fictifs, pour voir ce que voit chaque rôle.</p>
          <ul class="personas">
            {donnees.personas.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => donnees.connexionDemo(p.id)}>
                  <strong>{p.nom}</strong>
                  <span>{p.detail}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {secours && donnees.mode !== 'demo' && (
        <section class="carte">
          <h2>Connexion de secours</h2>
          <button type="button" class="bouton secondaire" onClick={google}>
            Se connecter avec Google
          </button>
        </section>
      )}
    </div>
  );
}
