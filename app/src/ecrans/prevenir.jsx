import { useState } from 'preact/hooks';
import { useAbonnement } from '../composants/base.jsx';

// « Prévenez-moi » : visiteurs de himmelsweg.fr qui veulent un e-mail à l'ouverture des inscriptions.
// Le script Google l'envoie tout seul dès que les inscriptions sont ouvertes (70 par jour au plus),
// puis efface l'adresse 30 jours après.

const date = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const GROUPES = { F: 'Femme', H: 'Homme' };

export function AdminPrevenir({ donnees }) {
  const liste = useAbonnement((cb) => donnees.ecouterPrevenir(cb), [donnees], null);
  const config = useAbonnement((cb) => donnees.ecouterConfig(cb), [donnees], null);
  const [copie, setCopie] = useState('');
  if (liste === null) return <p class="discret">Chargement…</p>;
  const triees = [...liste].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const attente = triees.filter((p) => !p.envoye);
  const compte = (g) => attente.filter((p) => p.groupe === g).length;
  const ouverte = !!config?.ouverte;
  const effacer = (p) => confirm(`Effacer la demande de ${p.email} ?`) && donnees.supprimerPrevenir(p.id);
  const copier = async () => {
    const adresses = [...new Set(attente.map((p) => p.email))].join(', ');
    try {
      await navigator.clipboard.writeText(adresses);
      setCopie('Adresses copiées.');
    } catch {
      setCopie(adresses);
    }
  };

  return (
    <>
      <a class="retour" href="#/admin/messages">
        ← Retour
      </a>
      <h1>« Prévenez-moi »</h1>
      <p class="discret">
        Les visiteurs de himmelsweg.fr qui veulent être prévenus de l’ouverture des inscriptions. Le formulaire n’apparaît sur le site
        que tant que les inscriptions sont fermées.
      </p>
      <section class="carte">
        <p>
          <strong>{attente.length}</strong> en attente
          {attente.length > 0 && (
            <>
              {' '}
              ({compte('F')} femme{compte('F') > 1 ? 's' : ''}, {compte('H')} homme{compte('H') > 1 ? 's' : ''})
            </>
          )}
          {triees.length > attente.length && <> · {triees.length - attente.length} déjà prévenu{triees.length - attente.length > 1 ? 's' : ''}</>}
        </p>
        <p class={ouverte ? 'info' : 'discret'}>
          {ouverte
            ? 'Les inscriptions sont ouvertes : chacun reçoit un e-mail dans le quart d’heure (70 par jour au plus, la suite le lendemain).'
            : 'Dès que vous ouvrirez les inscriptions, chacun recevra un e-mail du secrétariat avec le lien pour s’inscrire. Rien à faire de plus.'}
        </p>
        {attente.length > 0 && (
          <button type="button" class="bouton petit secondaire" onClick={copier}>
            Copier les adresses en attente
          </button>
        )}
        {copie && <p class="discret">{copie}</p>}
      </section>
      {triees.length === 0 && <p class="discret">Personne pour l’instant.</p>}
      {triees.map((p) => (
        <section class="carte" key={p.id}>
          <p>
            <strong>{p.prenom || 'Sans prénom'}</strong> · {GROUPES[p.groupe] ?? ''} · <a href={`mailto:${p.email}`}>{p.email}</a>
          </p>
          <p class="discret">
            Demandé le {date(p.date)}
            {p.envoye ? ` · prévenu le ${date(p.envoye)}` : ' · en attente'}
          </p>
          <button type="button" class="lien-bouton" onClick={() => effacer(p)}>
            Effacer
          </button>
        </section>
      ))}
    </>
  );
}
