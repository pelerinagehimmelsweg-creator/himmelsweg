// « Prévenez-moi » : un visiteur laisse son e-mail pour être averti de l'ouverture des inscriptions.
// La fiche va dans la base de l'app (collection prevenir), où seuls les admins la lisent ;
// le script Google envoie le message à l'ouverture, puis efface l'adresse 30 jours plus tard.
import { emailValide } from './lettre';

const PROJET = 'himmelsweg-cbd26';
const BASE = `projects/${PROJET}/databases/(default)/documents`;

export interface Prevenir {
  prenom: string;
  email: string;
  groupe: 'F' | 'H';
}

/** Erreurs de saisie, en clair. */
export function erreursPrevenir(p: Prevenir): string[] {
  const e: string[] = [];
  if (!emailValide(p.email)) e.push('Indiquez une adresse e-mail valide.');
  if (p.groupe !== 'F' && p.groupe !== 'H') e.push('Indiquez si vous marcherez avec les femmes ou avec les hommes.');
  if (p.prenom.length > 40) e.push('Le prénom est trop long.');
  return e;
}

/** Les inscriptions sont-elles ouvertes ? null si on ne sait pas (pas de réseau…). */
export async function inscriptionsOuvertes(): Promise<boolean | null> {
  try {
    const rep = await fetch(`https://firestore.googleapis.com/v1/${BASE}/config/inscription`);
    if (!rep.ok) return null;
    const doc = await rep.json();
    return doc.fields?.ouverte?.booleanValue === true;
  } catch {
    return null;
  }
}

export async function enregistrerPrevenir(p: Prevenir): Promise<boolean> {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), (o) => o.toString(16).padStart(2, '0')).join('');
  const texte = (v: string) => ({ stringValue: v });
  const champs: Record<string, unknown> = { email: texte(p.email.trim().toLowerCase()), groupe: texte(p.groupe) };
  if (p.prenom.trim()) champs.prenom = texte(p.prenom.trim());
  try {
    const rep = await fetch(`https://firestore.googleapis.com/v1/${BASE}:commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        writes: [
          {
            update: { name: `${BASE}/prevenir/${id}`, fields: champs },
            currentDocument: { exists: false },
            updateTransforms: [{ fieldPath: 'date', setToServerValue: 'REQUEST_TIME' }],
          },
        ],
      }),
    });
    return rep.ok;
  } catch {
    return false;
  }
}
