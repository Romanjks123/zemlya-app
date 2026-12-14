/** main.jsx — точка входу клієнтської частини: монтує React-застосунок у #root. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

createRoot(document.getElementById('root')).render(<App />);
