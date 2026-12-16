// Onglet Messages → Envoyer un e-mail : un e-mail du secrétariat à tous, un chapitre, une équipe, les non payés
// ou une liste d'adresses collée (ex. : pèlerins des années passées, invités à s'inscrire).
// Une adresse = un e-mail (« Bonjour Marie et Paul », un bouton par personne vers son espace pèlerin).
import { useState } from 'preact/hooks';
import { useAbonnement } from '../composants/base.jsx';
import { useResponsables } from './contenus.jsx';
import { SIGNATURES, texteSignature, titreDe } from '../donnees/responsables.js';
import {
  EMAIL_BOUTONS,
  EMAIL_MAX_ADRESSES,
  EMAIL_MAX_SUJET,
  EMAIL_MAX_TEXTE,
  analyserAdresses,
  blocsEmail,
  boutonsChoisis,
  boutonsCommuns,
  boutonsPossibles,
  destinatairesEmail,
  htmlEmail,
  texteEmail,
  libellesBoutons,
  prenomsEmail,
} from '../donnees/emails.js';
import { quandNotification } from '../donnees/notifications.js';

const EQUIPES = [
  ['chef', 'Chefs de chapitre'],
  ['securite', 'Adjoints sécurité'],
  ['logistique', 'Logistique'],
  ['repas', 'Équipe repas'],
  ['chorale', 'Chorale'],
];
// Au-delà, Gmail (gratuit) n'accepte plus d'e-mails aujourd'hui : la suite part toute seule dans les 24 heures.
const PAR_JOUR = 100;
const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

