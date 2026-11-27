import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import App from './App';
import { initFirebase } from './firebase';
import './index.css';
import store from './stores';

const container = document.getElementById('root');
if (!container) {
  throw new Error('#root not found');
}

initFirebase()
  .then(() => {
    createRoot(container).render(
      <StrictMode>
        <Provider store={store}>
          <App />
        </Provider>
      </StrictMode>
    );
  })
  .catch((error: unknown) => {
    console.error(error);
    container.textContent = error instanceof Error ? error.message : String(error);
  });
