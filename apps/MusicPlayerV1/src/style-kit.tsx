// what every newer style is handed. the clock and the seek bar come in as render functions so the styles reuse the
// player's own, which live in App, without importing App back
import { createContext, useContext, type ReactNode } from 'react';

import type { Accent } from './artwork-color';
import { AHEAD_MS, BACK_MS } from './podcast';

export type StyleProps = {
  artUrl: string | null;
  title: string;
  artist: string;
  album: string | null;
  explicit: boolean;
  accent: Accent | null;
  playing: boolean;
  motion: boolean;
  upright: boolean;
  showTransport: boolean;
  progress: number;
  elapsed: number;
  duration: number;
  remaining: boolean;
  clock: (size: number, color?: string) => ReactNode;
  seek: (tint: string, tint2: string) => ReactNode;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
};

export function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// grapheme clusters, so a khmer consonant with its marks is one letter rather than several
export function cells(text: string): string[] {
  const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  return seg ? Array.from(seg.segment(text), s => s.segment) : Array.from(text);
}

// a stable small number per string, so each track gets its own tilt or shade and keeps it
export function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const PLAY = 'M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z';
const PAUSE = 'M7 5h3.2v14H7zM13.8 5H17v14h-3.2z';
const NEXT = 'M5 6.2v11.6a.8.8 0 0 0 1.2.7l8.3-5.8a.8.8 0 0 0 0-1.4L6.2 5.5a.8.8 0 0 0-1.2.7zM16 5.5h2.6v13H16z';

function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d={d} />
    </svg>
  );
}

// a circling arrow with the seconds it jumps inside, the way podcast players draw it
export function SkipIcon({ back, className }: { back: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round">
      <path d={back ? 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3' : 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3'} />
      <path d={back ? 'M6.7 3.2v3.5h3.5' : 'M17.3 3.2v3.5h-3.5'} />
      <text x="12" y="15.4" textAnchor="middle" fontSize="8" fontWeight="700" fill="currentColor" stroke="none">
        {(back ? BACK_MS : AHEAD_MS) / 1000}
      </text>
    </svg>
  );
}

// set while a podcast or audiobook plays, so previous and next draw as the jumps they now make
export const SkipMode = createContext(false);

// the button look picked in settings, handed down by the player so no style has to pass it along
export const ButtonLook = createContext<string>('auto');

// each look replaces the style's own button and play classes; the style's colour and spacing still apply
const LOOKS: Record<string, { button: string; play: string; wrap?: string }> = {
  round: { button: 'h-14 w-14 rounded-full bg-white/12', play: 'h-16 w-16 rounded-full bg-white text-black' },
  square: { button: 'h-14 w-14 rounded-xl bg-white/12', play: 'h-16 w-16 rounded-2xl bg-white text-black' },
  outline: { button: 'h-14 w-14 rounded-full ring-2 ring-current', play: 'h-16 w-16 rounded-full ring-[3px] ring-current' },
  glass: {
    button: 'h-14 w-14 rounded-full bg-white/15 ring-1 ring-white/30 backdrop-blur-md',
    play: 'h-16 w-16 rounded-full bg-white/25 ring-1 ring-white/40 backdrop-blur-md',
  },
  pill: { button: 'h-14 w-14', play: 'h-14 w-16', wrap: 'rounded-full bg-black/45 px-2 ring-1 ring-white/15 backdrop-blur-md' },
  minimal: { button: 'h-14 w-12 opacity-80', play: 'h-16 w-14' },
};

// previous, play and next in a row; each style dresses the play button through `play` and the other two through `button`
export function Transport({
  playing,
  onToggle,
  onPrev,
  onNext,
  className,
  play,
  button = 'p-2',
  icon = 'h-8 w-8',
}: {
  playing: boolean;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  className?: string;
  play?: string;
  button?: string;
  icon?: string;
}) {
  const look = LOOKS[useContext(ButtonLook)];
  const skip = useContext(SkipMode);
  if (look) {
    button = look.button;
    play = look.play;
  }
  return (
    <div className={`flex items-center ${className ?? ''} ${look?.wrap ?? ''}`}>
      <button aria-label={skip ? 'back 15 seconds' : 'previous'} onClick={onPrev} className={`grid place-items-center transition active:scale-90 ${button}`}>
        {skip ? <SkipIcon back className={icon} /> : <Icon d={NEXT} className={`-scale-x-100 ${icon}`} />}
      </button>
      <button
        aria-label={playing ? 'pause' : 'play'}
        onClick={onToggle}
        className={`grid place-items-center transition active:scale-90 ${play ?? 'p-2'}`}>
        <span key={playing ? 'pause' : 'play'} className="grid animate-pop place-items-center">
          <Icon d={playing ? PAUSE : PLAY} className={icon} />
        </span>
      </button>
      <button aria-label={skip ? 'ahead 30 seconds' : 'next'} onClick={onNext} className={`grid place-items-center transition active:scale-90 ${button}`}>
        {skip ? <SkipIcon back={false} className={icon} /> : <Icon d={NEXT} className={icon} />}
      </button>
    </div>
  );
}
