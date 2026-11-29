// Placeholder entry so the scaffold builds. The Foundational web shell task replaces it.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

const root = document.getElementById('root');
if (!root) {
  throw new Error('Missing #root element');
}

createRoot(root).render(
  <StrictMode>
    <main>HS-SSOM Notes</main>
  </StrictMode>,
);
