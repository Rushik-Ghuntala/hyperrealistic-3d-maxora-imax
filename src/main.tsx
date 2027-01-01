import { createRoot } from 'react-dom/client';
import '@fontsource-variable/anybody/wdth.css';
import '@fontsource-variable/sora/wght.css';
import './styles.css';
import App from './App';

createRoot(document.getElementById('root')!).render(<App />);

// ?show runs the guided one-minute show.
if (new URLSearchParams(location.search).has('show')) void import('./tour').then((t) => t.mount().offer());
