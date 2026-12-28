import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/unbounded';
import '@fontsource-variable/onest';
import './styles.css';
import App from './App';
import { initServiceWorker } from './lib/swUpdate';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Регистрируем сервис-воркер только в продакшен-сборке (на GitHub Pages / в предпросмотре сборки).
initServiceWorker();
