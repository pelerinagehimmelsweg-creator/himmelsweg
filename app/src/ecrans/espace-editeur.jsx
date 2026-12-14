// Admin → Site → Espace pèlerin : modifier tout ce qu'affiche himmelsweg.fr/mon-espace/ (titres, textes, sections
// affichées ou masquées, ordre), avec l'aperçu en direct ; et voir l'espace d'un vrai pèlerin, depuis sa fiche.
import { createPortal } from 'preact/compat';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useAbonnement } from '../composants/base.jsx';
import { ConnexionEspace, EspaceConnecte, useReglagesEspace } from '../composants/espace-pelerin.jsx';
import { SECTIONS_ESPACE, TEXTES_ESPACE, espaceAEnregistrer, espaceComplet } from '../donnees/espace.js';
import cssSite from '../../../site/src/styles/global.css?inline';
import cssEspace from '../../../site/src/styles/espace.css?inline';

/* ------------------------------------------------------------------ */
/* Cadre d'aperçu : la page dans un iframe, avec les styles du site    */
/* ------------------------------------------------------------------ */

// Les polices déjà chargées par l'app (Cinzel, Source Sans), pour que l'aperçu ait l'allure du site.
function policesDeLApp() {
  const regles = [];
  for (const f of document.styleSheets) {
    try {
      for (const r of f.cssRules) if (r.type === CSSRule.FONT_FACE_RULE) regles.push(r.cssText);
    } catch {}
  }
  return regles.join('\n');
}

const CSS_CADRE = `
:root { --haut-entete: 0px; }
html { scroll-behavior: smooth; }
body { font-size: 1.0625rem; }
.espace-page { padding: 1.25rem 1rem 3rem; }
.espace-page .conteneur { max-width: 760px; margin: 0 auto; }
`;

