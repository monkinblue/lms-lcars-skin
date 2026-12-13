import '@fontsource/antonio/latin-400.css';
import '@fontsource/antonio/latin-600.css';
import '@fontsource/antonio/latin-700.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '@/styles/lcars.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LmsProvider } from './state';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LmsProvider>
      <App />
    </LmsProvider>
  </React.StrictMode>,
);
