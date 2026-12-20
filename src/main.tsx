import '@fontsource-variable/geist';
import { createRoot } from 'react-dom/client';
import { injectObservatoryTheme } from './theme/m3eTheme';
import './index.css';
import App from './App.tsx';

injectObservatoryTheme();

createRoot(document.getElementById('root')!).render(<App />);
