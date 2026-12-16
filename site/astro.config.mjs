import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';

// Espace pèlerin (/mon-espace/) : il réutilise le code de l'app (app/src : base Firebase, questionnaire, mode démo).
// La configuration publique de Firebase et l'adresse du script Google sont lues dans app/.env.production.
const env = Object.fromEntries(
  readFileSync(new URL('../app/.env.production', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => /^VITE_[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);

export default defineConfig({
  site: 'https://himmelsweg.fr',
  trailingSlash: 'always',
  integrations: [preact()],
  vite: {
    // Les fichiers de app/src importent preact, firebase et yaml : on prend ceux du site, en un seul exemplaire.
    resolve: { dedupe: ['preact', 'firebase', 'yaml', 'qrcode-generator'] },
    server: { fs: { allow: ['..'] } },
    define: {
      __ESPACE__: JSON.stringify({
        firebase: {
          apiKey: env.VITE_FIREBASE_API_KEY,
          authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
          projectId: env.VITE_FIREBASE_PROJECT_ID,
          appId: env.VITE_FIREBASE_APP_ID,
          messagingSenderId: env.VITE_FIREBASE_APP_ID?.split(':')[1],
        },
        script: env.VITE_SCRIPT_URL,
      }),
    },
  },
});
