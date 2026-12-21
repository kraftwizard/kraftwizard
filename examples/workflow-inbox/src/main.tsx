import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-themes/dark';
import './app.css';
import { App } from './App';
import { Decide } from './Decide';

// The forms renderer draws the claim form and every decision form with these.
registerAllComponents();

createRoot(document.getElementById('root')!).render(<StrictMode>{location.pathname === '/decide' ? <Decide /> : <App />}</StrictMode>);
