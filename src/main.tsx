import {StrictMode, Suspense, lazy} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';
import { registerSW } from 'virtual:pwa-register';
import { mostrarVersaoNova } from './avisoVersao';

// Register the PWA service worker with an update notification prompt.
const updateSW = registerSW({
  onNeedRefresh() {
    mostrarVersaoNova(() => {
      updateSW(true);
    });
  },
  onOfflineReady() {
    console.log('Aplicativo pronto para uso offline.');
  }
});

// VITE_APP_MODE=estoque gera o site separado só do Estoque; =catalogo, o site dos clientes.
// O valor é fixado no build, então o código do outro lado nem entra no pacote publicado.
const Root = lazy(() => ['estoque', 'catalogo'].includes(import.meta.env.VITE_APP_MODE) ? import('./StockSite.tsx') : import('./App.tsx'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}>
      <Root />
    </Suspense>
  </StrictMode>,
);
