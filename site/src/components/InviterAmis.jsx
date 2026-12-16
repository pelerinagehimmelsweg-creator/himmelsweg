// himmelsweg.fr/inviter/ : la belle invitation de l'app (image story, vidéo, partages), sans compte.
// Page hors menu, ouverte par le bouton « Inviter des amis » des e-mails du secrétariat.
// Rien n'est lu ni envoyé : l'image est dessinée dans le navigateur (le mot d'invitation par défaut).
import { Inviter } from '../../../app/src/ecrans/inviter.jsx';

const demo = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
// Le composant de l'app n'a besoin que du mode et du réglage du mot (ici, le mot par défaut).
const donnees = { mode: demo ? 'demo' : 'site', ecouterConfigApp: (cb) => (cb({}), () => {}) };

export default function InviterAmis() {
  return <Inviter donnees={donnees} publique />;
}
