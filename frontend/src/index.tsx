import { startBrowserTelemetry } from '@/shared/browserTelemetry';
import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { Providers } from '@/app/providers';
import { AppErrorBoundary } from '@/shared/ui';

// Apply brand fonts when available without blocking first paint on a third party.
const fonts = document.querySelector<HTMLLinkElement>('#site-fonts');
if (fonts) {
  if (fonts.sheet) fonts.media = 'all';
  else
    fonts.addEventListener(
      'load',
      () => {
        fonts.media = 'all';
      },
      { once: true }
    );
}

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <StrictMode>
    <AppErrorBoundary>
      <Providers>
        <App />
      </Providers>
    </AppErrorBoundary>
  </StrictMode>
);

void startBrowserTelemetry(import.meta.env.VITE_FARO_URL, 'url-shortener-frontend');
