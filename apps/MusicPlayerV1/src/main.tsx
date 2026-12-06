import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const CRASH_KEY = 'crash-tries';

// a throw while rendering unmounts the whole tree and leaves the screen black, which is easy to hit at boot while the
// phone's data is still half arrived. load the page again, waiting longer each time but never giving up, and show why
class Recover extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: unknown) {
    console.error('player crashed', error);
    const tries = Number(sessionStorage.getItem(CRASH_KEY) ?? 0);
    sessionStorage.setItem(CRASH_KEY, String(tries + 1));
    setTimeout(() => location.reload(), Math.min(2000 * 2 ** tries, 30_000));
  }

  render() {
    if (this.state.error === null) return this.props.children;
    return (
      <div className="grid h-full w-full place-content-center gap-3 bg-screen text-center text-dim" onClick={() => location.reload()}>
        <span className="text-title">Restarting the player…</span>
        <span className="max-w-[640px] font-mono text-eyebrow opacity-60">{this.state.error}</span>
      </div>
    );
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
