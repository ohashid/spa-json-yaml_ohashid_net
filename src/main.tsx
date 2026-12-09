import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyDocumentLang, redirectToSavedLang } from './i18n/core';
import './styles/theme.css';
import './styles/app.css';

// 前に別の言語を選んでいたら、その言語のページへ移る (移るときは描かない)
if (!redirectToSavedLang()) {
  applyDocumentLang();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
