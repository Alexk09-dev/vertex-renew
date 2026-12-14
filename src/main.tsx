import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { installErrorMonitoring } from './lib/monitoring';
import './styles.css';

installErrorMonitoring();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
