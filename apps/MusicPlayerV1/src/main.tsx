import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const CRASH_KEY = 'crash-tries';

// a throw while rendering unmounts the whole tree and leaves the screen black, which is easy to hit at boot while the
// phone's data is still half arrived. load the page again shortly instead, a few times at most
class Recover extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('player crashed', error);
    const tries = Number(sessionStorage.getItem(CRASH_KEY) ?? 0);
    if (tries >= 3) return;
    sessionStorage.setItem(CRASH_KEY, String(tries + 1));
    setTimeout(() => location.reload(), 2000);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="grid h-full w-full place-items-center bg-screen text-title text-dim">Restarting the player…</div>;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Recover>
      <App />
    </Recover>
  </StrictMode>,
);

// drawn: the boot guard in index.html stands down, and a later failure gets a fresh set of retries
document.documentElement.setAttribute('data-mounted', '');
setTimeout(() => {
  sessionStorage.removeItem('boot-tries');
  sessionStorage.removeItem(CRASH_KEY);
}, 30_000);
