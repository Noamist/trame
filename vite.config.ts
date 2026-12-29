import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { weglotPlugin } from '@weglot/translate-react/vite';

/**
 * Le runtime Weglot charge les traductions depuis `/translations/<locale>.json`
 * (chemin absolu). On le rend relatif à la base pour que le site fonctionne
 * aussi sous un sous-dossier (GitHub Pages, par exemple).
 */
function weglotRelativeTranslations(): Plugin {
  let prefix = '/';
  return {
    name: 'trame-weglot-relative-translations',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      prefix = config.base === './' || config.base === '' ? './' : config.base.endsWith('/') ? config.base : `${config.base}/`;
    },
    transform(code, id) {
      if (!id.includes('@weglot/translate-react')) return null;
      const needle = '`/translations/${targetLocale}.json`';
      if (!code.includes(needle)) return null;
      return {
        code: code.split(needle).join('`' + prefix + 'translations/${targetLocale}.json`'),
        map: null,
      };
    },
  };
}

export default defineConfig(({ mode }) => {
  const { WEGLOT_API_KEY } = loadEnv(mode, '.', '');

  return {
    // Base relative : le même build fonctionne à la racine (freebuff.site)
    // et dans un sous-dossier (noamist.github.io/trame).
    base: './',
    plugins: [
      ...(WEGLOT_API_KEY && mode !== 'test' ? [weglotPlugin({ apiKey: WEGLOT_API_KEY, sourceRoot: 'src' })] : []),
      react(),
      weglotRelativeTranslations(),
    ],
    server: {
      host: '0.0.0.0',
      port: 3000,
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
    },
  };
});
