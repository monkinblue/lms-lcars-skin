import '@fontsource/antonio/400.css';
import '@fontsource/antonio/600.css';
import '@fontsource/antonio/700.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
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
