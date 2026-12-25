import { applyTransparency, loadTransparency } from './utils/panelTransparency';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

applyTransparency(loadTransparency());

createRoot(document.getElementById('root')!).render(<App />);
