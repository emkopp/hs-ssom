// First, so it applies before any data is validated.
import './lib/csp.ts';
// Before the pages, so that a page's own style file wins over the general one.
import './styles/base.css';
import './styles/option-bar.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, createQueryClient } from './app.tsx';
import { createAppRouter } from './routes/router.tsx';

const root = document.getElementById('root');
if (!root) {
  throw new Error('Missing #root element');
}

createRoot(root).render(
  <StrictMode>
    <App router={createAppRouter()} queryClient={createQueryClient()} />
  </StrictMode>,
);
