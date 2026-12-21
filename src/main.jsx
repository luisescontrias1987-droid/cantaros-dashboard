import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import UpdateBanner from './components/UpdateBanner.jsx';
import { DashboardProvider } from './store/DashboardContext.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <DashboardProvider>
      <App />
      <UpdateBanner />
    </DashboardProvider>
  </React.StrictMode>,
);
