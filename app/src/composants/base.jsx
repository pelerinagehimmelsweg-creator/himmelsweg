import { useEffect, useState } from 'preact/hooks';
import { enLignes, morceaux } from '../donnees/modele.js';

export function Texte({ texte }) {
  return (
    <div class="texte">
      {enLignes(texte).map((b, i) =>
        b.type === 'liste' ? (
          <ul key={i}>
            {b.items.map((it, j) => (
              <li key={j}>
                <Ligne texte={it} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            <Ligne texte={b.texte} />
          </p>
        ),
      )}
    </div>
  );
}

function Ligne({ texte }) {
  return morceaux(texte).map((m, i) =>
    m.lien ? (
      <a key={i} href={m.lien} target={m.lien.startsWith('http') ? '_blank' : undefined} rel="noopener">
        {m.t}
      </a>
    ) : m.gras ? (
      <strong key={i}>{m.t}</strong>
    ) : m.ital ? (
      <em key={i}>{m.t}</em>
    ) : (
      m.t
    ),
  );
}

export function useEnLigne() {
  const [enLigne, setEnLigne] = useState(navigator.onLine);
  useEffect(() => {
    const maj = () => setEnLigne(navigator.onLine);
    addEventListener('online', maj);
    addEventListener('offline', maj);
    return () => {
      removeEventListener('online', maj);
      removeEventListener('offline', maj);
    };
  }, []);
  return enLigne;
}

/** Abonnement à une source de données ; se réabonne quand `deps` change. */
export function useAbonnement(abonner, deps, initial) {
  const [val, setVal] = useState(initial);
  useEffect(() => {
    setVal(initial);
    return abonner(setVal);
  }, deps);
  return val;
}

export function Icone({ nom }) {
  const d = {
    accueil: 'M3 11l9-7 9 7M5 9.5V20h5v-6h4v6h5V9.5',
    infos: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 11v6M12 7.5v.01',
    prier: 'M12 3v18M7 8h10M5 21h14',
    pelerins: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 10v-1a6 6 0 0 1 12 0v1M17 11a3 3 0 1 0 0-6M22 21v-1a5 5 0 0 0-4-4.9',
    moi: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm-8 10a8 8 0 0 1 16 0',
    equipe: 'M4 21V8l8-5 8 5v13M9 21v-6h6v6M4 12h16',
    carte: 'M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4zM9 4v13.5M15 6.5V20',
    tableau: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    messages: 'M4 5h16v11H9l-5 4V5zM8 9h8M8 12h5',
    site: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z',
    reglages: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4',
  }[nom];
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d={d} />
    </svg>
  );
}
