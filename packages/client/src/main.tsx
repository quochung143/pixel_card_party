import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/press-start-2p/400.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import './styles/pixel.css';
import './styles/pixel-vi.css';
import { App } from './App';
import { unlockAudio } from './audio';

window.addEventListener('pointerdown', unlockAudio, { once: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