export function EnvoiEmail({ donnees, session }) {
  const membres = useAbonnement((cb) => donnees.ecouterMembres(cb), [donnees], null);
  const dossiers = useAbonnement((cb) => donnees.ecouterDossiers(cb), [donnees], []);
  const chapitres = useAbonnement((cb) => donnees.ecouterChapitres(cb), [donnees], []);
  const envois = useAbonnement((cb) => donnees.ecouterEmailsGroupes(cb), [donnees], []);
  const configApp = useAbonnement((cb) => donnees.ecouterConfigApp(cb), [donnees], {});
  const resp = useResponsables(donnees);
  const [f, setF] = useState({ cible: 'tous', valeur: '', liste: '', boutons: null, bonjour: true, sujet: '', texte: '', signature: null });
  const [etat, setEtat] = useState('');
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState('');
  const [voirAdresses, setVoirAdresses] = useState(false);

  const choix = titreDe(resp, session?.email) ?? '';
  const signatureId = f.signature ?? choix;
  const signature = texteSignature(resp, signatureId);
  const liste = f.cible === 'adresses' ? analyserAdresses(f.liste) : { adresses: [], refusees: [] };
  const valeur = f.cible === 'adresses' ? liste.adresses : f.valeur;
  const choisi = f.cible === 'tous' || f.cible === 'non_payes' || (f.cible === 'adresses' ? liste.adresses.length > 0 : !!f.valeur);
  const dest = choisi ? destinatairesEmail(membres ?? [], dossiers, f.cible, valeur) : { groupes: [], personnes: 0, sansAdresse: 0, dejaInscrits: 0 };
  const nomCible =
    f.cible === 'tous'
      ? 'Tous les inscrits'
      : f.cible === 'non_payes'
        ? 'Inscriptions non payées'
        : f.cible === 'adresses'
          ? `Liste de ${pluriel(liste.adresses.length, 'adresse', 'adresses')}`
          : f.cible === 'chapitre'
          ? `Chapitre ${chapitres.find((c) => c.id === f.valeur)?.nom ?? ''}`.trim()
          : (EQUIPES.find(([v]) => v === f.valeur)?.[1] ?? 'Une équipe');

  // Aperçu : la première adresse qui partage une boîte (s'il y en a), sinon la première de la liste.
  const exemple = dest.groupes.find((g) => g.ids.length > 1 || g.dossiers.length > 1) ?? dest.groupes[0];
  // Boutons cochés (au départ : le bouton de chacun, ou « Je m'inscris » pour une liste d'adresses).
  const boutons = boutonsChoisis(f.cible, f.boutons);
  const libellePerso = f.cible === 'non_payes' ? 'Payer mon inscription (le sien)' : 'Ouvrir mon espace (le sien)';
  const cocher = (id, oui) => setF({ ...f, boutons: oui ? [...boutons, id] : boutons.filter((b) => b !== id) });
  const liensPerso = !boutons.includes('perso')
    ? []
    : exemple
      ? libellesBoutons(exemple, f.cible).map((libelle) => ({ libelle, url: '#' }))
      : [{ libelle: f.cible === 'non_payes' ? 'Payer mon inscription' : 'Ouvrir mon espace', url: '#' }];
  const liensExemple = [...liensPerso, ...boutonsCommuns(boutons, configApp)];
  const avecBonjour = f.cible !== 'adresses' && f.bonjour;
  const blocs = blocsEmail(!avecBonjour ? null : exemple ? prenomsEmail(exemple, f.cible) : ['Anne'], f.texte || 'Votre message s’affichera ici.', signature, liensExemple);
  const message = { cible: f.cible, valeur, boutons, bonjour: avecBonjour, sujet: f.sujet.trim(), texte: f.texte.trim(), signature, nomCible };

  // « Copier pour Gmail » : le même e-mail, à coller dans Gmail et à envoyer soi-même (adresses en Cci).
  // Un seul e-mail pour tous : « Bonjour, » sans prénom, et seulement les boutons communs (pas l'espace de chacun).
  const [copie, setCopie] = useState('');
  const blocsGmail = blocsEmail(avecBonjour ? [] : null, f.texte, signature, boutonsCommuns(boutons, configApp));
  const copier = async (quoi) => {
    setCopie('');
    try {
      if (quoi === 'email') {
        if (!f.texte.trim()) return setCopie('Écrivez d’abord le message.');
        const html = htmlEmail(blocsGmail);
        const texte = texteEmail(blocsGmail);
        if (window.ClipboardItem) {
          await navigator.clipboard.write([
            new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([texte], { type: 'text/plain' }) }),
          ]);
        } else await navigator.clipboard.writeText(texte);
        setCopie('E-mail copié : collez-le dans le corps du message Gmail (Ctrl+V).');
      } else if (quoi === 'objet') {
        await navigator.clipboard.writeText(f.sujet.trim());
        setCopie('Objet copié.');
      } else {
        await navigator.clipboard.writeText(dest.groupes.map((g) => g.email).join(', '));
        setCopie(`${pluriel(dest.groupes.length, 'adresse copiée', 'adresses copiées')} : collez-les dans le champ Cci de Gmail.`);
      }
    } catch {
      setCopie('La copie n’a pas marché sur cet appareil. Essayez depuis un ordinateur.');
    }
  };

  const verifier = () => {
    if (f.cible === 'adresses' && !liste.adresses.length) return 'Collez au moins une adresse e-mail.';
    if (f.cible === 'adresses' && liste.adresses.length > EMAIL_MAX_ADRESSES) return `Pas plus de ${EMAIL_MAX_ADRESSES} adresses à la fois.`;
    if (!choisi) return 'Choisissez à qui envoyer.';
    if (!message.sujet || !message.texte) return 'Écrivez un objet et un message.';
    return '';
  };
  const essai = async () => {
    const e = verifier();
    setEtat('');
    setErreur(e);
    if (e) return;
    setOccupe('essai');
    try {
      const r = await donnees.essaiEmail(message);
      setEtat(r.demo ? `Démo : l’essai partirait à ${r.a}.` : `Essai envoyé à ${r.a}. Regardez votre boîte de réception (et les indésirables).`);
    } catch (er) {
      setErreur(er.message);
    }
    setOccupe('');
  };
  const envoyer = async (ev) => {
    ev.preventDefault();
    const e = verifier() || (!dest.groupes.length ? 'Personne à qui envoyer.' : '');
    setEtat('');
    setErreur(e);
    if (e) return;
    const n = dest.groupes.length;
    const question = `Envoyer « ${message.sujet} » à ${pluriel(n, 'adresse', 'adresses')} (${pluriel(dest.personnes, 'personne', 'personnes')}) ?\n\nUn e-mail envoyé ne peut pas être rattrapé.`;
    if (!confirm(question)) return;
    setOccupe('envoi');
    try {
      const r = await donnees.envoyerEmail(message);
      setEtat(
        r.demo
          ? `Démo : l’e-mail partirait à ${pluriel(r.total, 'adresse', 'adresses')}. Il apparaît ci-dessous dans le suivi.`
          : `Envoyé à ${pluriel(r.envoyes, 'adresse', 'adresses')}.` +
              (r.restants ? ` Gmail limite les envois du jour : ${r.restants} partiront tout seuls dans les 24 heures.` : '') +
              (r.echecs ? ` ${pluriel(r.echecs, 'adresse refusée', 'adresses refusées')} : voir le suivi.` : ''),
      );
      setF({ ...f, sujet: '', texte: '', liste: '' });
    } catch (er) {
      setErreur(er.message);
    }
    setOccupe('');
  };

  return (
    <form class="formulaire envoi-email" onSubmit={envoyer}>
      <a class="retour" href="#/admin/messages">
        ← Retour
      </a>
      <h1>Envoyer un e-mail</h1>
      <p class="discret">
        {f.cible === 'adresses'
          ? 'Il part de secretariat@himmelsweg.fr. Chaque adresse reçoit un seul e-mail.'
          : 'Il part de secretariat@himmelsweg.fr. Chaque adresse reçoit un seul e-mail.'}
      </p>
      {etat && <p class="info">{etat}</p>}
      {erreur && <p class="erreur">{erreur}</p>}

      <div class="deux">
        <label>
          À qui ?
          <select value={f.cible} onChange={(e) => setF({ ...f, cible: e.currentTarget.value, valeur: '', boutons: null })}>
            <option value="tous">Tous les inscrits</option>
            <option value="chapitre">Un chapitre</option>
            <option value="role">Une équipe</option>
            <option value="non_payes">Inscriptions non payées</option>
            <option value="adresses">Une liste d’adresses (pas encore inscrits)</option>
          </select>
        </label>
        {(f.cible === 'chapitre' || f.cible === 'role') && (
          <label>
            {f.cible === 'chapitre' ? 'Chapitre' : 'Équipe'}
            <select value={f.valeur} onChange={(e) => setF({ ...f, valeur: e.currentTarget.value })}>
              <option value="">Choisir…</option>
              {(f.cible === 'chapitre' ? chapitres.map((c) => [c.id, c.nom]) : EQUIPES).map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {f.cible === 'non_payes' && <small class="aide">L’e-mail va à la personne qui a fait l’inscription, avec un bouton pour payer.</small>}
      {f.cible === 'adresses' && (
        <>
          <label>
            Adresses
            <textarea
              rows="6"
              value={f.liste}
              onInput={(e) => setF({ ...f, liste: e.currentTarget.value })}
              placeholder={'Collez les adresses, une par ligne ou séparées par des virgules.\nEx. : Anne Martin <anne@exemple.fr>, paul@exemple.fr'}
            />
          </label>
          <small class="aide">
            Les noms, numéros et doublons sont enlevés tout seuls. Ceux qui sont déjà inscrits ne reçoivent rien. Cochez plus bas les boutons à ajouter.
          </small>
          {liste.refusees.length > 0 && (
            <p class="aide">
              {pluriel(liste.refusees.length, 'adresse illisible', 'adresses illisibles')}, mise{liste.refusees.length > 1 ? 's' : ''} de côté : {liste.refusees.join(' · ')}
            </p>
          )}
          {choisi && dest.dejaInscrits > 0 && <p class="aide">{pluriel(dest.dejaInscrits, 'personne est déjà inscrite', 'personnes sont déjà inscrites')} : rien ne leur sera envoyé.</p>}
        </>
      )}

      {choisi && membres && (
        <section class="compte-email">
          <p>
            <strong>{pluriel(dest.groupes.length, 'e-mail', 'e-mails')}</strong> pour {pluriel(dest.personnes, 'personne', 'personnes')}
            {dest.personnes > dest.groupes.length + dest.sansAdresse && <span class="discret"> (des familles partagent une adresse)</span>}
            {dest.groupes.length > 0 && (
              <button type="button" class="lien-bouton" onClick={() => setVoirAdresses(!voirAdresses)}>
                {voirAdresses ? 'Masquer les adresses' : 'Voir les adresses'}
              </button>
            )}
          </p>
          {dest.sansAdresse > 0 && <p class="aide">{pluriel(dest.sansAdresse, 'personne n’a pas', 'personnes n’ont pas')} d’adresse valable : rien ne leur sera envoyé.</p>}
          {dest.groupes.length > PAR_JOUR && (
            <p class="aide">Gmail n’accepte qu’une centaine d’e-mails par jour : les premiers partent tout de suite, la suite dans les 24 heures, toute seule.</p>
          )}
          {voirAdresses && (
            <ul class="adresses-email">
              {dest.groupes.map((g) => (
                <li key={g.email}>
                  {g.email}
                  {g.prenoms.length > 0 && <span class="discret"> · {g.prenoms.join(', ')}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <label>
        Objet
        <input maxLength={EMAIL_MAX_SUJET} value={f.sujet} onInput={(e) => setF({ ...f, sujet: e.currentTarget.value })} placeholder="Ex. : Horaires du départ, vendredi 7 mai" />
      </label>
      <label>
        Message
        <textarea rows="8" maxLength={EMAIL_MAX_TEXTE} value={f.texte} onInput={(e) => setF({ ...f, texte: e.currentTarget.value })} placeholder={avecBonjour ? '« Bonjour Marie, » est ajouté tout seul au début.' : 'Commencez par votre formule, ex. « Chères pèlerines, ».'} />
      </label>
      {f.cible !== 'adresses' && (
        <label class="case">
          <input type="checkbox" checked={f.bonjour} onChange={(e) => setF({ ...f, bonjour: e.currentTarget.checked })} />
          Commencer par « Bonjour » et le prénom
        </label>
      )}
      <small class="aide">
        {f.cible === 'adresses'
          ? 'Laissez une ligne vide entre deux paragraphes. Écrivez vous-même la formule du début : on ne connaît pas les prénoms.'
          : avecBonjour
            ? 'Laissez une ligne vide entre deux paragraphes. Le bonjour avec le prénom est ajouté tout seul.'
            : 'Laissez une ligne vide entre deux paragraphes. Écrivez vous-même la formule du début.'}
      </small>
      <fieldset class="boutons-email">
        <legend>Boutons à la fin de l’e-mail</legend>
        {boutonsPossibles(f.cible).map((id) => (
          <label key={id} class="case">
            <input type="checkbox" checked={boutons.includes(id)} onChange={(e) => cocher(id, e.currentTarget.checked)} />
            {id === 'perso' ? libellePerso : EMAIL_BOUTONS.find(([b]) => b === id)[1]}
          </label>
        ))}
      </fieldset>
      <label>
        Signé par
        <select value={signatureId} onChange={(e) => setF({ ...f, signature: e.currentTarget.value })}>
          {SIGNATURES.map(([v, t]) => (
            <option key={v} value={v}>
              {v ? texteSignature(resp, v) : 'Le secrétariat du pèlerinage'}
            </option>
          ))}
        </select>
      </label>

      <section class="apercu-email" aria-label="Aperçu de l’e-mail">
        <div class="ae-entete">
          <div>
            <span class="discret">De</span> Pèlerinage Himmelsweg &lt;secretariat@himmelsweg.fr&gt;
          </div>
          <div>
            <span class="discret">À</span> {exemple?.email ?? 'anne@exemple.fr'}
          </div>
          <div class="ae-objet">{f.sujet || 'Objet de l’e-mail'}</div>
        </div>
        <div class="ae-corps">
          {blocs.map((b, i) =>
            b.type === 'bouton' ? (
              <p key={i}>
                <span class="ae-bouton">{b.texte}</span>
              </p>
            ) : (
              <p key={i} class={b.type === 'signature' ? 'ae-signature' : ''}>
                {b.texte}
              </p>
            ),
          )}
          <p class="ae-pied">Pèlerinage Himmelsweg · pour répondre, écrivez simplement en retour de cet e-mail.</p>
        </div>
      </section>
      {exemple && <small class="aide">Aperçu pour {exemple.email}.</small>}

      <div class="actions">
        <button type="button" class="bouton secondaire" disabled={!!occupe} onClick={essai}>
          {occupe === 'essai' ? 'Envoi…' : 'M’envoyer un essai'}
        </button>
        <button class="bouton" disabled={!!occupe || !dest.groupes.length}>
          {occupe === 'envoi' ? 'Envoi…' : dest.groupes.length ? `Envoyer à ${pluriel(dest.groupes.length, 'adresse', 'adresses')}` : 'Envoyer'}
        </button>
      </div>

      <section class="carte copier-gmail">
        <h2>Ou l’envoyer vous-même depuis Gmail</h2>
        <p class="discret">
          Sans limite d’envoi de l’app : copiez l’e-mail, collez-le dans Gmail, mettez les adresses en Cci. Un seul e-mail pour tous
          {avecBonjour ? ' : « Bonjour, » sans prénom' : ''}
          {boutons.includes('perso') ? (avecBonjour ? ', et' : ' :') + ' sans le bouton personnel de chacun' : ''}.
        </p>
        <div class="actions">
          <button type="button" class="bouton petit secondaire" onClick={() => copier('objet')} disabled={!f.sujet.trim()}>
            1. Copier l’objet
          </button>
          <button type="button" class="bouton petit secondaire" onClick={() => copier('adresses')} disabled={!dest.groupes.length}>
            2. Copier les {pluriel(dest.groupes.length, 'adresse', 'adresses')}
          </button>
          <button type="button" class="bouton petit" onClick={() => copier('email')}>
            3. Copier l’e-mail
          </button>
        </div>
        {copie && <p class="info">{copie}</p>}
      </section>

      {envois.length > 0 && (
        <section class="carte programmees suivi-email">
          <h2>Suivi des envois</h2>
          <ul>
            {envois.slice(0, 15).map((e) => {
              const reste = (e.restants ?? []).length;
              const echecs = e.echecs ?? [];
              return (
                <li key={e.id}>
                  <span>
                    <strong>{e.sujet}</strong>
                    <small>
                      {quandNotification(e.le)} · {e.nomCible || e.cible}
                      {e.par ? ` · par ${e.par}` : ''}
                    </small>
                    <small class={reste ? 'en-cours' : 'fini'}>
                      {`${e.envoyes ?? 0} envoyé${(e.envoyes ?? 0) > 1 ? 's' : ''} sur ${e.total}`}
                      {reste ? ` · ${reste} en attente (Gmail : suite dans les 24 heures)` : ' · terminé'}
                    </small>
                    {echecs.length > 0 && <small class="erreur-texte">Refusé par Gmail : {echecs.join(', ')}</small>}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </form>
  );
}
