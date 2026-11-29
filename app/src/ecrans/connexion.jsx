import { useState } from 'preact/hooks';
import logo from '../composants/logo.png';

export function Connexion({ donnees, erreur }) {
  const [msg, setMsg] = useState('');
  const google = () => donnees.connexionGoogle().catch((e) => setMsg(e.message));
  const [email, setEmail] = useState('');
  const [envoye, setEnvoye] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const demanderLien = async (e) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setMsg('Écrivez votre adresse e-mail.');
    setMsg('');
    setEnvoi(true);
    try {
      await donnees.demanderLienAdmin(email.trim());
      setEnvoye(email.trim());
    } catch (er) {
      setMsg(er.message);
    }
    setEnvoi(false);
  };

  return (
    <div class="connexion">
      <img src={logo} alt="Himmelsweg" width="120" height="120" />
      <h1>Himmelsweg</h1>
      <p class="intro">L’application du pèlerinage, 7, 8 et 9 mai 2027.</p>

      {(erreur || msg) && <p class="alerte">{erreur || msg}</p>}

      <section class="carte">
        <h2>Pèlerins et équipes</h2>
        <p>
          Ouvrez le <strong>lien personnel</strong> reçu par e-mail après votre inscription. L’application s’ouvre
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

      <section class="carte connexion-admin">
        <h2>Administrateurs</h2>
        {donnees.mode !== 'demo' && (
          <button type="button" class="bouton secondaire" onClick={google}>
            Se connecter avec Google
          </button>
        )}
        {envoye ? (
          <p class="info">
            Si {envoye} est une adresse d’administrateur, un lien de connexion vient de partir. Ouvrez-le sur ce téléphone, dans les 20 minutes.
          </p>
        ) : (
          <form class="formulaire lien-admin" onSubmit={demanderLien} noValidate>
            <label>
              {donnees.mode !== 'demo' ? 'Ou recevoir un lien par e-mail' : 'Recevoir un lien de connexion par e-mail'}
              <input type="email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} placeholder="Votre adresse e-mail" autocomplete="email" />
            </label>
            <button class="bouton secondaire" disabled={envoi}>
              {envoi ? 'Envoi…' : 'Recevoir le lien'}
            </button>
          </form>
        )}
        <p class="discret">Le lien ne sert qu’une fois. Si vous êtes aussi inscrit, vous retrouvez vos deux espaces, pèlerin et admin.</p>
      </section>
    </div>
  );
}
