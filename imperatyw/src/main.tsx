import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans-condensed/latin-400.css'; import '@fontsource/ibm-plex-sans-condensed/latin-ext-400.css'; import '@fontsource/ibm-plex-sans-condensed/latin-500.css'; import '@fontsource/ibm-plex-sans-condensed/latin-ext-500.css'; import '@fontsource/ibm-plex-sans-condensed/latin-600.css'; import '@fontsource/ibm-plex-sans-condensed/latin-ext-600.css'; import '@fontsource/alegreya-sc/latin-700.css'; import '@fontsource/alegreya-sc/latin-ext-700.css';
import './styles/main.css';
import { App } from './app/App.tsx';
createRoot(document.getElementById('root')!).render(<App />);
