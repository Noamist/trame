import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/fraunces/latin-400.css';
import '@fontsource/fraunces/latin-400-italic.css';
import '@fontsource/fraunces/latin-500.css';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/fraunces/latin-700.css';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/manrope/latin-800.css';
import './index.css';
import './reader.css';
import { WeglotProvider } from '@weglot/translate-react/react';
import App from './App';

// Le lecteur (projet partagé en lecture seule) n'est chargé que pour les liens `#lecture=…`.
const ReaderApp = lazy(() => import('./reader/ReaderApp'));
const READER_HASH = '#lecture=';
const isReaderLink = window.location.hash.startsWith(READER_HASH);

// Un lien de lecture collé dans la barre d'adresse de l'atelier ouvre le lecteur après rechargement.
window.addEventListener('hashchange', () => {
  if (window.location.hash.startsWith(READER_HASH)) window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isReaderLink ? (
      <Suspense
        fallback={
          <div className="reader-state" role="status">
            <p>Ouverture de la lecture…</p>
          </div>
        }
      >
        <ReaderApp />
      </Suspense>
    ) : (
      <WeglotProvider>
        <App />
      </WeglotProvider>
    )}
  </StrictMode>,
);
