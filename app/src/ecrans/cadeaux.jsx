// Admins : suivi des cartes cadeaux « Offrir le pèlerinage » (#/admin/cadeaux).
import { useState } from 'preact/hooks';
import { useAbonnement } from '../composants/base.jsx';
import { euros } from '../donnees/questionnaire.js';
import { jourCadeauLong } from '../donnees/cadeau.js';

const quand = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function AdminCadeaux({ donnees }) {
  const cadeaux = useAbonnement((cb) => donnees.ecouterCadeaux(cb), [donnees], null);
  const [msg, setMsg] = useState('');
  if (cadeaux === null) return <p class="discret">Chargement…</p>;
  const payes = cadeaux.filter((c) => c.statut === 'paye');
  const total = payes.reduce((s, c) => s + (c.montant || 0), 0);
  const faire = async (c, op, plus, question) => {
    if (question && !confirm(question)) return;
    setMsg('');
    try {
      const r = await donnees.adminCadeau(c.id, op, plus);
      setMsg(op === 'renvoyer' ? `Carte renvoyée à ${r?.a ?? ''}.` : op === 'paye' ? `Carte de ${c.de.prenom} confirmée : elle lui est envoyée.` : 'Carte annulée.');
    } catch (e) {
      setMsg(e.message);
    }
  };
  return (
    <>
      <a class="retour" href="#/admin">
        ← Retour
      </a>
      <h1>Cartes cadeaux</h1>
      <p class="discret">
        Places offertes depuis <a href="https://himmelsweg.fr/offrir/" target="_blank" rel="noopener">himmelsweg.fr/offrir</a>. {payes.length} carte
        {payes.length > 1 ? 's' : ''} payée{payes.length > 1 ? 's' : ''} ({euros(total)}), dont {payes.filter((c) => c.utilise).length} déjà utilisée
        {payes.filter((c) => c.utilise).length > 1 ? 's' : ''}.
      </p>
      {msg && <p class="encart">{msg}</p>}
      {!cadeaux.length && <p class="carte">Aucune carte cadeau pour le moment.</p>}
      <div class="cadeaux-admin carte">
        <ul>
          {cadeaux.map((c) => (
            <li key={c.id}>
              <div class="personne-titre">
                <strong>
                  Pour {c.pour.prenom} ({c.pour.groupe === 'F' ? 'femmes' : 'hommes'}) · {c.tarifNom} · {euros(c.montant)}
                </strong>
                <span class={`etiquette statut-${c.statut === 'paye' && !c.utilise ? 'a_valider' : c.statut}`}>
                  {c.statut === 'en_attente' ? 'Non payée' : c.statut === 'annule' ? 'Annulée' : c.utilise ? 'Utilisée' : 'Payée, code pas encore utilisé'}
                </span>
              </div>
              <div class="discret">
                De {c.de.prenom} {c.de.nom} ({c.de.email}), le {quand(c.cree)}
                {c.statut !== 'en_attente' && <> · code {c.code}</>}
                {c.envoi?.email && (
                  <>
                    <br />
                    E-mail à {c.envoi.email} le {jourCadeauLong(c.envoi.jour)} à 8 h {c.envoi.fait ? '(envoyé)' : '(programmé)'}
                  </>
                )}
                {c.utilise && (
                  <>
                    <br />
                    Inscription de {c.utilise.nom} le {quand(c.utilise.le)}
                  </>
                )}
                {c.mot && (
                  <>
                    <br />« {c.mot} »
                  </>
                )}
              </div>
              <div class="actions">
                {c.statut === 'paye' && (
                  <button type="button" class="lien-bouton" onClick={() => faire(c, 'renvoyer', { a: 'offrant' })}>
                    Renvoyer à {c.de.prenom}
                  </button>
                )}
                {c.statut === 'paye' && !c.utilise && (
                  <button
                    type="button"
                    class="lien-bouton"
                    onClick={() => {
                      const email = prompt(`Adresse e-mail de ${c.pour.prenom} :`, c.envoi?.email ?? '');
                      if (email) faire(c, 'renvoyer', { a: 'beneficiaire', email });
                    }}
                  >
                    Envoyer à {c.pour.prenom}
                  </button>
                )}
                {c.statut === 'en_attente' && (
                  <button type="button" class="lien-bouton" onClick={() => faire(c, 'paye', {}, `Confirmer que ${c.de.prenom} ${c.de.nom} a payé ${euros(c.montant)} (chèque, espèces…) ? La carte lui sera envoyée.`)}>
                    Paiement reçu autrement
                  </button>
                )}
                {c.statut !== 'annule' && !c.utilise && (
                  <button type="button" class="lien-bouton danger" onClick={() => faire(c, 'annuler', {}, 'Annuler cette carte ? Le code ne pourra plus servir.')}>
                    Annuler
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