/** Affiche ses enfants dans un iframe qui porte les styles du site (l'admin ne se mélange pas à la page). */
export function CadreSite({ children, largeur = 'telephone', cadreRef }) {
  const ref = useRef(null);
  const [corps, setCorps] = useState(null);
  useEffect(() => {
    const f = ref.current;
    const d = f.contentDocument;
    d.open();
    d.write(
      `<!doctype html><html lang="fr"><head><meta charset="utf-8"><base target="_blank"><style>${policesDeLApp()}\n${cssSite}\n${cssEspace}\n${CSS_CADRE}</style></head><body><div class="espace-page"><div class="conteneur etroit"></div></div></body></html>`,
    );
    d.close();
    setCorps(d.querySelector('.conteneur'));
    if (cadreRef) cadreRef.current = f;
  }, []);
  return (
    <div class={`apercu-espace ${largeur}`}>
      <iframe ref={ref} title="Aperçu de l’espace pèlerin" />
      {corps && createPortal(children, corps)}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pèlerin fictif pour l'aperçu en direct                               */
/* ------------------------------------------------------------------ */

const CAS = [
  { id: 'pelerin', nom: 'Pèlerin' },
  { id: 'payeur', nom: 'A inscrit plusieurs personnes' },
  { id: 'app', nom: 'Avec l’application' },
  { id: 'connexion', nom: 'Page de connexion' },
];
const MOMENTS = [
  { id: 'avant', nom: 'Avant' },
  { id: 'pendant', nom: 'Pendant' },
  { id: 'apres', nom: 'Après' },
];

const statique = (v) => (cb) => (cb(v), () => {});
const statiquePour = (v) => (_id, cb) => (cb(v), () => {});

/** Les vrais textes (infos, prières, questionnaire, tarifs, signatures) autour d'une personne d'exemple. */
function donneesFictives(vraies, cas, tarif) {
  const ici = new Date().toISOString();
  const moi = {
    id: 'apercu-bernadette',
    prenom: 'Bernadette',
    nom: 'Exemple',
    groupe: 'F',
    chapitre: 'apercu-chapitre',
    statut: 'inscrit',
    tarif,
    inscritLe: ici,
    amisInscrits: 2,
    reponses: { prenom: 'Bernadette', nom: 'Exemple' },
    app: cas === 'app',
    dossier: 'apercu-dossier',
    dossierPayeur: cas === 'payeur' ? 'apercu-dossier' : undefined,
  };
  const fille = { id: 'apercu-claire', prenom: 'Claire', nom: 'Exemple', groupe: 'F', statut: 'inscrit', tarif, inscritLe: ici, reponses: { prenom: 'Claire', nom: 'Exemple' }, dossier: 'apercu-dossier' };
  return {
    session: moi,
    donnees: {
      mode: 'apercu',
      ecouterContenus: vraies.ecouterContenus,
      ecouterQuestions: vraies.ecouterQuestions,
      ecouterConfig: vraies.ecouterConfig,
      ecouterResponsables: vraies.ecouterResponsables,
      ecouterChapitres: statique([{ id: 'apercu-chapitre', nom: 'Sainte-Odile', groupe: 'F' }]),
      ecouterMonDossier: statiquePour([moi, fille]),
      ecouterPrive: statiquePour({}),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Éditeur                                                             */
/* ------------------------------------------------------------------ */

export function AdminEspace({ donnees, membreId }) {
  if (membreId) return <VoirEspace donnees={donnees} id={membreId} />;
  return <EditeurEspace donnees={donnees} />;
}

function EditeurEspace({ donnees }) {
  const enregistre = useAbonnement((cb) => donnees.ecouterEspace(cb), [donnees], null);
  const config = useAbonnement((cb) => donnees.ecouterConfig(cb), [donnees], null);
  const [brouillon, setBrouillon] = useState(null);
  const [msg, setMsg] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [cas, setCas] = useState('pelerin');
  const [moment, setMoment] = useState('avant');
  const [largeur, setLargeur] = useState('telephone');
  const [ouverte, setOuverte] = useState('');
  const cadre = useRef(null);

  const base = useMemo(() => espaceComplet(enregistre ?? {}), [enregistre]);
  const r = brouillon ?? base;
  const modifie = !!brouillon && JSON.stringify(espaceAEnregistrer(brouillon)) !== JSON.stringify(espaceAEnregistrer(base));
  const fictif = useMemo(() => donneesFictives(donnees, cas, config?.tarifs?.[0]?.id), [donnees, cas, config]);

  // Ne pas perdre un texte en cours en quittant la page.
  useEffect(() => {
    if (!modifie) return;
    const garde = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    addEventListener('beforeunload', garde);
    return () => removeEventListener('beforeunload', garde);
  }, [modifie]);

  // En ouvrant une section, l'aperçu défile jusqu'à elle.
  const montrer = (id) => {
    const d = cadre.current?.contentDocument;
    const cible = id && d?.getElementById(id);
    if (cible) cible.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else d?.defaultView?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (enregistre === null) return <p class="discret">Chargement…</p>;

  const changer = (k, v) => {
    setBrouillon({ ...r, [k]: v });
    setMsg('');
  };
  const changerSection = (id, k, v) => {
    setBrouillon({ ...r, sections: r.sections.map((s) => (s.id === id ? { ...s, [k]: v } : s)) });
    setMsg('');
  };
  const deplacer = (i, sens) => {
    const sections = [...r.sections];
    const j = i + sens;
    if (j < 0 || j >= sections.length) return;
    [sections[i], sections[j]] = [sections[j], sections[i]];
    setBrouillon({ ...r, sections });
    setMsg('');
    setTimeout(() => montrer(sections[j].id), 50);
  };
  const champTexte = (t) => ({ value: r[t.id], onInput: (e) => changer(t.id, e.currentTarget.value), onFocus: () => t.groupe === 'connexion' ? setCas('connexion') : null });

  const enregistrer = async () => {
    setEnvoi(true);
    setMsg('');
    try {
      await donnees.enregistrerEspace(espaceAEnregistrer(r));
      setBrouillon(null);
      setMsg(donnees.mode === 'demo' ? 'Enregistré (démo : rien n’est publié).' : 'Enregistré. Les pèlerins voient déjà la nouvelle version de leur espace.');
    } catch (e) {
      setMsg(e.message);
    } finally {
      setEnvoi(false);
    }
  };
  const origine = () => {
    if (!confirm('Remettre tous les titres et textes d’origine, toutes les sections affichées, dans l’ordre d’origine ? (Rien n’est enregistré avant « Enregistrer ».)')) return;
    setBrouillon(espaceComplet({}));
    setMsg('');
  };

  const textesDe = (groupe) => TEXTES_ESPACE.filter((t) => t.groupe === groupe);

  return (
    <>
      <a class="retour" href="#/admin/site">
        ← Site internet
      </a>
      <h1>Espace pèlerin</h1>
      <p class="discret">
        Ce que voit chaque pèlerin inscrit sur{' '}
        <a href="https://himmelsweg.fr/mon-espace/" target="_blank" rel="noopener">
          himmelsweg.fr/mon-espace
        </a>
        . Chaque enregistrement est visible tout de suite. Pour voir l’espace d’un pèlerin précis, ouvrez sa fiche puis « Voir son espace pèlerin ».
      </p>

      <div class="espace-editeur">
        <div class="espace-reglages formulaire">
          <section class="carte">
            <h2>En-tête</h2>
            {textesDe('tete').map((t) => (
              <label key={t.id}>
                {t.nom}
                <input {...champTexte(t)} placeholder={t.defaut} />
              </label>
            ))}
            <p class="discret petit">Puis le prénom, le statut de l’inscription et le compte à rebours, qui s’écrivent tout seuls.</p>
          </section>

          <section class="carte">
            <h2>Sections, dans l’ordre</h2>
            <p class="discret petit">Décochez une section pour la masquer à tous. Les flèches changent l’ordre de la page et du sommaire.</p>
            <ol class="liste-sections">
              {r.sections.map((s, i) => {
                const d = SECTIONS_ESPACE.find((x) => x.id === s.id);
                const ouvert = ouverte === s.id;
                return (
                  <li key={s.id} class={`${s.visible ? '' : 'masquee'}${ouvert ? ' ouverte' : ''}`}>
                    <div class="section-ligne">
                      <label class="case" title={s.visible ? 'Affichée' : 'Masquée'}>
                        <input type="checkbox" checked={s.visible} onChange={(e) => changerSection(s.id, 'visible', e.currentTarget.checked)} aria-label={`Afficher « ${d.nom} »`} />
                      </label>
                      <button
                        type="button"
                        class="section-nom"
                        aria-expanded={ouvert}
                        onClick={() => {
                          setOuverte(ouvert ? '' : s.id);
                          if (!ouvert) {
                            if (s.id === 'inscrits') setCas('payeur');
                            else if (s.id === 'application') setCas('app');
                            else if (cas === 'connexion') setCas('pelerin');
                            setTimeout(() => montrer(s.id), 80);
                          }
                        }}
                      >
                        <strong>{d.nom}</strong>
                        <span>{s.visible ? (s.menu.trim() ? `Sommaire : ${s.menu}` : 'Hors du sommaire') : 'Masquée'}</span>
                      </button>
                      <span class="fleches">
                        <button type="button" class="fleche" disabled={i === 0} onClick={() => deplacer(i, -1)} aria-label={`Monter « ${d.nom} »`}>
                          ↑
                        </button>
                        <button type="button" class="fleche" disabled={i === r.sections.length - 1} onClick={() => deplacer(i, 1)} aria-label={`Descendre « ${d.nom} »`}>
                          ↓
                        </button>
                      </span>
                    </div>
                    {ouvert && (
                      <div class="section-champs">
                        <p class="discret petit">{d.aide}</p>
                        {!d.sansTitre && (
                          <label>
                            Titre
                            <input value={s.titre} placeholder={d.titre} onInput={(e) => changerSection(s.id, 'titre', e.currentTarget.value)} />
                          </label>
                        )}
                        <label>
                          Nom dans le sommaire <span class="discret">(vide : absente du sommaire)</span>
                          <input value={s.menu} placeholder={d.menu} onInput={(e) => changerSection(s.id, 'menu', e.currentTarget.value)} />
                        </label>
                        <label>
                          Texte d’introduction <span class="discret">(facultatif)</span>
                          <textarea rows={3} value={s.intro} onInput={(e) => changerSection(s.id, 'intro', e.currentTarget.value)} />
                        </label>
                        {(d.plus ?? []).map((p) => (
                          <label key={p.id}>
                            {p.nom}
                            {p.long ? (
                              <textarea rows={3} value={s[p.id]} placeholder={p.defaut} onInput={(e) => changerSection(s.id, p.id, e.currentTarget.value)} />
                            ) : (
                              <input value={s[p.id]} placeholder={p.defaut} onInput={(e) => changerSection(s.id, p.id, e.currentTarget.value)} />
                            )}
                          </label>
                        ))}
                        {d.lien && (
                          <a class="lien-bouton" href={d.lien.href}>
                            {d.lien.texte} →
                          </a>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          <section class="carte">
            <h2>Pied de page</h2>
            {textesDe('pied').map((t) => (
              <label key={t.id}>
                {t.nom}
                <textarea rows={2} {...champTexte(t)} />
              </label>
            ))}
          </section>

          <section class="carte">
            <h2>Page de connexion</h2>
            <p class="discret petit">Ce que voit une personne qui ouvre la page sans son lien personnel.</p>
            {textesDe('connexion').map((t) => (
              <label key={t.id}>
                {t.nom}
                {t.long ? <textarea rows={3} {...champTexte(t)} placeholder={t.defaut || 'Facultatif'} /> : <input {...champTexte(t)} placeholder={t.defaut} />}
              </label>
            ))}
          </section>

          <p class="discret petit">Mises en forme possibles dans les textes : **gras**, *italique*, - liste, [texte](https://adresse).</p>
        </div>

        <div class="espace-apercu">
          <div class="apercu-reglages">
            <div class="pilules" role="radiogroup" aria-label="Personne d’exemple">
              {CAS.map((c) => (
                <label key={c.id} class={cas === c.id ? 'choisi' : ''}>
                  <input type="radio" name="cas" checked={cas === c.id} onChange={() => setCas(c.id)} />
                  {c.nom}
                </label>
              ))}
            </div>
            <div class="apercu-ligne">
              {cas !== 'connexion' && (
                <div class="pilules petites" role="radiogroup" aria-label="Moment">
                  {MOMENTS.map((m) => (
                    <label key={m.id} class={moment === m.id ? 'choisi' : ''}>
                      <input type="radio" name="moment" checked={moment === m.id} onChange={() => setMoment(m.id)} />
                      {m.nom}
                    </label>
                  ))}
                </div>
              )}
              <div class="pilules petites" role="radiogroup" aria-label="Taille d’écran">
                {[
                  ['telephone', 'Téléphone'],
                  ['ordinateur', 'Ordinateur'],
                ].map(([id, nom]) => (
                  <label key={id} class={largeur === id ? 'choisi' : ''}>
                    <input type="radio" name="largeur" checked={largeur === id} onChange={() => setLargeur(id)} />
                    {nom}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <CadreSite largeur={largeur} cadreRef={cadre}>
            {cas === 'connexion' ? (
              <ConnexionEspace donnees={fictif.donnees} reglages={r} apercu />
            ) : (
              <EspaceConnecte key={cas} donnees={fictif.donnees} session={fictif.session} reglages={r} moment={moment} apercu />
            )}
          </CadreSite>
          <p class="discret petit centre">Aperçu avec une pèlerine d’exemple et les vrais textes Infos, Prier et Accueil. Rien n’y est modifiable.</p>
        </div>
      </div>

      <div class="barre-enregistrer">
        {msg && (
          <span class="discret" role="status">
            {msg}
          </span>
        )}
        <button type="button" class="lien-bouton voir-apercu" onClick={() => document.querySelector('.espace-apercu')?.scrollIntoView({ behavior: 'smooth' })}>
          Voir l’aperçu
        </button>
        <button type="button" class="lien-bouton" onClick={origine}>
          Textes d’origine
        </button>
        {modifie && (
          <button type="button" class="bouton secondaire" onClick={() => setBrouillon(null)}>
            Annuler les changements
          </button>
        )}
        <button type="button" class="bouton" disabled={!modifie || envoi} onClick={enregistrer}>
          {envoi ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* L'espace d'un vrai pèlerin, vu par l'admin                          */
/* ------------------------------------------------------------------ */

function VoirEspace({ donnees, id }) {
  const membres = useAbonnement((cb) => donnees.ecouterMembres(cb), [donnees], null);
  const dossiers = useAbonnement((cb) => donnees.ecouterDossiers(cb), [donnees], null);
  const reglages = useReglagesEspace(donnees);
  const [largeur, setLargeur] = useState('telephone');
  // Les mêmes données, mais « son dossier » se lit dans la liste des pèlerins (droits d'admin).
  const vue = useMemo(
    () => ({
      ...donnees,
      mode: 'apercu',
      ecouterMonDossier: (ref, cb) => donnees.ecouterMembres((liste) => cb((liste ?? []).filter((x) => x.dossier === ref))),
    }),
    [donnees],
  );

  if (membres === null || dossiers === null) return <p class="discret">Chargement…</p>;
  const m = membres.find((x) => x.id === id);
  if (!m) return <p class="discret">Fiche introuvable.</p>;

  // Comme le script : la personne qui a payé pour plusieurs voit aussi leurs fiches.
  const dossier = dossiers.find((d) => d.id === m.dossier);
  const payeur =
    !!dossier && (dossier.membres ?? []).length > 1 && String(m.email ?? '').trim().toLowerCase() === String(dossier.payeur?.email ?? '').trim().toLowerCase();
  const session = { ...m, estAdmin: false, roles: m.roles ?? [], dossierPayeur: payeur ? m.dossier : undefined };

  return (
    <>
      <a class="retour" href={`#/pelerins/${id}`}>
        ← Fiche de {m.prenom}
      </a>
      <h1>Espace de {`${m.prenom ?? ''} ${m.nom ?? ''}`.trim()}</h1>
      <p class="discret">
        Exactement ce que {m.prenom} voit sur himmelsweg.fr/mon-espace, en lecture seule.
        {m.app === true ? ' L’application lui est ouverte.' : ' L’application ne lui est pas ouverte (case sur sa fiche).'}
        {payeur && ' Cette personne a payé pour plusieurs : elle voit aussi leurs fiches.'}
      </p>
      <div class="apercu-ligne">
        <div class="pilules petites" role="radiogroup" aria-label="Taille d’écran">
          {[
            ['telephone', 'Téléphone'],
            ['ordinateur', 'Ordinateur'],
          ].map(([v, nom]) => (
            <label key={v} class={largeur === v ? 'choisi' : ''}>
              <input type="radio" name="largeur" checked={largeur === v} onChange={() => setLargeur(v)} />
              {nom}
            </label>
          ))}
        </div>
        <a class="lien-bouton" href="#/admin/espace">
          Modifier l’espace pèlerin
        </a>
      </div>
      <CadreSite largeur={largeur}>
        <EspaceConnecte donnees={vue} session={session} reglages={reglages} apercu />
      </CadreSite>
    </>
  );
}
