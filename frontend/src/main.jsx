import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import './styles.css';
import { routes } from './app/routes.jsx';
import { store } from './app/store.js';
import { initializeSession } from './features/auth/Hooks/session.js';

initializeSession();

let scrollbarFadeTimeout;
document.addEventListener('scroll', () => {
  const root = document.documentElement;
  root.classList.add('is-scrolling');
  window.clearTimeout(scrollbarFadeTimeout);
  scrollbarFadeTimeout = window.setTimeout(() => root.classList.remove('is-scrolling'), 650);
}, { capture: true, passive: true });

const router = createBrowserRouter(routes);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  </React.StrictMode>,
);
