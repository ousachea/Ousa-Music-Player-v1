import { BridgethingClient, type ConnectionState, type PlayerState } from '@bridgething/client';
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

import { accentFrom, type Accent } from './artwork-color';
import { explicitFor, hdArtwork } from './hd-art';
import { holdDrops, usePhoneLink, type PhoneLink } from './link';
import { LibrarySheet } from './library';
import { usePresetSlots } from './presets';
import { useNightDim } from './dim';
import { activeIndex, useLyrics } from './lyrics';
import { requestId, useQueue, useThumbs, type Queue, type QueueTrack } from './queue';
import { Cartridge } from './cartridge';
import { CoverFlow } from './coverflow';
import { Ambient } from './ambient';
import { Comic } from './comic';
import { Dashboard } from './dashboard';
import { FilmStrip } from './filmstrip';
import { Jukebox } from './jukebox';
import { Magazine } from './magazine';
import { Departures } from './departures';
import { Handheld } from './handheld';
import { Scope } from './scope';
import { SheetMusic } from './sheet';
import { Speedo } from './speedo';
import { Stamp } from './stamp';
import { Vapor } from './vapor';
import { Mosaic } from './mosaic';
import { Neon } from './neon';
import { Night } from './night';
import { Pixel } from './pixel';
import { Polaroid } from './polaroid';
import { Receipt } from './receipt';
import { SplitFlap } from './splitflap';
import { Terminal } from './terminal';
import { Ticket } from './ticket';
import { Tuner } from './tuner';
import { Typewriter } from './typewriter';
import { ButtonLook, Transport, useExit, type StyleProps } from './style-kit';
import { version } from '../public/manifest.json';
import { POCKET_BODIES, Pocket } from './pocket';
import { GLOWS, PixelNote, Stereo, glowColor } from './stereo';
import { useClock, type ClockParts } from './clock';
import { AUTO_PULSE_BPM, BUTTONS, IDLE_OFF, LYRIC_SIZE_MAX, LYRIC_SIZE_MIN, PULSE_BPM_MAX, PULSE_BPM_MIN, FRAMES, STYLE_GROUPS, THEMES, usePrefs, type Prefs, type Seek as SeekKind } from './config';
import { useUpdateCheck, type UpdateState } from './update';
import { daemonUrl } from './daemon';
import { FitTitle, TitleScale } from './fit-title';
import { Cells, Dots, Glow, Hand, Pill, Pulse, Ruler, Stripes } from './seekbars';
import { BACKDROP, GROUPS, STYLE_ROWS, shown, type Row } from './settings-layout';

const SCRUB_COMMIT_MS = 340;
// one rotary detent lands around deltaX 1, so a detent is a volume step
const WHEEL_PER_STEP = 1;
// a hard spin should not queue a hundred commands at the daemon
const MAX_STEPS_PER_EVENT = 3;
const HUD_MS = 1400;
// how long a knob press waits for a second or third one before it commits to an action
const MULTI_CLICK_MS = 300;
// a phone link that drops this briefly keeps the last song on screen, paused, rather than flashing the empty screen
const HOLD_MS = 20000;
// the panel is only reachable by a hardware button, so say so once and then stop
const HINT_KEY = 'hint.settingsSeen';
const HINT_MS = 7000;
// long enough that the note is not the first thing a track does, short enough to still be about it
const TIP_DELAY_MS = 6000;
const WHEEL_SCROLL_PX = 26;
// presses of the button under the wheel inside this count together: one opens the settings, two show or hide the
// on-screen buttons, three turn the screen off
const DOUBLE_PRESS_MS = 300;
// holding the wheel this long likes the song; holding a preset this long saves to it
const HOLD_MS_LIKE = 600;
const HOLD_MS_SAVE = 800;
const TOAST_MS = 1600;
// the sleep timer steps through these minutes, then back off
const SLEEP_STEPS = [15, 30, 60];
// the seek bar each style gets on Auto: the wave for Poster, a neon line in the dark and on the jukebox, cells on
// the board, ink on the polaroid; the rest keep the plain line
const AUTO_SEEK: Partial<Record<Prefs['theme'], SeekKind>> = {
  poster: 'wave',
  night: 'glow',
  flap: 'cells',
  jukebox: 'glow',
  polaroid: 'hand',
  neon: 'glow',
  tuner: 'ruler',
  typewriter: 'ruler',
  ticket: 'dots',
  comic: 'pill',
};
// how long a browsed lyric view stays put before it goes back to following the song
const LYRIC_BROWSE_MS = 5000;
// how long the blurred art takes to dissolve from one track to the next
const BACKDROP_FADE_MS = 700;
// a swipe has to travel this far, and stay flat enough, to count as one rather than a stray drag
const SWIPE_MIN_PX = 70;
// a pull up from the bottom edge opens the queue, which is a shorter throw than a track swipe
const SHEET_EDGE_PX = 110;
const QUEUE_MAX = 60;
const SHEET_PULL_PX = 55;
const SWIPE_MAX_DRIFT = 0.7;

type Volume = { level: number; muted: boolean };

// the rotary reports a horizontal delta and nothing vertical. a trackpad almost never does, so
// requiring the horizontal to dominate is what separates a turn of the wheel from a two finger scroll
function turned(e: WheelEvent) {
  return e.deltaX !== 0 && Math.abs(e.deltaX) > Math.abs(e.deltaY);
}

function clock(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export default function App() {
  const client = useMemo(() => new BridgethingClient({ url: daemonUrl() }), []);
  const { prefs, setPref } = usePrefs(client);
  const wallClock = useClock(client, prefs.clock, prefs.clockSeconds, prefs.clockFormat);
  // a clock of its own, so auto still follows the phone's time with the on-screen clock turned off
  const dayClock = useClock(client, prefs.theme === 'stereo' && prefs.stereoMode === 'auto', false, 'h24');
  const stereoDay =
    prefs.stereoMode === 'light' || (prefs.stereoMode === 'auto' && Number(dayClock?.hour ?? NaN) % 24 < 12);
  const [panel, setPanel] = useState(false);
  // a style's own settings slide over the style grid; the button under the wheel steps back from them first
  const [stylePage, setStylePage] = useState(false);
  const backPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backCount = useRef(0);
  const modePress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modeCount = useRef(0);
  // the device has no true off, so the backlight goes to its floor under a black cover and comes back as it was
  const [dark, setDark] = useState(false);
  const wakeTo = useRef<{ mode: 'auto' | 'manual'; level: number } | null>(null);
  const darkNow = useRef(false);
  const screenOff = useCallback(async () => {
    setDark(true);
    darkNow.current = true;
    const r = await client.hardware.stateGet();
    // a wake that beat the reply must not be followed by the dimming
    if (!darkNow.current) return;
    if (r.ok) wakeTo.current = r.response.state.brightness;
    // a level is refused in auto mode, so manual has to land first
    await client.hardware.displaySetMode({ mode: 'manual' }).catch(() => {});
    client.hardware.displaySetLevel({ level: 0 }).catch(() => {});
  }, [client]);
  const wake = useCallback(() => {
    setDark(false);
    darkNow.current = false;
    const was = wakeTo.current;
    wakeTo.current = null;
    if (was?.mode === 'auto') client.hardware.displaySetMode({ mode: 'auto' }).catch(() => {});
    else client.hardware.displaySetLevel({ level: was?.level || 1 }).catch(() => {});
  }, [client]);
  useNightDim(client, prefs.nightDim, dark);
  // car mode reads from further away: index.css grows everything sized in rem and the transport icons under this
  useEffect(() => {
    document.documentElement.toggleAttribute('data-car', prefs.car);
  }, [prefs.car]);
  // the input that wakes the screen is spent on waking it, so a press in the dark never skips a song
  useEffect(() => {
    if (!dark) return;
    const swallow = (e: Event) => {
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.type !== 'keyup' && e.type !== 'pointerup') wake();
    };
    const kinds = ['keydown', 'keyup', 'wheel', 'pointerdown', 'pointerup', 'touchstart'];
    kinds.forEach(k => window.addEventListener(k, swallow, { capture: true, passive: false }));
    // leaving the app in the dark would strand the launcher at the floor too
    window.addEventListener('pagehide', wake);
    return () => {
      kinds.forEach(k => window.removeEventListener(k, swallow, { capture: true }));
      window.removeEventListener('pagehide', wake);
    };
  }, [dark, wake]);
  // the settings open on the general page; a style's own settings are a page of their own under it
  const [sheet, setSheet] = useState(false);
  const [library, setLibrary] = useState(false);
  const queueExit = useExit(sheet, prefs.motion ? 210 : 0);
  const libraryExit = useExit(library, prefs.motion ? 210 : 0);
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flash = useCallback((text: string) => {
    setToast(t => ({ text, n: (t?.n ?? 0) + 1 }));
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);
  // a sleep timer lives only as long as the app; it is not a setting
  const [sleepAt, setSleepAt] = useState<{ at: number; minutes: number } | null>(null);
  const presetSlots = usePresetSlots(client);
  const [pocketArt, setPocketArt] = useState(false);
  const [hint, setHint] = useState(false);
  const [tip, setTip] = useState(false);
  const [tipAgain, setTipAgain] = useState(true);
  const hintSaved = useRef(false);
  const [conn, setConn] = useState<ConnectionState>(client.connectionState);
  const [state, setState] = useState<PlayerState | null>(null);
  const link = usePhoneLink(client);
  // set while a dropped song is being held on screen in case the phone comes straight back
  const [held, setHeld] = useState(false);
  // lets the hold go early, with the empty state the phone sent
  const release = useRef<() => void>(() => {});
  const [artUrl, setArtUrl] = useState<string | null>(null);
  const [accent, setAccent] = useState<Accent | null>(null);
  const [volume, setVolume] = useState<Volume | null>(null);
  const [hud, setHud] = useState(false);

  // a phone that is still connected stopped the song rather than dropped it, so the hold lets go after a beat
  useEffect(() => {
    if (!held || link.linked !== true) return;
    const timer = setTimeout(() => release.current(), 4000);
    return () => clearTimeout(timer);
  }, [held, link.linked]);

  useEffect(() => {
    const offConn = client.on(event => {
      if (event.type === 'open' || event.type === 'close' || event.type === 'connecting') {
        setConn(client.connectionState);
      }
    });
    const drops = holdDrops(setState, setHeld, HOLD_MS);
    release.current = drops.release;
    const take = drops.take;
    const offSnapshot = client.player.onSnapshot(reply => take(reply.state));
    client.player.stateGet().then(r => r.ok && take(r.response.state));
    return () => {
      offConn();
      offSnapshot();
      drops.cancel();
    };
  }, [client]);

  const accentOn = prefs.accent === 'artwork' ? accent : null;
  // Cover is drawn after a lock screen, which has a plain line and no room for a wave, so it keeps
  // one whatever the seek setting says; every other style honours the choice
  const seekStyle: SeekKind =
    prefs.theme === 'widget' ? 'bar' : prefs.seek === 'auto' ? (AUTO_SEEK[prefs.theme] ?? 'bar') : prefs.seek;
  const seekDot = prefs.seekDot === 'auto' ? prefs.theme !== 'widget' : prefs.seekDot === 'on';
  const ownsVolume = (prefs.theme === 'widget' && prefs.coverVolume) || prefs.theme === 'stereo' || prefs.theme === 'pocket';
  // a quarter turn lays the player out portrait, where a square cover cannot sit beside the track
  const upright = prefs.rotate === 90 || prefs.rotate === 270;
  const track = state?.track ?? null;
  const [foundArtist, setFoundArtist] = useState<string | null>(null);
  const [explicit, setExplicit] = useState(false);
  const artistName = track?.artist ?? foundArtist;
  const lyrics = useLyrics(
    client,
    prefs.theme === 'lyrics' || prefs.theme === 'dial' ? (track?.persistentId ?? track?.title ?? null) : null,
  );
  // the queue is only read while the sheet is up: it is the phone's, and nothing else here wants it
  // Flow fans the queue out either side of the cover, so it reads the queue the whole time it is on
  // Jukebox lays the queue out as its selector, so it reads it the whole time too
  // Mosaic walls the screen with the history, so it reads the queue too
  const queue = useQueue(
    client,
    sheet || prefs.theme === 'flow' || prefs.theme === 'jukebox' || prefs.theme === 'mosaic' || prefs.theme === 'film' || prefs.theme === 'departures',
    track?.persistentId ?? track?.title ?? null,
  );
  const flowThumbs = useThumbs(
    client,
    prefs.theme === 'flow'
      ? [...(queue?.items ?? []).slice(0, 3), ...(queue?.previous ?? []).slice(-3)].flatMap(t => (t.artworkId ? [t.artworkId] : []))
      : prefs.theme === 'jukebox'
        ? [...(queue?.items ?? []).slice(0, 8), ...(queue?.previous ?? []).slice(-9)].flatMap(t => (t.artworkId ? [t.artworkId] : []))
        : prefs.theme === 'mosaic' || prefs.theme === 'film'
          ? // the whole history, since repeats are dropped from the wall and it still has to fill
            [...new Set((queue?.previous ?? []).flatMap(t => (t.artworkId ? [t.artworkId] : [])))]
          : [],
  );
  const playback = state?.playback ?? null;
  const artworkId = track?.artworkId ?? null;
  const playing = playback?.state === 'playing';
  const duration = track?.durationMs ?? 0;

  // the phone's own heart for the song, kept in step with a like made anywhere else
  const [liked, setLiked] = useState<boolean | null>(null);
  // likes go to the linked music service; an iphone reporting over its accessory link has none to send them to
  const [unlinked, setUnlinked] = useState(false);
  useEffect(() => {
    const take = (provider: string) => setUnlinked(provider === 'none');
    client.capabilities
      .get()
      .then(r => r.ok && take(r.response.capabilities.musicProvider))
      .catch(() => {});
    return client.capabilities.onSnapshot(s => take(s.capabilities.musicProvider));
  }, [client]);
  useEffect(() => setLiked(track?.liked ?? null), [track?.uri, track?.liked]);
  useEffect(() => {
    const uri = track?.uri;
    if (!uri) return;
    return client.library.onFavoriteChanged(f => {
      if (f.uri === uri) setLiked(f.liked);
    });
  }, [client, track?.uri]);
  const toggleLike = useCallback(() => {
    if (unlinked || !track?.uri) return flash('Liking needs Spotify linked in the bridgething app');
    const next = !liked;
    setLiked(next);
    client.library
      .favoritesSet({ item: { uri: track.uri, kind: 'track', persistentId: track.persistentId }, liked: next })
      .catch(() => setLiked(!next));
    flash(next ? '♥ Added to Liked Songs' : 'Removed from Liked Songs');
  }, [client, track?.uri, track?.persistentId, liked, flash, unlinked]);

  const playRow = useCallback(
    (uri: string, name: string) => {
      client.player.play({ uri, context: null }).catch(() => flash('The phone could not play that'));
      flash(`▶ ${name}`);
    },
    [client, flash],
  );

  const stepSleep = useCallback(() => {
    const at = sleepAt ? SLEEP_STEPS.indexOf(sleepAt.minutes) + 1 : 0;
    const minutes = SLEEP_STEPS[at];
    setSleepAt(minutes ? { at: Date.now() + minutes * 60_000, minutes } : null);
    flash(minutes ? `Music stops in ${minutes} min` : 'Sleep timer off');
  }, [sleepAt, flash]);
  useEffect(() => {
    if (!sleepAt) return;
    const timer = setTimeout(() => {
      client.player.pause();
      setSleepAt(null);
      screenOff();
    }, sleepAt.at - Date.now());
    return () => clearTimeout(timer);
  }, [client, sleepAt, screenOff]);

  // a player left paused does not need to light the room
  useEffect(() => {
    if (!prefs.idleOff || playing || dark) return;
    const timer = setTimeout(screenOff, prefs.idleOff * 60_000);
    return () => clearTimeout(timer);
  }, [prefs.idleOff, playing, dark, screenOff]);

  useEffect(() => {
    if (!artworkId) {
      setArtUrl(null);
      setAccent(null);
      return;
    }
    let revoked = false;
    let blobUrl: string | null = null;
    (async () => {
      const result = await client.asset.get({ id: artworkId, requestId: requestId() });
      if (revoked) return;
      if (result.ok) {
        const bytes = new Uint8Array(result.response.bytes as unknown as number[]);
        const blob = new Blob([bytes], { type: result.response.mime ?? 'image/jpeg' });
        blobUrl = URL.createObjectURL(blob);
        setArtUrl(blobUrl);
        const next = await accentFrom(blob);
        if (!revoked) setAccent(next);
      }
    })();
    return () => {
      revoked = true;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [client, artworkId]);

  // the daemon's 512 shows immediately; the sharper copy replaces it when it arrives
  useEffect(() => {
    if (!prefs.hdArt || (!track?.album && !track?.title)) return;
    let stale = false;
    setFoundArtist(null);
    hdArtwork(client, { artist: track.artist ?? null, album: track.album ?? null, title: track.title ?? null })
      .then(async found => {
        if (stale || !found) return;
        setArtUrl(found.url);
        if (found.artist) setFoundArtist(found.artist);
        // the sharper source also gives the palette more to work with
        const blob = await fetch(found.url).then(r => r.blob());
        if (!stale) setAccent(await accentFrom(blob));
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [client, prefs.hdArt, track?.artist, track?.album, track?.title]);

  useEffect(() => setBrowse(0), [track?.persistentId, track?.title, prefs.theme]);

  useEffect(() => {
    setExplicit(false);
    if (!prefs.hdArt || !track?.title) return;
    let stale = false;
    explicitFor(client, { artist: track.artist ?? null, title: track.title })
      .then(flag => {
        if (!stale && flag) setExplicit(true);
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [client, prefs.hdArt, track?.artist, track?.title]);

  useEffect(() => {
    if (!prefs.tip || !prefs.transport || !track) return;
    const id = setTimeout(() => setTip(true), TIP_DELAY_MS);
    return () => clearTimeout(id);
  }, [prefs.tip, prefs.transport, track]);

  // snapshots are sparse, so the bar runs off an anchor and wall clock between them
  const anchor = useRef({ posMs: 0, at: 0 });
  const [, setTick] = useState(0);
  const [scrub, setScrub] = useState<number | null>(null);

  useEffect(() => {
    if (!playback) return;
    anchor.current = { posMs: playback.positionMs + (playback.positionAgeMs ?? 0), at: Date.now() };
    setTick(t => t + 1);
    setScrub(null);
  }, [playback?.positionMs, playback?.state, track?.persistentId]);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setTick(t => t + 1), 250);
    return () => clearInterval(id);
  }, [playing]);

  const live = playing ? anchor.current.posMs + (Date.now() - anchor.current.at) : anchor.current.posMs;
  const elapsed = Math.min(duration || live, Math.max(0, scrub ?? live));
  const progress = duration > 0 ? elapsed / duration : 0;

  const commit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seek = useCallback(
    (positionMs: number) => {
      const next = Math.min(duration, Math.max(0, positionMs));
      setScrub(next);
      if (commit.current) clearTimeout(commit.current);
      commit.current = setTimeout(() => client.player.seekTo({ positionMs: Math.round(next) }), SCRUB_COMMIT_MS);
    },
    [client, duration],
  );

  useEffect(() => {
    let stale = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    client.doc
      .get({ key: HINT_KEY })
      .then(r => {
        if (stale || !r.ok || r.response.value) return;
        setHint(true);
        timer = setTimeout(() => setHint(false), HINT_MS);
      })
      .catch(() => {});
    return () => {
      stale = true;
      if (timer) clearTimeout(timer);
    };
  }, [client]);

  useEffect(() => {
    if (!panel) return;
    setHint(false);
    if (hintSaved.current) return;
    hintSaved.current = true;
    client.doc.set({ key: HINT_KEY, value: 'true' });
  }, [panel, client]);

  const hudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashHud = useCallback(() => {
    setHud(true);
    if (hudTimer.current) clearTimeout(hudTimer.current);
    hudTimer.current = setTimeout(() => setHud(false), HUD_MS);
  }, []);

  useEffect(() => {
    const off = client.audio.onVolumeChanged(msg => {
      setVolume({ level: msg.level, muted: msg.muted });
      flashHud();
    });
    return off;
  }, [client, flashHud]);

  const toggle = useCallback(() => {
    if (playback?.state === 'playing') client.player.pause();
    else client.player.resume();
  }, [client, playback?.state]);

  // the daemon owns the step size and the clamping, and its level cannot be read back, so nudge rather than compute one
  const detents = useRef(0);
  const swipeFrom = useRef<{ x: number; y: number; inList: boolean } | null>(null);
  // the player itself, so a swipe can carry it with the finger before the skip lands
  const swipeEl = useRef<HTMLDivElement>(null);

  // lines away from the one being sung, while the wheel is being used to read ahead or back
  const [browse, setBrowse] = useState(0);
  const browseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // a track can also change on its own when one ends, which counts as going forward
  const skipDir = useRef<'next' | 'prev'>('next');
  const goNext = useCallback(() => {
    skipDir.current = 'next';
    client.player.skipNext();
  }, [client]);
  const goPrev = useCallback(
    (allowSeeking: boolean) => {
      skipDir.current = 'prev';
      client.player.skipPrev({ allowSeeking });
    },
    [client],
  );

  // one press plays or pauses, two skip forward, three skip back
  const clicks = useRef(0);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const press = useCallback(() => {
    clicks.current += 1;
    if (clickTimer.current) clearTimeout(clickTimer.current);
    clickTimer.current = setTimeout(() => {
      const count = clicks.current;
      clicks.current = 0;
      if (count === 1) toggle();
      else if (count === 2) {
        goNext();
        flash('Next ›');
      }
      // a triple press means the previous track, never a restart of this one
      else {
        goPrev(false);
        flash('‹ Previous');
      }
    }, MULTI_CLICK_MS);
  }, [flash, goNext, goPrev, toggle]);
  // a press that is still down: the wheel likes on a hold, a favourites preset saves on one
  const holdKey = useRef<{ key: string; done: boolean; timer: ReturnType<typeof setTimeout> } | null>(null);

  useEffect(() => {
    // both modes go through the same detent gate, so a click means the same amount either way
    const onWheel = (e: WheelEvent) => {
      if (panel || library || !turned(e)) return;
      detents.current += e.deltaX;
      const steps = Math.trunc(detents.current / WHEEL_PER_STEP);
      if (!steps) return;
      detents.current -= steps * WHEEL_PER_STEP;
      const count = Math.min(Math.abs(steps), MAX_STEPS_PER_EVENT);

      // in Lyrics the wheel belongs to the words: a detent is a line, and landing on one plays from
      // it. that is worth more than volume here, so it takes the wheel whatever the setting says
      if (sheet) {
        const list = document.querySelector<HTMLElement>('[data-queue-list]');
        if (list) list.scrollTop += e.deltaX * WHEEL_SCROLL_PX;
        return;
      }
      if (prefs.theme === 'lyrics' && lyrics.state === 'timed') {
        // the wheel reads, it does not scrub: the song keeps playing and the view comes back on its own
        const at = Math.max(0, activeIndex(lyrics.lines, scrub ?? live));
        setBrowse(b => {
          const next = b + Math.sign(steps) * count;
          return Math.min(lyrics.lines.length - 1 - at, Math.max(-at, next));
        });
        if (browseTimer.current) clearTimeout(browseTimer.current);
        browseTimer.current = setTimeout(() => setBrowse(0), LYRIC_BROWSE_MS);
        return;
      }
      if (prefs.theme === 'lyrics' && lyrics.state === 'plain') {
        const page = document.querySelector<HTMLElement>('[data-lyric-page]');
        if (page) page.scrollTop += e.deltaX * WHEEL_SCROLL_PX;
        return;
      }

      if (prefs.wheel === 'seek') {
        if (!duration) return;
        seek((scrub ?? live) + Math.sign(steps) * count * prefs.seekSeconds * 1000);
        return;
      }

      for (let i = 0; i < count; i++) {
        if (steps > 0) client.audio.volumeUp();
        else client.audio.volumeDown();
      }
      flashHud();
    };
    const hold = (key: string, ms: number, then: () => void) => {
      if (holdKey.current) clearTimeout(holdKey.current.timer);
      const held = { key, done: false, timer: setTimeout(() => ((held.done = true), then()), ms) };
      holdKey.current = held;
    };
    const favourites = prefs.presets === 'favourites';
    const onKey = (e: KeyboardEvent) => {
      // the library takes the keys for itself while it is open
      if (e.repeat || library) return;
      // the press lands on release, so a hold can like the song instead
      if (e.key === ' ' || e.key === 'Enter') hold(e.key, HOLD_MS_LIKE, toggleLike);
      else if (favourites && ['1', '2', '3', '4'].includes(e.key)) {
        const n = e.key;
        hold(n, HOLD_MS_SAVE, () =>
          presetSlots.save(n, state).then(slot => flash(slot ? `Saved ${slot.name} to preset ${n}` : 'Nothing playing to save')),
        );
      }
      else if (e.key === 'Escape') {
        if (sheet) setSheet(false);
        else if (panel && stylePage) setStylePage(false);
        else {
          // every press waits out the window, so a double or triple press never flashes the settings open
          backCount.current += 1;
          if (backPress.current) clearTimeout(backPress.current);
          backPress.current = setTimeout(() => {
            const count = backCount.current;
            backCount.current = 0;
            backPress.current = null;
            if (count === 1) setPanel(open => !open);
            else if (count === 2) {
              setPref('transport', prefs.transport ? 'false' : 'true');
              flash(prefs.transport ? 'On-screen buttons hidden' : 'On-screen buttons shown');
            } else if (count === 3) {
              setPref('car', prefs.car ? 'false' : 'true');
              flash(prefs.car ? 'Desk mode' : 'Car mode');
            } else screenOff();
          }, DOUBLE_PRESS_MS);
        }
      }
      else if (e.key === 'ArrowLeft' || e.key === '1') goPrev(true);
      else if (e.key === '2') toggle();
      else if (e.key === 'ArrowRight' || e.key === '3') goNext();
      else if (e.key === '4') setPref('rotate', String((prefs.rotate + 90) % 360));
      // the button past the four presets; the launcher still owns five fast presses of it. no button
      // sends 5, so it costs the device nothing and gives a keyboard the same thing in reach
      // a held mode button is the device's way home, so the style only moves on a short press, on release
      else if (e.key === 'm' || e.key === 'M' || e.key === '5') hold(e.key, HOLD_MS_LIKE, () => {});
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const held = holdKey.current;
      if (!held || held.key !== e.key) return;
      clearTimeout(held.timer);
      holdKey.current = null;
      if (held.done) return;
      if (e.key === ' ' || e.key === 'Enter') return press();
      if (e.key === 'm' || e.key === 'M' || e.key === '5') {
        // a double press trades car and desk, so a single press waits out the window before it moves the style
        modeCount.current += 1;
        if (modePress.current) clearTimeout(modePress.current);
        modePress.current = setTimeout(() => {
          const count = modeCount.current;
          modeCount.current = 0;
          modePress.current = null;
          if (count === 1) setPref('theme', THEMES[(THEMES.indexOf(prefs.theme) + 1) % THEMES.length]);
          else if (count === 2) {
            setPref('car', prefs.car ? 'false' : 'true');
            flash(prefs.car ? 'Desk mode' : 'Car mode');
          }
        }, DOUBLE_PRESS_MS);
        return;
      }
      const slot = presetSlots.slots[e.key];
      if (slot) playRow(slot.uri, slot.name);
      else flash(`Hold ${e.key} to save what is playing`);
    };
    // a flick across the screen skips a track. the seek bar and the buttons take their own pointer
    // events first, so a swipe only ever starts on the artwork or the empty parts of the layout
    // the origin lives in a ref because this effect re-registers on every progress tick, and a
    // local would be wiped between the press and the release
    const onDown = (e: globalThis.PointerEvent) => {
      if (panel || library) return;
      const target = e.target instanceof Element ? e.target : null;
      // a drag round a click wheel is a turn, not a flick
      if (target?.closest('[data-no-swipe]')) return void (swipeFrom.current = null);
      swipeFrom.current = { x: e.clientX, y: e.clientY, inList: !!target?.closest('[data-queue-list]') };
    };
    // 0 springs the player back to rest; anything else pins it under the finger with no easing
    const follow = (px: number) => {
      const el = swipeEl.current;
      if (!el) return;
      el.style.transition = px ? 'none' : 'translate 220ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.translate = px ? `${px}px 0` : '';
    };
    const onMove = (e: globalThis.PointerEvent) => {
      const from = swipeFrom.current;
      if (!from || from.inList || sheet || !prefs.motion) return;
      const start = toLayout(from.x, from.y, prefs.rotate);
      const now = toLayout(e.clientX, e.clientY, prefs.rotate);
      const dx = now.x - start.x;
      // a few pixels of slack, so a tap on a button never nudges the player
      if (Math.abs(dx) < 8 || Math.abs(now.y - start.y) > Math.abs(dx)) return follow(0);
      // the player rides the finger up to the skip point, then pulls against a rubber band past it
      const over = Math.abs(dx) - SWIPE_MIN_PX;
      follow(Math.sign(dx) * (over > 0 ? SWIPE_MIN_PX + over * 0.3 : Math.abs(dx)));
    };
    const onUp = (e: globalThis.PointerEvent) => {
      const from = swipeFrom.current;
      if (!from) return;
      swipeFrom.current = null;
      follow(0);
      const start = toLayout(from.x, from.y, prefs.rotate);
      const end = toLayout(e.clientX, e.clientY, prefs.rotate);
      const dx = end.x - start.x;
      const dy = end.y - start.y;

      // a pull up off the bottom edge brings the queue in, and a push back down sends it away
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > SHEET_PULL_PX) {
        // dragging the list itself is how it scrolls, so only a pull on the sheet, or one from the
        // top of a list already at its top, puts it away
        const list = document.querySelector<HTMLElement>('[data-queue-list]');
        if (sheet && dy > 0 && (!from.inList || (list?.scrollTop ?? 0) <= 0)) {
          setSheet(false);
          return;
        }
        if (!sheet && dy < 0 && start.y > start.height - SHEET_EDGE_PX) {
          setSheet(true);
          return;
        }
        // and a pull down off the top edge brings the library in
        if (!sheet && dy > 0 && start.y < SHEET_EDGE_PX) {
          setLibrary(true);
          return;
        }
      }
      if (sheet) return;

      if (Math.abs(dx) < SWIPE_MIN_PX) return;
      if (Math.abs(dy) > Math.abs(dx) * SWIPE_MAX_DRIFT) return;
      // swiping the artwork away to the left brings the next track in behind it, as on a phone
      if (dx > 0) goPrev(true);
      else goNext();
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    const onCancel = () => {
      swipeFrom.current = null;
      follow(0);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [client, duration, flash, flashHud, library, live, lyrics, panel, playRow, presetSlots, prefs.presets, prefs.rotate, prefs.seekSeconds, prefs.theme, prefs.transport, prefs.wheel, press, screenOff, scrub, seek, setPref, sheet, state, stylePage, toggle, toggleLike]);

  if (!track)
    return (
      <Stage rotate={prefs.rotate} dark={dark}>
        <Empty conn={conn} link={link} onLibrary={() => setLibrary(true)} />
        <VolumeHud show={hud} volume={volume} accent={accentOn} />
        {libraryExit.mounted && (
          <LibrarySheet
            leaving={libraryExit.leaving}
            client={client}
            accent={accentOn}
            onClose={() => setLibrary(false)}
            onPlay={row => {
              playRow(row.uri!, row.title);
              setLibrary(false);
            }}
          />
        )}
        <Toast toast={toast} />
      </Stage>
    );

  const styleProps: StyleProps = {
    artUrl,
    title: track.title ?? 'unknown',
    artist: artistName ?? '—',
    album: track.album ?? null,
    explicit,
    accent: accentOn,
    playing,
    motion: prefs.motion,
    upright,
    showTransport: prefs.transport,
    progress,
    elapsed,
    duration,
    remaining: prefs.remaining,
    clock: (size, color) => <ClockView parts={wallClock} size={size} color={color} />,
    seek: (tint, tint2) => (
      <Seek style={seekStyle} rotate={prefs.rotate} dot={seekDot} progress={progress} playing={playing} tint={tint} tint2={tint2} onSeek={ratio => seek(ratio * duration)} />
    ),
    onToggle: toggle,
    onPrev: () => goPrev(true),
    onNext: () => goNext(),
  };

  // the cover only runs to the edge in the style that draws a cover at all
  const edge = prefs.theme === 'widget' && prefs.coverEdge;

  return (
    <Stage rotate={prefs.rotate} dark={dark}>
    <ButtonLook.Provider value={prefs.buttons}>
     <TitleScale.Provider value={prefs.car ? 1.3 : 1}>
    <div className="relative h-full w-full overflow-hidden bg-screen" data-motion={prefs.motion ? undefined : 'off'}>
      {/* outside the keyed wrapper: inside it, every track change tore the blurred art down and
          built it again, which showed as a flash while the new one decoded */}
      {BACKDROP.includes(prefs.theme) && <Backdrop url={artUrl} intensity={prefs.backdrop} drift={prefs.drift} blur={prefs.blur} />}

      <div
        key={track.persistentId ?? track.title ?? ''}
        ref={swipeEl}
        className={`relative h-full w-full ${
          !prefs.motion
            ? ''
            : prefs.theme === 'cd' || prefs.theme === 'vinyl'
              ? 'skip-fade'
              : skipDir.current === 'prev'
                ? 'skip-prev'
                : 'skip-next'
        }`}>
      {prefs.theme === 'terminal' ? (
        <Terminal
          {...styleProps}
          colour={prefs.terminalColor}
          onColour={() => setPref('terminalColor', prefs.terminalColor === 'album' ? 'green' : 'album')}
        />
      ) : prefs.theme === 'ticket' ? (
        <Ticket {...styleProps} />
      ) : prefs.theme === 'film' ? (
        <FilmStrip {...styleProps} queue={queue} thumbs={flowThumbs} />
      ) : prefs.theme === 'comic' ? (
        <Comic {...styleProps} />
      ) : prefs.theme === 'magazine' ? (
        <Magazine {...styleProps} />
      ) : prefs.theme === 'speedo' ? (
        <Speedo {...styleProps} />
      ) : prefs.theme === 'sheet' ? (
        <SheetMusic {...styleProps} />
      ) : prefs.theme === 'departures' ? (
        <Departures {...styleProps} queue={queue} />
      ) : prefs.theme === 'handheld' ? (
        <Handheld {...styleProps} />
      ) : prefs.theme === 'vapor' ? (
        <Vapor {...styleProps} />
      ) : prefs.theme === 'scope' ? (
        <Scope {...styleProps} />
      ) : prefs.theme === 'stamp' ? (
        <Stamp {...styleProps} />
      ) : prefs.theme === 'dashboard' ? (
        <Dashboard {...styleProps} volume={volume} />
      ) : prefs.theme === 'neon' ? (
        <Neon {...styleProps} />
      ) : prefs.theme === 'mosaic' ? (
        <Mosaic {...styleProps} queue={queue} thumbs={flowThumbs} />
      ) : prefs.theme === 'ambient' ? (
        <Ambient {...styleProps} />
      ) : prefs.theme === 'tuner' ? (
        <Tuner {...styleProps} />
      ) : prefs.theme === 'typewriter' ? (
        <Typewriter {...styleProps} />
      ) : prefs.theme === 'night' ? (
        <Night {...styleProps} />
      ) : prefs.theme === 'flap' ? (
        <SplitFlap {...styleProps} />
      ) : prefs.theme === 'receipt' ? (
        <Receipt {...styleProps} />
      ) : prefs.theme === 'jukebox' ? (
        <Jukebox {...styleProps} queue={queue} thumbs={flowThumbs} onSkipTo={index => client.player.skipToIndex({ index })} />
      ) : prefs.theme === 'polaroid' ? (
        <Polaroid
          {...styleProps}
          frame={prefs.polaroidFrame}
          onFrame={() => setPref('polaroidFrame', FRAMES[(FRAMES.indexOf(prefs.polaroidFrame) + 1) % FRAMES.length])}
        />
      ) : prefs.theme === 'pixel' ? (
        <Pixel {...styleProps} />
      ) : prefs.theme === 'flow' ? (
        <CoverFlow
          artUrl={artUrl}
          title={track.title ?? 'unknown'}
          artist={artistName ?? '—'}
          queue={queue}
          thumbs={flowThumbs}
          accent={accentOn}
          playing={playing}
          progress={progress}
          upright={upright}
          showTransport={prefs.transport}
          onToggle={toggle}
          onPrev={() => goPrev(true)}
          onNext={() => goNext()}
          onSkipTo={index => client.player.skipToIndex({ index })}
          background={prefs.flowBg}
        />
      ) : prefs.theme === 'pocket' ? (
        <Pocket
          artUrl={artUrl}
          title={track.title ?? 'unknown'}
          artist={artistName ?? '—'}
          accent={accentOn}
          body={prefs.pocketBody}
          onBody={() => setPref('pocketBody', POCKET_BODIES[(POCKET_BODIES.indexOf(prefs.pocketBody) + 1) % POCKET_BODIES.length])}
          playing={playing}
          upright={upright}
          rotate={prefs.rotate}
          progress={progress}
          elapsed={elapsed}
          duration={duration}
          remaining={prefs.remaining}
          volume={volume}
          showVolume={hud}
          wallClock={wallClock}
          onToggle={toggle}
          onPrev={() => goPrev(true)}
          onNext={() => goNext()}
          onMenu={() => setSheet(true)}
          artOnly={pocketArt}
          onArtOnly={setPocketArt}
          onSeek={ratio => seek(ratio * duration)}
          onVolume={level => {
            if (volume?.muted) client.audio.muteToggle();
            client.audio.setVolume({ level });
            flashHud();
          }}
        />
      ) : prefs.theme === 'stereo' ? (
        <Stereo
          title={track.title ?? 'unknown'}
          artist={artistName ?? '—'}
          album={track.album ?? null}
          glow={prefs.deckGlow}
          day={stereoDay}
          onDayNight={() => setPref('stereoMode', stereoDay ? 'dark' : 'light')}
          onGlow={() => setPref('deckGlow', GLOWS[(GLOWS.indexOf(prefs.deckGlow) + 1) % GLOWS.length])}
          accent={accentOn}
          playing={playing}
          motion={prefs.motion}
          upright={upright}
          shuffle={playback?.shuffle ?? false}
          repeat={playback?.repeat ?? 'off'}
          elapsed={elapsed}
          duration={duration}
          progress={progress}
          remaining={prefs.remaining}
          wallClock={wallClock}
          volume={volume}
          showVolume={hud}
          showTransport={prefs.transport}
          onToggle={toggle}
          onPrev={() => goPrev(true)}
          onNext={() => goNext()}
        />
      ) : prefs.theme === 'dial' ? (
        <Dial
          lyrics={lyrics}
          artUrl={artUrl}
          title={track.title ?? 'unknown'}
          artist={artistName ?? '—'}
          album={track.album ?? null}
          accent={accentOn}
          playing={playing}
          motion={prefs.motion}
          upright={upright}
          showTransport={prefs.transport}
          progress={progress}
          elapsed={elapsed}
          duration={duration}
          remaining={prefs.remaining}
          onToggle={toggle}
          onPrev={() => goPrev(true)}
          onNext={() => goNext()}
          onSeekMs={ms => seek(ms)}
        />
      ) : prefs.theme === 'cassette' ? (
        <Cassette
          title={track.title ?? 'unknown'}
          artist={artistName ?? '—'}
          album={track.album ?? null}
          accent={accentOn}
          playing={playing}
          motion={prefs.motion}
          progress={progress}
          elapsed={elapsed}
          duration={duration}
          remaining={prefs.remaining}
          artUrl={prefs.tapeArt ? artUrl : null}
          tape={prefs.tape}
          onTape={() => setPref('tape', TAPES[(TAPES.indexOf(prefs.tape) + 1) % TAPES.length])}
          showTransport={prefs.transport}
          quarter={prefs.rotate === 90 || prefs.rotate === 270}
          onToggle={toggle}
          onPrev={() => goPrev(true)}
          onNext={() => goNext()}
        />
      ) : prefs.theme === 'lyrics' ? (
        <Lyrics
          lyrics={lyrics}
          elapsed={elapsed}
          duration={duration}
          artUrl={artUrl}
          title={track.title ?? 'unknown'}
          artist={artistName ?? '—'}
          accent={accentOn}
          motion={prefs.motion}
          upright={upright}
          offset={browse}
          words={prefs.words}
          size={prefs.lyricSize}
          onSize={step =>
            setPref('lyricSize', String(Math.min(LYRIC_SIZE_MAX, Math.max(LYRIC_SIZE_MIN, prefs.lyricSize + step))))
          }
          onWords={() => setPref('words', prefs.words ? 'false' : 'true')}
          corner={prefs.lyricsInfo}
          playing={playing}
          showTransport={prefs.transport}
          onToggle={toggle}
          onPrev={() => goPrev(true)}
          onNext={() => goNext()}
          onSeekMs={ms => {
            // the column parks at the sung line plus however far the wheel has read ahead. seeking
            // to a line makes it the sung one, so the offset has to go or the view lands past it
            setBrowse(0);
            if (browseTimer.current) clearTimeout(browseTimer.current);
            seek(ms);
          }}
        />
      ) : prefs.theme === 'cd' ? (
        <>
          <CdDeck
            artUrl={artUrl}
            context={conn === 'open' ? (state?.context?.name ?? track.album ?? 'now playing') : conn}
            title={track.title ?? 'unknown'}
            artist={artistName ?? '—'}
            explicit={explicit}
            accent={accentOn}
            playing={playing}
            motion={prefs.motion}
            rotate={prefs.rotate}
            upright={upright}
            showTransport={prefs.transport}
            progress={progress}
            elapsed={elapsed}
            duration={duration}
            remaining={prefs.remaining}
            wallClock={wallClock}
            clockSize={prefs.clockSize}
            look={prefs.cdStyle}
            onLook={() => setPref('cdStyle', prefs.cdStyle === 'cartridge' ? 'tray' : 'cartridge')}
            printed={prefs.cdDisc === 'art'}
            onPrint={() => setPref('cdDisc', prefs.cdDisc === 'art' ? 'colour' : 'art')}
            onToggle={toggle}
            onPrev={() => goPrev(true)}
            onNext={() => goNext()}
            onSeek={ratio => seek(ratio * duration)}
          />
        </>
      ) : prefs.theme === 'widget' ? (
        <>
          <Widget
            artUrl={artUrl}
            context={conn === 'open' ? (state?.context?.name ?? track.album ?? 'now playing') : conn}
            title={track.title ?? 'unknown'}
            artist={artistName ?? '—'}
            explicit={explicit}
            accent={accentOn}
            playing={playing}
            motion={prefs.motion}
            seekStyle={seekStyle}
            rotate={prefs.rotate}
            dot={seekDot}
            showTransport={prefs.transport}
            edge={edge}
            panel={prefs.coverPanel}
            showVolume={prefs.coverVolume}
            pulse={prefs.motion && prefs.pulse}
            pulseMs={Math.round(60000 / (prefs.pulseBpm || AUTO_PULSE_BPM))}
            onLook={key => setPref(key, prefs[key] ? 'false' : 'true')}
            upright={upright}
            progress={progress}
            elapsed={elapsed}
            duration={duration}
            remaining={prefs.remaining}
            volume={volume}
            wallClock={wallClock}
            clockPos={prefs.clockPos}
            clockSize={prefs.clockSize}
            onToggle={toggle}
            onPrev={() => goPrev(true)}
            onNext={() => goNext()}
            onSeek={ratio => seek(ratio * duration)}
            onVolume={level => {
              // reaching for the slider means you want sound, so a muted device comes back first
              if (volume?.muted) client.audio.muteToggle();
              client.audio.setVolume({ level });
            }}
          />
        </>
      ) : prefs.theme === 'poster' ? (
        <Poster
          artUrl={artUrl}
          context={conn === 'open' ? (state?.context?.name ?? track.album ?? 'now playing') : conn}
          title={track.title ?? 'unknown'}
          artist={artistName ?? '—'}
          explicit={explicit}
          accent={accentOn}
          playing={playing}
          motion={prefs.motion}
          seekStyle={seekStyle}
          dot={seekDot}
          showTransport={prefs.transport}
          progress={progress}
          elapsed={elapsed}
          duration={duration}
          wallClock={wallClock}
          clockPos={prefs.clockPos}
          clockSize={prefs.clockSize}
          rotate={prefs.rotate}
          onToggle={toggle}
          onPrev={() => goPrev(true)}
          onNext={() => goNext()}
          onSeek={ratio => seek(ratio * duration)}
        />
      ) : prefs.vinylStyle === 'picture' ? (
        <PictureDisc
          artUrl={artUrl}
          title={track.title ?? 'unknown'}
          artist={artistName ?? '—'}
          album={track.album ?? null}
          explicit={explicit}
          accent={accentOn}
          playing={playing}
          motion={prefs.motion}
          upright={upright}
          rotate={prefs.rotate}
          showTransport={prefs.transport}
          progress={progress}
          wallClock={wallClock}
          clockSize={prefs.clockSize}
          onLayout={() => setPref('vinylStyle', 'turntable')}
          onToggle={toggle}
          onPrev={() => goPrev(true)}
          onNext={() => goNext()}
          onSeek={ratio => seek(ratio * duration)}
        />
      ) : (
        <>

          <div
            className={`relative flex h-full w-full items-stretch gap-7 ${upright ? 'flex-col' : ''} ${
              upright
                ? // portrait drops the transport to the bottom edge, which needs more room than the sides
                  `pb-12 ${edge ? 'px-0 pt-0' : 'px-7 pt-7'}`
                : edge
                  ? 'py-0 pr-7 pl-0'
                  : 'p-7'
            }`}>
            {prefs.vinylStyle === 'sleeve' ? (
              <SleeveOut
                artUrl={artUrl}
                accent={accentOn}
                tint={prefs.vinylTint}
                onLayout={() => setPref('vinylStyle', 'picture')}
                playing={playing}
                spin={prefs.motion}
                upright={upright}
                roomy={!prefs.transport}
              />
            ) : (
            <Turntable
              artUrl={artUrl}
              accent={accentOn}
              tint={prefs.vinylTint}
              front={prefs.vinylFront}
              onSwap={() => setPref('vinylFront', prefs.vinylFront === 'sleeve' ? 'record' : 'sleeve')}
              onLayout={() => setPref('vinylStyle', 'sleeve')}
              playing={playing}
              spin={prefs.motion}
              upright={upright}
              roomy={!prefs.transport}
            />
            )}

            <div
              className={`flex min-w-0 flex-1 flex-col justify-between gap-2 ${upright ? 'w-full' : 'h-full'} ${
                edge ? (upright ? 'px-7' : 'py-7') : ''
              }`}>
              <div
                className={`flex items-center ${upright && !prefs.transport ? '' : 'min-h-5'} ${
                  JUSTIFY[prefs.clockPos]
                }`}>
                <ClockView
                  parts={wallClock}
                  size={(11 * prefs.clockSize) / 100}
                  className="text-dim"
                  color={accentOn?.soft}
                />
              </div>

              <div className="min-w-0 shrink-0">
                <div
                  className="mb-2 truncate font-mono text-eyebrow tracking-[0.22em] text-dim uppercase transition-colors duration-500"
                  style={accentOn ? { color: accentOn.soft } : undefined}>
                  {conn === 'open' ? (state?.context?.name ?? track.album ?? 'now playing') : conn}
                </div>
                <Roll
                  text={track.title ?? 'unknown'}
                  wrap={!prefs.transport}
                  className="font-display text-[2.125rem] leading-[1.2] font-semibold tracking-display text-off-white"
                />
                <div className="mt-2 flex min-w-0 items-center gap-2">
                  {explicit && <Explicit />}
                  <Roll text={artistName ?? '—'} wrap={!prefs.transport} lines={2} className="min-w-0 text-title text-soft" />
                </div>
              </div>

              <div className="shrink-0">
                <Seek
                  style={seekStyle}
                  rotate={prefs.rotate}
                  dot={seekDot}
                  progress={progress}
                  playing={playing && prefs.motion}
                  tint={accentOn?.fill ?? '#efefef'}
                  tint2={accentOn?.fill2 ?? '#efefef'}
                  onSeek={ratio => seek(ratio * duration)}
                />
                <div className="mt-2.5 flex justify-between font-mono text-hint tabular-nums text-dim">
                  <span>{clock(elapsed)}</span>
                  <span>{duration ? (prefs.remaining ? `-${clock(duration - elapsed)}` : clock(duration)) : '--:--'}</span>
                </div>
              </div>

              {prefs.transport && (
              <div className="flex shrink-0 items-center justify-center gap-12">
                <Ghost label="previous" onClick={() => goPrev(true)}>
                  <Skip className="h-10 w-10 -scale-x-100" />
                </Ghost>
                <Ghost label={playing ? 'pause' : 'play'} tint={accentOn?.fill} onClick={toggle}>
                  <span key={playing ? 'pause' : 'play'} className="grid animate-swap place-items-center">
                    {playing ? <Pause className="h-11 w-11" /> : <Play className="h-11 w-11" />}
                  </span>
                </Ghost>
                <Ghost label="next" onClick={() => goNext()}>
                  <Skip className="h-10 w-10" />
                </Ghost>
              </div>
              )}
            </div>
          </div>
        </>
      )}

      </div>

      {prefs.notes && prefs.motion && (
        <Notes
          accent={accentOn}
          playing={playing}
          pixel={prefs.theme === 'stereo' ? glowColor(prefs.deckGlow, accentOn) : null}
          rainbow={prefs.theme === 'stereo' && prefs.deckGlow === 'rainbow'}
        />
      )}

      {/* the handle for the queue: enough of a bar to say the bottom edge is worth pulling on */}
      {!sheet && !panel && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[3px] z-[2] flex justify-center">
          <span className="h-[3px] w-16 rounded-full bg-white/22" />
        </div>
      )}

      {/* which style is on, small enough to ignore and low enough to clear the settings hint */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[2] flex justify-center">
        <span className="font-mono text-[0.5625rem] tracking-[0.28em] text-dim uppercase opacity-60">
          {ENUMS.theme.labels[ENUMS.theme.values.indexOf(prefs.theme)]}
        </span>
      </div>
      {!prefs.transport && prefs.presets === 'transport' && (
        <PresetHint
          playing={playing}
          rotate={prefs.rotate}
          accent={accentOn}
          neutral={prefs.theme === 'lyrics'}
          cue={track.persistentId ?? track.title ?? ''}
        />
      )}

      <VolumeHud show={hud && !ownsVolume} volume={volume} accent={accentOn} />
      {/* the song can stay on screen after the phone has gone, so say so for as long as it is gone */}
      {((held && link.linked !== true) || link.linked === false || conn !== 'open') && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/75 px-4 py-1.5 text-hint whitespace-nowrap text-off-white backdrop-blur-sm">
          <span className={`h-2 w-2 rounded-full ${held ? 'animate-pulse bg-[#ffb627]' : 'bg-[#ff5c5c]'}`} />
          {conn !== 'open'
            ? 'Car Thing reconnecting…'
            : held
              ? `Reconnecting to ${link.phone ?? 'your phone'}…`
              : 'Phone not connected'}
        </div>
      )}
      <div
        className={`pointer-events-none absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-black/78 px-4 py-2.5 text-hint text-near ring-1 ring-white/12 backdrop-blur-md transition-opacity duration-500 ${
          hint && !panel ? 'opacity-100' : 'opacity-0'
        }`}>
        <BackGlyph className="h-3.5 w-3.5" />
        Press the button under the wheel for settings
      </div>
      {tip && !panel && (
        <Tip
          tint={accentOn?.fill ?? '#efefef'}
          again={tipAgain}
          onAgain={setTipAgain}
          onHide={() => {
            setPref('transport', 'false');
            if (!tipAgain) setPref('tip', 'false');
            setTip(false);
          }}
          onKeep={() => {
            if (!tipAgain) setPref('tip', 'false');
            setTip(false);
          }}
        />
      )}
      {queueExit.mounted && (
        <QueueSheet
          leaving={queueExit.leaving}
          client={client}
          queue={queue}
          accent={accentOn}
          liked={liked}
          onLike={toggleLike}
          shuffle={playback?.shuffle ?? false}
          onShuffle={() => {
            const on = !playback?.shuffle;
            client.player.setShuffle({ on });
            flash(on ? 'Shuffle on' : 'Shuffle off');
          }}
          repeat={playback?.repeat ?? 'off'}
          onRepeat={() => {
            const mode = REPEAT_NEXT[playback?.repeat ?? 'off'];
            client.player.setRepeat({ mode });
            flash(mode === 'off' ? 'Repeat off' : mode === 'all' ? 'Repeat all' : 'Repeat this song');
          }}
          sleepAt={sleepAt?.at ?? null}
          position={
            playback?.queueIndex != null && playback.queueCount ? { index: playback.queueIndex, count: playback.queueCount } : null
          }
          onSleep={stepSleep}
          onLibrary={() => {
            setSheet(false);
            setLibrary(true);
          }}
          onClose={() => setSheet(false)}
          onPick={index => {
            client.player.skipToIndex({ index });
            setSheet(false);
          }}
        />
      )}
      {panel && (
        <Panel
          client={client}
          prefs={prefs}
          setPref={setPref}
          accent={accentOn}
          artUrl={artUrl}
          stylePage={stylePage}
          onStylePage={setStylePage}
          onClose={() => setPanel(false)}
        />
      )}
      {libraryExit.mounted && (
        <LibrarySheet
          leaving={libraryExit.leaving}
          client={client}
          accent={accentOn}
          onClose={() => setLibrary(false)}
          onPlay={row => {
            playRow(row.uri!, row.title);
            setLibrary(false);
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
     </TitleScale.Provider>
    </ButtonLook.Provider>
    </Stage>
  );
}

// the phone's queue, pulled up from the bottom edge. it is read only, as the queue belongs to the
// phone: tapping a row is a skip to it, which is the one thing the daemon lets a webapp do to it
function QueueSheet({
  client,
  queue,
  accent,
  liked,
  onLike,
  shuffle,
  onShuffle,
  repeat,
  onRepeat,
  sleepAt,
  onSleep,
  onLibrary,
  position,
  onPick,
  onClose,
  leaving,
}: {
  client: BridgethingClient;
  queue: Queue | null;
  accent: Accent | null;
  liked: boolean | null;
  onLike: () => void;
  shuffle: boolean;
  onShuffle: () => void;
  repeat: 'off' | 'all' | 'one';
  onRepeat: () => void;
  sleepAt: number | null;
  onSleep: () => void;
  onLibrary: () => void;
  // where the song sits in the phone's list, which an iphone sends even when it sends no list
  position: { index: number; count: number } | null;
  onPick: (index: number) => void;
  onClose: () => void;
  leaving: boolean;
}) {
  // the sleep chip counts down, so it needs a tick of its own while a timer runs
  const [, tick] = useState(0);
  useEffect(() => {
    if (!sleepAt) return;
    const id = setInterval(() => tick(t => t + 1), 15_000);
    return () => clearInterval(id);
  }, [sleepAt]);
  const items = (queue?.items ?? []).slice(0, QUEUE_MAX);
  // newest first, the way a history reads back from where you are
  const played = (queue?.previous ?? []).slice(-QUEUE_MAX).reverse();
  const art = [queue?.current?.artworkId, ...items.map(item => item.artworkId), ...played.map(item => item.artworkId)].filter(
    (id): id is string => !!id,
  );
  const thumbs = useThumbs(client, art);
  const tint = accent?.fill ?? '#efefef';

  const cover = (item: QueueTrack, size: string) => (
    <div className={`shrink-0 overflow-hidden rounded-md bg-white/8 ring-1 ring-white/10 ${size}`}>
      {item.artworkId && thumbs[item.artworkId] ? (
        <img src={thumbs[item.artworkId]} alt="" className="h-full w-full object-cover" />
      ) : null}
    </div>
  );

  return (
    <div className="absolute inset-0 z-10 flex flex-col justify-end" data-leaving={leaving || undefined}>
      <div className="scrim-in absolute inset-0 bg-screen/72 backdrop-blur-sm" onClick={onClose} />

      <div className="sheet-up relative flex h-[88%] flex-col rounded-t-[22px] bg-screen/97 ring-1 ring-white/10">
        <div className="flex shrink-0 justify-center pt-2 pb-1">
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 px-4 pb-2">
          <h2 className="mr-auto font-mono text-eyebrow tracking-[0.22em] text-dim uppercase">
            Up next{' '}
            <span className="tabular-nums">
              {queue?.items.length || !position ? (queue ? queue.items.length : '--') : position.count - position.index - 1}
            </span>
          </h2>
          <Chip on={!!liked} tint={tint} onClick={onLike}>
            <span className="flex items-center gap-1.5">
              <Heart filled={!!liked} className="h-4 w-4" color="currentColor" />
              {liked ? 'Liked' : 'Like'}
            </span>
          </Chip>
          <Chip on={shuffle} tint={tint} onClick={onShuffle}>
            Shuffle
          </Chip>
          <Chip on={repeat !== 'off'} tint={tint} onClick={onRepeat}>
            {repeat === 'one' ? 'Repeat 1' : 'Repeat'}
          </Chip>
          <Chip on={!!sleepAt} tint={tint} onClick={onSleep}>
            {sleepAt ? `Sleep ${Math.max(1, Math.round((sleepAt - Date.now()) / 60_000))}m` : 'Sleep'}
          </Chip>
          <Chip on={false} tint={tint} onClick={onLibrary}>
            Library
          </Chip>
        </div>

        {queue?.current && (
          <div className="mx-4 mb-2 flex shrink-0 items-center gap-3 rounded-2xl bg-white/6 px-3 py-2">
            {cover(queue.current, 'h-11 w-11')}
            <div className="min-w-0 flex-1">
              <div className="truncate text-title text-near">{queue.current.title ?? 'unknown'}</div>
              <div className="truncate text-hint text-dim">{queue.current.artist ?? '—'}</div>
            </div>
            <span className="font-mono text-eyebrow tracking-[0.22em] uppercase" style={{ color: tint }}>
              playing
            </span>
          </div>
        )}

        <div data-queue-list className="edge-fade min-h-0 flex-1 overflow-y-auto px-4 pb-4 [scrollbar-width:none]">
          {!queue && <p className="px-1 py-6 text-center text-hint text-dim">Asking the phone for the queue…</p>}
          {queue && items.length === 0 && (
            <p className="px-1 py-6 text-center text-hint text-dim">
              {position && position.count > position.index + 1
                ? `Song ${position.index + 1} of ${position.count}. The phone shares where you are in the list but not the songs in it, so they cannot be shown here.`
                : played.length > 0
                  ? 'Nothing lined up after this one.'
                  : 'The phone has not sent a queue.'}
            </p>
          )}
          {items.map((item, i) => (
            <button
              key={`${item.uri}-${i}`}
              onClick={() => onPick(i)}
              className="flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left transition active:scale-[0.99] active:bg-white/8">
              <span className="w-5 shrink-0 text-center font-mono text-hint text-dim tabular-nums">{i + 1}</span>
              {cover(item, 'h-9 w-9')}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-row text-near">{item.title ?? 'unknown'}</span>
                <span className="block truncate text-hint text-dim">{item.artist ?? '—'}</span>
              </span>
              {item.queued && (
                <span className="shrink-0 font-mono text-eyebrow tracking-[0.2em] text-dim uppercase">queued</span>
              )}
              <span className="w-10 shrink-0 text-right font-mono text-hint text-dim tabular-nums">
                {item.durationMs ? clock(item.durationMs) : ''}
              </span>
            </button>
          ))}

          {/* what the phone has already played, which is all a webapp can do with history: read it */}
          {played.length > 0 && (
            <>
              <h3 className="mt-4 mb-1 px-1 font-mono text-eyebrow tracking-[0.22em] text-dim uppercase opacity-70">
                Played
              </h3>
      {/* history carries no queue index, and the phone refuses to play one of its uris on request,
          so these read back rather than pretending to be buttons */}
              {played.map((item, i) => (
                <div key={`${item.uri}-p${i}`} className="flex w-full items-center gap-3 px-1 py-2 opacity-45">
                  <span className="w-5 shrink-0" />
                  {cover(item, 'h-9 w-9')}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-row text-near">{item.title ?? 'unknown'}</span>
                    <span className="block truncate text-hint text-dim">{item.artist ?? '—'}</span>
                  </span>
                  <span className="w-10 shrink-0 text-right font-mono text-hint text-dim tabular-nums">
                    {item.durationMs ? clock(item.durationMs) : ''}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// the screen never resizes, so a quarter turn is laid out at the swapped size and rotated into place;
// the strip left either side is dead space, which is why 90 and 270 cost the player its width
function Stage({ rotate, dark, children }: { rotate: Prefs['rotate']; dark: boolean; children: ReactNode }) {
  const quarter = rotate === 90 || rotate === 270;
  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <div
        className="absolute top-1/2 left-1/2"
        style={{
          width: quarter ? '100vh' : '100vw',
          height: quarter ? '100vw' : '100vh',
          transform: `translate(-50%, -50%) rotate(${rotate}deg)`,
        }}>
        {children}
      </div>
      {dark && <div className="absolute inset-0 z-[1000] bg-black" />}
    </div>
  );
}

// the stage is turned with a css transform, so a pointer lands where the viewer sees it only after
// the same turn is undone. width and height swap on a quarter, which is why the box comes back too
function toLayout(x: number, y: number, rotate: Prefs['rotate']) {
  const quarter = rotate === 90 || rotate === 270;
  const dx = x - window.innerWidth / 2;
  const dy = y - window.innerHeight / 2;
  const [ax, ay] = rotate === 90 ? [dy, -dx] : rotate === 180 ? [-dx, -dy] : rotate === 270 ? [-dy, dx] : [dx, dy];
  const width = quarter ? window.innerHeight : window.innerWidth;
  const height = quarter ? window.innerWidth : window.innerHeight;
  return { x: ax + width / 2, y: ay + height / 2, width, height };
}

// the stage is turned with a css transform, so a drag reads along the axis the bar lies on for the
// viewer, not the one it lies on in the layout
function alongBar(e: PointerEvent<HTMLDivElement>, rotate: Prefs['rotate']) {
  const box = e.currentTarget.getBoundingClientRect();
  const ratio =
    rotate === 90
      ? (e.clientY - box.top) / box.height
      : rotate === 180
        ? (box.right - e.clientX) / box.width
        : rotate === 270
          ? (box.bottom - e.clientY) / box.height
          : (e.clientX - box.left) / box.width;
  return Math.min(1, Math.max(0, ratio));
}

const ENUMS: Record<string, { values: string[]; labels: string[] }> = {
  car: { values: ['false', 'true'], labels: ['Desk', 'Car'] },
  theme: {
    values: [...THEMES],
    labels: ['Cover', 'Poster', 'Ambient', 'Mosaic', 'Flow', 'Polaroid', 'Vinyl', 'CD', 'Cassette', 'Film strip', 'Stereo', 'Tuner', 'Dial', 'Jukebox', 'Pocket', 'Handheld', 'Pixel', 'Dashboard', 'Speedometer', 'Night', 'Lyrics', 'Typewriter', 'Sheet music', 'Terminal', 'Oscilloscope', 'Split-flap', 'Departures', 'Neon', 'Vaporwave', 'Receipt', 'Ticket', 'Stamp', 'Magazine', 'Comic'],
  },
  tape: { values: ['written', 'printed', 'clear'], labels: ['Written', 'Printed', 'Clear'] },
  polaroidFrame: { values: [...FRAMES], labels: ['White', 'Black', 'Cream', 'Album'] },
  terminalColor: { values: ['green', 'album'], labels: ['Green', 'Album'] },
  vinylTint: { values: ['black', 'album', 'marble'], labels: ['Black', 'Album', 'Marble'] },
  flowBg: { values: ['album', 'black'], labels: ['Album colour', 'Black'] },
  pocketBody: { values: [...POCKET_BODIES], labels: ['Silver', 'Black', 'Blue', 'Pink', 'Green', 'Red', 'Gold', 'Album'] },
  cdStyle: { values: ['tray', 'cartridge'], labels: ['Black', 'White'] },
  cdDisc: { values: ['colour', 'art'], labels: ['Colour', 'Artwork'] },
  stereoMode: { values: ['dark', 'light', 'auto'], labels: ['Dark', 'Light', 'Auto'] },
  deckGlow: { values: GLOWS, labels: ['Album', 'Rainbow', 'Ice', 'Amber', 'Red', 'Green', 'White'] },
  vinylStyle: { values: ['turntable', 'sleeve', 'picture'], labels: ['Turntable', 'Sleeve', 'Picture disc'] },
  vinylFront: { values: ['record', 'sleeve'], labels: ['Record', 'Sleeve'] },
  wheel: { values: ['volume', 'seek'], labels: ['Volume', 'Scrub'] },
  presets: { values: ['transport', 'favourites'], labels: ['Transport', 'Favourites'] },
  idleOff: { values: IDLE_OFF.map(String), labels: IDLE_OFF.map(m => (m ? `${m} min` : 'Never')) },
  seek: {
    values: ['auto', 'bar', 'wave', 'cells', 'dots', 'glow', 'hand', 'pill', 'ruler', 'pulse', 'stripes'],
    labels: ['Auto', 'Bar', 'Wave', 'Cells', 'Dots', 'Glow', 'Hand', 'Pill', 'Ruler', 'Pulse', 'Stripes'],
  },
  seekDot: { values: ['auto', 'on', 'off'], labels: ['Auto', 'On', 'Off'] },
  buttons: { values: [...BUTTONS], labels: ['Auto', 'Round', 'Square', 'Outline', 'Glass', 'Pill', 'Minimal'] },
  clockPos: { values: ['left', 'center', 'right'], labels: ['Left', 'Centre', 'Right'] },
  clockFormat: { values: ['auto', 'h12', 'h24'], labels: ['Auto', '12h', '24h'] },
  accent: { values: ['artwork', 'mono'], labels: ['Album art', 'White'] },
  lyricsInfo: { values: ['tl', 'bl', 'tr', 'br'], labels: ['Top left', 'Bottom left', 'Top right', 'Bottom right'] },
  rotate: { values: ['0', '90', '180', '270'], labels: ['0°', '90°', '180°', '270°'] },
};

const NUMERIC: Record<string, { min: number; max: number; step: number; suffix: string; auto?: number }> = {
  seekSeconds: { min: 1, max: 30, step: 1, suffix: 's' },
  backdrop: { min: 0, max: 100, step: 10, suffix: '%' },
  blur: { min: 0, max: 100, step: 10, suffix: '%' },
  drift: { min: 0, max: 100, step: 10, suffix: '%' },
  clockSize: { min: 70, max: 200, step: 10, suffix: '%' },
  lyricSize: { min: LYRIC_SIZE_MIN, max: LYRIC_SIZE_MAX, step: 10, suffix: '%' },
  pulseBpm: { min: PULSE_BPM_MIN, max: PULSE_BPM_MAX, step: 5, suffix: '', auto: 0 },
};

function Panel({
  client,
  prefs,
  setPref,
  accent,
  artUrl,
  stylePage,
  onStylePage,
  onClose,
}: {
  client: BridgethingClient;
  prefs: Prefs;
  setPref: (key: keyof Prefs, value: string) => void;
  accent: Accent | null;
  artUrl: string | null;
  stylePage: boolean;
  onStylePage: (open: boolean) => void;
  onClose: () => void;
}) {
  // the pixel size is what tells you whether the sharper lookup actually landed
  const [artPx, setArtPx] = useState<string | null>(null);
  const upright = prefs.rotate === 90 || prefs.rotate === 270;
  const styleName = ENUMS.theme.labels[ENUMS.theme.values.indexOf(prefs.theme)] ?? 'Player';
  const read = (key: keyof Prefs) => String(prefs[key]);
  // the wheel scrolls this list and there is no scrollbar, so a rail has to say how far it runs
  const [scroll, setScroll] = useState({ shown: 1, at: 0 });
  const onScroll = useCallback(() => {
    const el = list.current;
    if (el) PANEL_PLACE.scroll[PANEL_PLACE.page] = el.scrollTop;
    if (!el || el.scrollHeight <= el.clientHeight) return setScroll({ shown: 1, at: 0 });
    setScroll({
      shown: el.clientHeight / el.scrollHeight,
      at: el.scrollTop / (el.scrollHeight - el.clientHeight),
    });
  }, []);
  // it opens where it was left, section and scroll both, so a setting just changed is still under the finger
  const [tab, setTabState] = useState<string>(PANEL_PLACE.tab);
  const setTab = (name: string) => {
    PANEL_PLACE.tab = name;
    setTabState(name);
  };
  // each section comes back at its own scroll, rather than wherever the last one had been
  const page = tab === 'Style' && stylePage ? 'Style/settings' : tab;
  PANEL_PLACE.page = page;
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = PANEL_PLACE.scroll[page] ?? 0;
  }, [page]);
  useEffect(onScroll, [onScroll, prefs.theme, page]);
  // the grid slides back in from the left only when a style's page is what it is coming back from
  const was = useRef(stylePage);
  const backing = was.current && !stylePage;
  useEffect(() => {
    was.current = stylePage;
  }, [stylePage]);
  // car or desk sits under the tabs here, so its row would only say it twice
  const rows = (tab === 'Style' ? STYLE_ROWS : (GROUPS.find(g => g.title === tab)?.rows ?? [])).filter(
    r => r.key !== 'car' && shown(r, read),
  );
  // a style with nothing to set has no page; the mode button can land on one while its page was the last thing open
  const hasRows = (theme: string) => STYLE_ROWS.some(r => shown(r, key => (key === 'theme' ? theme : read(key))));
  useEffect(() => {
    if (stylePage && !hasRows(prefs.theme)) onStylePage(false);
  });
  const tint = accent?.fill ?? '#efefef';
  const ink = accent?.ink ?? '#060809';
  const { state: update, check } = useUpdateCheck(client);
  const list = useRef<HTMLDivElement>(null);

  // the wheel drives volume everywhere else, but while this is open it belongs to the list
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      // a vertical scroll is the browser's to handle here; the list already scrolls itself
      if (!list.current || !turned(e)) return;
      list.current.scrollTop += e.deltaX * WHEEL_SCROLL_PX;
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => window.removeEventListener('wheel', onWheel);
  }, []);

  const control = (key: keyof Prefs) => {
    const enumeration = ENUMS[key];
    const value = prefs[key];
    const numeric = NUMERIC[key];

    if (numeric) {
      const current = value as number;
      const isAuto = numeric.auto !== undefined && current === numeric.auto;
      const less = () =>
        numeric.auto !== undefined && current <= numeric.min
          ? numeric.auto
          : Math.max(numeric.min, current - numeric.step);
      const more = () => (isAuto ? numeric.min : Math.min(numeric.max, current + numeric.step));
      return (
        <div className="flex shrink-0 items-center gap-3">
          <Step label="less" onClick={() => setPref(key, String(less()))}>
            −
          </Step>
          <span className="w-20 text-center font-mono text-title tabular-nums" style={{ color: tint }}>
            {isAuto ? 'Auto' : `${current}${numeric.suffix}`}
          </span>
          <Step label="more" onClick={() => setPref(key, String(more()))}>
            +
          </Step>
        </div>
      );
    }

    if (enumeration && enumeration.values.length > 2) {
      return (
        <Segments
          values={enumeration.values}
          labels={enumeration.labels}
          value={String(value)}
          tint={tint}
          ink={ink}
          onPick={next => setPref(key, next)}
        />
      );
    }

    if (enumeration) {
      return (
        <button
          onClick={() => {
            const i = enumeration.values.indexOf(String(value));
            setPref(key, enumeration.values[(i + 1) % enumeration.values.length]);
          }}
          className="shrink-0 rounded-full px-5 py-2 text-row font-medium transition active:scale-[0.97]"
          style={{ backgroundColor: 'rgba(255,255,255,0.10)', color: tint }}>
          {enumeration.labels[Math.max(0, enumeration.values.indexOf(String(value)))]}
        </button>
      );
    }

    return (
      <button
        role="switch"
        aria-checked={value === true}
        onClick={() => setPref(key, value ? 'false' : 'true')}
        className="relative h-9 w-16 shrink-0 rounded-full transition-colors duration-200"
        style={{ backgroundColor: value ? tint : 'rgba(255,255,255,0.16)' }}>
        <span
          className="absolute top-1 h-7 w-7 rounded-full bg-screen transition-[left] duration-200"
          style={{ left: value ? '32px' : '4px' }}
        />
      </button>
    );
  };

  const rowView = (row: Row, last: boolean) => {
    const rule = last ? '' : 'border-b border-white/6';
    const choices = ENUMS[row.key];
    // four or more choices crowd out their own label beside it, so they go under it instead
    if (choices && choices.values.length > 3) {
      const props = {
        values: choices.values,
        labels: choices.labels,
        value: String(prefs[row.key]),
        tint,
        ink,
        onPick: (next: string) => setPref(row.key, next),
      };
      return (
        <div key={row.key} className={`flex flex-col gap-2 px-4 py-3 ${rule}`}>
          <span className="text-title text-near">{row.label}</span>
          {choices.values.length > GRID_FROM ? (
            <StyleGrid
              {...props}
              art={
                row.key === 'seek'
                  ? (value, on) => <SeekPreview kind={value} tint={on ? ink : tint} tint2={on ? ink : (accent?.fill2 ?? tint)} theme={prefs.theme} />
                  : row.key === 'buttons'
                    ? (value, on) => <ButtonPreview look={value} tint={on ? ink : tint} />
                    : undefined
              }
            />
          ) : (
            <Segments {...props} />
          )}
        </div>
      );
    }
    return (
      <div key={row.key} className={`flex items-center justify-between gap-5 px-4 py-2 ${rule}`}>
        <div className="min-w-0">
          <div className="truncate text-title text-near">{row.label}</div>
          {row.hint && <div className="text-hint leading-snug text-dim">{row.hint}</div>}
        </div>
        {control(row.key)}
      </div>
    );
  };

  return (
    <div
      className={`absolute inset-0 z-10 flex bg-screen/97 backdrop-blur-sm ${
        // the wide right margin keeps the rows clear of the wheel in landscape; turned, that edge is
        // the bottom of the screen and the column is only 480 wide, so the sections become a top row
        upright ? 'flex-col gap-3 p-5' : 'gap-5 py-5 pl-6 pr-24'
      }`}>
      <nav className={upright ? 'flex shrink-0 gap-1.5 overflow-x-auto [scrollbar-width:none]' : 'flex w-40 shrink-0 flex-col gap-1'}>
        {!upright && (
          <span className="mb-2 px-3 font-mono text-hint tracking-[0.22em] text-dim uppercase">Settings</span>
        )}
        {TABS.map(name => {
          const on = name === tab;
          return (
            <button
              key={name}
              aria-pressed={on}
              onClick={() => setTab(name)}
              style={on ? { backgroundColor: tint, color: ink } : undefined}
              className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left transition duration-200 active:scale-[0.97] ${
                on ? '' : 'text-near'
              }`}>
              <Glyph name={name} className={`h-5 w-5 shrink-0 ${on ? '' : 'opacity-70'}`} />
              <span className="flex flex-col">
                <span className="text-row-lg font-semibold">{name}</span>
                {name === 'Style' && (
                  <span className={`text-hint ${on ? 'opacity-70' : 'text-dim'}`}>
                    {ENUMS.theme.values.indexOf(prefs.theme) + 1} · {styleName}
                  </span>
                )}
                {name === 'About' && <span className={`font-mono text-hint tabular-nums ${on ? 'opacity-70' : 'text-dim'}`}>Version {version}</span>}
              </span>
            </button>
          );
        })}
        <div className={upright ? 'shrink-0' : 'mt-2 px-1'}>
          <Segments values={ENUMS.car.values} labels={ENUMS.car.labels} value={String(prefs.car)} tint={tint} ink={ink} onPick={v => setPref('car', v)} />
        </div>
        {!upright && (
          <span className="mt-auto flex items-start gap-2 px-3 text-hint text-dim">
            <BackGlyph className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {tab === 'Style' && stylePage ? 'the button under the wheel goes back' : 'the button under the wheel closes this'}
          </span>
        )}
      </nav>

      <div className="relative flex min-h-0 flex-1">
        <div
          ref={list}
          onScroll={onScroll}
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain pl-4 [scrollbar-width:none]">
          {/* the grid picks a style and slides its own settings over, rather than piling them under 22 tiles */}
          {tab === 'Style' && !(stylePage && rows.length > 0) && (
            <div key="grid" className={prefs.motion && backing ? 'animate-slide-from-left' : ''}>
              <StyleGrid
                values={ENUMS.theme.values}
                labels={ENUMS.theme.labels}
                value={prefs.theme}
                tint={tint}
                ink={ink}
                cols={upright ? 4 : 5}
                art={value => <Glyph name={value} className="h-6 w-6" />}
                numbered
                groups={STYLE_GROUPS}
                // the panel gets out of the way so the style is seen first; its settings, if it has any, are
                // where the panel opens next time
                onPick={next => {
                  setPref('theme', next);
                  onStylePage(hasRows(next));
                  onClose();
                }}
              />
            </div>
          )}
          {tab === 'Style' && stylePage && rows.length > 0 && (
            <div key="page" className={`flex flex-col gap-4 ${prefs.motion ? 'animate-slide-from-right' : ''}`}>
              <button
                onClick={() => onStylePage(false)}
                className="flex h-12 shrink-0 items-center gap-3 rounded-xl bg-white/10 px-4 transition active:scale-[0.98]">
                <svg viewBox="0 0 24 24" className="h-5 w-5 text-dim" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="text-row text-dim">All styles</span>
                <span className="ml-auto flex items-center gap-2 text-row font-semibold" style={{ color: tint }}>
                  <Glyph name={prefs.theme} className="h-5 w-5" />
                  {styleName}
                </span>
              </button>
              <div className="shrink-0 rounded-2xl bg-white/4">{rows.map((row, i) => rowView(row, i === rows.length - 1))}</div>
            </div>
          )}
          {tab !== 'Style' && rows.length > 0 && (
            <div className="shrink-0 rounded-2xl bg-white/4">{rows.map((row, i) => rowView(row, i === rows.length - 1))}</div>
          )}

          {tab === 'Help' && (
            <div className="shrink-0 rounded-2xl bg-white/4">
              {controlsHelp(prefs.presets === 'favourites').map(([what, does], i, all) => (
                <div key={what} className={`flex items-center justify-between gap-5 px-4 py-2 ${i < all.length - 1 ? 'border-b border-white/6' : ''}`}>
                  <span className="text-title text-near">{what}</span>
                  <span className="text-right text-hint text-dim">{does}</span>
                </div>
              ))}
            </div>
          )}

          {tab === 'About' && (
            <>
              <div className="shrink-0 rounded-2xl bg-white/4">
                <div className="flex items-center justify-between gap-5 border-b border-white/6 px-4 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-title text-near">Software update</div>
                    <div className="truncate text-hint text-dim">{updateLine(update)}</div>
                  </div>
                  <button
                    onClick={check}
                    disabled={update.kind === 'checking'}
                    className="shrink-0 rounded-full px-5 py-2 text-row font-medium transition active:scale-[0.97] disabled:opacity-50"
                    style={{ backgroundColor: 'rgba(255,255,255,0.10)', color: tint }}>
                    {update.kind === 'checking' ? 'Checking...' : 'Check'}
                  </button>
                </div>
                {/* the pixel size is what tells you whether the sharper lookup actually landed */}
                <div className="flex items-center justify-between gap-5 px-4 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-title text-near">Album art</div>
                    <div className="truncate text-hint text-dim">
                      {artUrl ? `${artPx ?? '...'}${prefs.hdArt ? ', HD lookup on' : ''}` : 'Nothing playing'}
                    </div>
                  </div>
                  {artUrl && (
                    <img
                      src={artUrl}
                      alt=""
                      onLoad={e => setArtPx(`${e.currentTarget.naturalWidth} x ${e.currentTarget.naturalHeight}`)}
                      className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-white/12"
                    />
                  )}
                </div>
              </div>
              <p className="px-1 text-hint text-dim">Changing a setting in the companion app overrides it here.</p>
              {/* a webapp cannot open the home screen itself; the device keeps that gesture for its own */}
              <div className="flex shrink-0 items-center gap-3 rounded-2xl bg-white/4 px-4 py-3">
                <BackGlyph className="h-4 w-4 shrink-0 text-dim" />
                <div className="min-w-0">
                  <div className="text-title text-near">Exit the player</div>
                  <div className="text-hint text-dim">Hold the Mode button to go back to the home screen.</div>
                </div>
              </div>
            </>
          )}
        </div>

        {scroll.shown < 1 && (
          <div className="absolute top-0 bottom-0 left-0 w-[3px] rounded-full bg-white/8">
            <div
              className="absolute w-full rounded-full transition-[top] duration-100"
              style={{
                height: `${Math.max(12, scroll.shown * 100)}%`,
                top: `${scroll.at * (100 - Math.max(12, scroll.shown * 100))}%`,
                backgroundColor: tint,
                opacity: 0.55,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function BackGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round">
      <path d="M10 5 3 12l7 7M3 12h13a5 5 0 0 1 0 10h-1" />
    </svg>
  );
}

function updateLine(state: UpdateState) {
  switch (state.kind) {
    case 'idle':
      return 'Ask the store whether a newer version is published';
    case 'checking':
      return 'Asking the store…';
    case 'current':
      return `Up to date on ${state.version}`;
    case 'behind':
      // the device installs from the store, so the app can only report, never pull
      return `${state.latest} is out. You are on ${state.installed}. Install it from the store.`;
    case 'failed':
      return `Could not check: ${state.reason}`;
  }
}

function Segments({
  values,
  labels,
  value,
  tint,
  ink,
  onPick,
}: {
  values: string[];
  labels: string[];
  value: string;
  tint: string;
  ink: string;
  onPick: (next: string) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1 rounded-full bg-white/10 p-1">
      {values.map((option, i) => {
        const on = option === value;
        return (
          <button
            key={option}
            aria-pressed={on}
            onClick={() => onPick(option)}
            style={on ? { backgroundColor: tint, color: ink } : undefined}
            className={`rounded-full px-4 py-1.5 text-row font-medium transition duration-200 active:scale-[0.97] ${
              on ? '' : 'text-dim'
            }`}>
            {labels[i]}
          </button>
        );
      })}
    </div>
  );
}

// past this many choices a row of pills runs off the side, so they become tiles
const GRID_FROM = 6;

// every way to drive the player, since most of them leave nothing on screen to find them by
function controlsHelp(favourites: boolean): [string, string][] {
  return [
    ['Turn the wheel', 'Volume, or scrub, set under Controls'],
    ['Press the wheel', 'Play or pause'],
    ['Press it twice / three times', 'Next / previous track'],
    ['Hold the wheel', 'Like or unlike the song'],
    ['Button under the wheel', 'Settings'],
    ['Press it twice', 'Show or hide the on-screen buttons'],
    ['Press it three times', 'Switch car and desk mode'],
    ['Press it four times', 'Screen off; anything wakes it'],
    ...(favourites
      ? ([
          ['Press a preset', 'Play what is saved on it'],
          ['Hold a preset', 'Save the playlist or album playing'],
        ] as [string, string][])
      : ([
          ['Presets 1, 2, 3', 'Previous, play or pause, next'],
          ['Preset 4', 'Turn the screen a quarter'],
        ] as [string, string][])),
    ['Mode', 'Next style'],
    ['Hold Mode', 'Back to the home screen'],
    ['Swipe across', 'Next or previous track'],
    ['Pull up from the bottom', 'Queue, shuffle, repeat, sleep timer, like'],
    ['Pull down from the top', 'Your library: liked, browse, search'],
  ];
}

const TABS = ['Style', ...GROUPS.map(g => g.title), 'Help', 'About'];

// where the settings panel was left; it unmounts on close, so this lives outside it, for as long as the app runs.
// the style leads the first time because it is what the panel is opened for most
const PANEL_PLACE: { tab: string; page: string; scroll: Record<string, number> } = { tab: 'Style', page: 'Style', scroll: {} };

// nine styles no longer fit a single row of pills, so the picker is a grid of tiles big enough to
// hit without aiming
function StyleGrid({
  values,
  labels,
  value,
  tint,
  ink,
  cols = 4,
  art,
  numbered,
  groups,
  onPick,
}: {
  values: string[];
  labels: string[];
  value: string;
  tint: string;
  ink: string;
  cols?: 4 | 5;
  // a picture over each label, given the value and whether its tile is the chosen one
  art?: (value: string, on: boolean) => ReactNode;
  // the styles carry their place in the order, which is the one Mode steps through
  numbered?: boolean;
  // a heading across the grid before the value that starts each group
  groups?: Partial<Record<string, string>>;
  onPick: (next: string) => void;
}) {
  return (
    <div className={`grid gap-1.5 ${cols === 5 ? 'grid-cols-5' : 'grid-cols-4'}`}>
      {values.map((option, i) => {
        const on = option === value;
        const heading = groups?.[option];
        return (
          <Fragment key={option}>
            {heading && (
              <div className={`col-span-full px-1 font-mono text-hint tracking-[0.2em] text-dim uppercase ${i ? 'pt-3' : ''}`}>{heading}</div>
            )}
          <button
            aria-pressed={on}
            onClick={() => onPick(option)}
            style={on ? { backgroundColor: tint, color: ink } : undefined}
            // padded so the longest names stop short of the tile's edge, set a size down under a picture to fit
            className={`relative flex min-w-0 items-center justify-center rounded-xl px-1.5 text-center font-medium whitespace-nowrap transition duration-200 active:scale-[0.97] ${
              art ? 'h-16 flex-col gap-1 text-[0.8125rem] leading-tight' : 'h-11 gap-1.5 text-row'
            } ${on ? '' : 'bg-white/10 text-dim'}`}>
            {numbered && <span className="absolute top-1 left-2 font-mono text-[10px] tabular-nums opacity-55">{i + 1}</span>}
            {art?.(option, on)}
            {labels[i]}
          </button>
          </Fragment>
        );
      })}
    </div>
  );
}

// small line pictures for the settings: the sections by name, the styles by their stored value
const GLYPHS: Record<string, ReactNode> = {
  Style: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-1-.8-1.4-.8-2.4s.8-1.6 1.8-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z" />
      <circle cx="7.5" cy="11" r="1" fill="currentColor" />
      <circle cx="11" cy="7" r="1" fill="currentColor" />
      <circle cx="15.5" cy="8" r="1" fill="currentColor" />
    </>
  ),
  Display: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  Controls: (
    <>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
  Clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  About: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.5v.01" />
    </>
  ),
  Help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.3M12 16.5v.01" />
    </>
  ),
  widget: (
    <>
      <rect x="3" y="3" width="13" height="13" rx="2.5" />
      <path d="M3 20.5h18" />
    </>
  ),
  vinyl: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 12v.01" />
    </>
  ),
  cd: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M12 5.5a6.5 6.5 0 0 1 6.5 6.5" />
    </>
  ),
  cassette: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <circle cx="9" cy="11.5" r="2" />
      <circle cx="15" cy="11.5" r="2" />
      <path d="M7 19l1.5-3h7l1.5 3" />
    </>
  ),
  dial: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 12l3.5-3.5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>
  ),
  stereo: (
    <>
      <rect x="2" y="7" width="20" height="10" rx="2" />
      <path d="M5.5 12h8" />
      <circle cx="17.5" cy="12" r="1.8" />
    </>
  ),
  flow: (
    <>
      <rect x="8" y="5" width="8" height="14" rx="1.5" />
      <path d="M5 7.5 3 8.5v7l2 1M19 7.5l2 1v7l-2 1" />
    </>
  ),
  pocket: (
    <>
      <rect x="6" y="2.5" width="12" height="19" rx="3" />
      <rect x="8.5" y="5" width="7" height="5.5" rx="1" />
      <circle cx="12" cy="15.5" r="2.6" />
    </>
  ),
  poster: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M3 17l5-5 4 4 3-3 6 6" />
    </>
  ),
  lyrics: <path d="M4 6h16M4 11h11M4 16h14M4 21h8" />,
  night: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  flap: (
    <>
      <rect x="2.5" y="5" width="8.5" height="14" rx="1.5" />
      <rect x="13" y="5" width="8.5" height="14" rx="1.5" />
      <path d="M2.5 12h8.5M13 12h8.5" />
    </>
  ),
  receipt: <path d="M6 2.5h12v19l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9 7h6M9 11h6M9 15h4" />,
  jukebox: (
    <>
      <path d="M5 21V10a7 7 0 0 1 14 0v11z" />
      <circle cx="12" cy="10.5" r="3" />
      <path d="M8 17h8" />
    </>
  ),
  polaroid: (
    <>
      <rect x="4" y="2.5" width="16" height="19" rx="1.5" />
      <rect x="6.5" y="5" width="11" height="10.5" />
    </>
  ),
  pixel: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
  dashboard: (
    <>
      <path d="M4.5 17a8 8 0 1 1 15 0" />
      <path d="M12 15l4-5" />
    </>
  ),
  neon: <path d="M4 16c2-6 4-9 5-9s1 4 0 8 1 2 3-3 3-5 4-3-1 5 0 7 2 0 4-2" />,
  mosaic: <path d="M3 3h5v5H3zM10 3h11v11H10zM3 10h5v5H3zM3 17h5v4H3zM10 16h5v5h-5zM17 16h4v5h-4z" />,
  ambient: (
    <>
      <circle cx="9" cy="10" r="5" />
      <circle cx="15.5" cy="14.5" r="4.5" />
    </>
  ),
  tuner: (
    <>
      <rect x="2.5" y="6" width="19" height="13" rx="2" />
      <path d="M5.5 10h13M8 10v2M11 10v2M14 10v2M17 10v2M12.5 8.5v6" />
      <circle cx="8" cy="16" r="1" />
      <circle cx="16" cy="16" r="1" />
    </>
  ),
  terminal: (
    <>
      <rect x="2.5" y="4" width="19" height="16" rx="2" />
      <path d="M6.5 9l3 3-3 3M12 15h5" />
    </>
  ),
  ticket: <path d="M3 7a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-4zM15 5v14" />,
  film: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="1.5" />
      <path d="M2.5 8.5h19M2.5 15.5h19M6 5v3.5M10 5v3.5M14 5v3.5M18 5v3.5M6 15.5V19M10 15.5V19M14 15.5V19M18 15.5V19" />
    </>
  ),
  comic: <path d="M12 3l2 4.5 4.5-1.5-1.5 4.5L21 12l-4 2 1.5 4.5L14 17l-2 4-2-4-4.5 1.5L7 14l-4-2 4-1.5-1.5-4.5L10 7.5z" />,
  magazine: (
    <>
      <rect x="4" y="2.5" width="16" height="19" rx="1.5" />
      <path d="M7 6.5h10M7 17h7" />
    </>
  ),
  speedo: <path d="M4 17a8 8 0 1 1 16 0M12 15l-4-5" />,
  sheet: <path d="M3 6h18M3 9.5h18M3 13h18M3 16.5h18M9 17.5V6M17 14.5V3.5M9 17.5a2 2 0 1 1-2-2M17 14.5a2 2 0 1 1-2-2" />,
  departures: <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" />,
  handheld: (
    <>
      <rect x="5" y="2.5" width="14" height="19" rx="2" />
      <rect x="7.5" y="5" width="9" height="7" />
      <path d="M8 16.5h3M9.5 15v3M15 15.5h.5M14 18h.5" />
    </>
  ),
  vapor: (
    <>
      <path d="M7 11a5 5 0 0 1 10 0" />
      <path d="M3 13h18M5 17h14M2.5 21h19M12 13v8M8 13l-3 8M16 13l3 8" />
    </>
  ),
  scope: (
    <>
      <rect x="2.5" y="4" width="19" height="16" rx="2" />
      <path d="M5 12c1.5-4 3-4 4.5 0s3 4 4.5 0 3-4 4.5 0" />
    </>
  ),
  stamp: (
    <>
      <path d="M5 3h14v18H5z" strokeDasharray="2 2" />
      <rect x="8" y="6" width="8" height="8" />
      <path d="M8 17.5h8" />
    </>
  ),
  typewriter: (
    <>
      <path d="M7 3h10v6H7z" />
      <rect x="3" y="9" width="18" height="11" rx="2" />
      <path d="M7 13h1M10.5 13h1M14 13h1M17 13h.5M8 16.5h8" />
    </>
  ),
};

function Glyph({ name, className }: { name: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round">
      {GLYPHS[name]}
    </svg>
  );
}

// a seek bar as it will look, stopped part way, for its tile in the settings; auto shows the one this style gets
// the three buttons in a look, shrunk to fit a tile. auto shows them bare, since each style dresses them its own way
function ButtonPreview({ look, tint }: { look: string; tint: string }) {
  return (
    <div className="pointer-events-none flex h-9 w-full items-center justify-center overflow-visible" style={{ color: tint }}>
      <ButtonLook.Provider value={look}>
        <Transport playing={false} onToggle={() => {}} onPrev={() => {}} onNext={() => {}} className="shrink-0 scale-[0.5] gap-2" />
      </ButtonLook.Provider>
    </div>
  );
}

function SeekPreview({ kind, tint, tint2, theme }: { kind: string; tint: string; tint2: string; theme: Prefs['theme'] }) {
  const style = (kind === 'auto' ? (theme === 'widget' ? 'bar' : (AUTO_SEEK[theme] ?? 'bar')) : kind) as SeekKind;
  return (
    <div className="pointer-events-none flex h-6 w-full items-center px-3">
      <Seek style={style} rotate={0} dot progress={0.6} playing={false} tint={tint} tint2={tint2} onSeek={() => {}} />
    </div>
  );
}

function Step({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className="grid h-10 w-10 place-items-center rounded-full text-title text-near ring-1 ring-white/15 transition active:scale-90 active:bg-white/15">
      {children}
    </button>
  );
}

// a marquee only earns its motion when the text actually overflows, so the width is measured rather than guessed
function Roll({ text, className, wrap, lines = 3 }: { text: string; className?: string; wrap?: boolean; lines?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  useEffect(() => {
    let stale = false;
    const measure = () => {
      if (stale || !outer.current || !inner.current) return;
      const over = Math.ceil(inner.current.scrollWidth - outer.current.clientWidth);
      setShift(over > 2 ? over : 0);
    };
    measure();
    // the bundled faces land after first paint and change every width
    document.fonts?.ready.then(measure).catch(() => {});
    // and the box itself can change without the text doing so, which would leave the measurement stale
    const observer = new ResizeObserver(measure);
    if (outer.current) observer.observe(outer.current);
    return () => {
      stale = true;
      observer.disconnect();
    };
  }, [text]);

  // written out rather than built, so tailwind sees the class names and emits them
  const clamp = lines === 2 ? 'line-clamp-2' : lines === 4 ? 'line-clamp-4' : 'line-clamp-3';
  if (wrap) return <div className={`${clamp} ${className ?? ''}`}>{text}</div>;

  return (
    <div ref={outer} className={`overflow-hidden ${className ?? ''}`}>
      <span
        ref={inner}
        className={`inline-block whitespace-nowrap ${shift ? 'roll' : ''}`}
        style={
          shift
            ? ({ '--roll-shift': `-${shift}px`, '--roll-duration': `${2600 + shift * 34}ms` } as CSSProperties)
            : undefined
        }>
        {text}
      </span>
    </div>
  );
}

// the sleeve sits behind, the record carries the art as its label, and the arm drops when the track runs
// coloured vinyl is a pressing, not a filter: the grooves stay black and the colour is what the
// resin is, so it darkens rather than brightens
function pressing(tint: Prefs['vinylTint'], accent: Accent | null) {
  const base = readHsl(accent?.fill);
  const second = readHsl(accent?.fill2) ?? base;
  if (tint === 'black' || !base || !second) {
    return 'radial-gradient(circle at 50% 50%, #121212 0 33%, #0b0b0b 33.4% 100%)';
  }
  const sat = Math.min(72, Math.max(40, base.s));
  const shade = (hue: number, light: number) => `hsl(${hue} ${sat}% ${light}%)`;
  if (tint === 'marble') {
    return `conic-gradient(from 20deg, ${shade(base.h, 24)}, ${shade(second.h, 15)} 22%, ${shade(base.h, 27)} 44%, ${shade(
      second.h,
      14,
    )} 68%, ${shade(base.h, 22)} 86%, ${shade(base.h, 24)})`;
  }
  return `radial-gradient(circle at 50% 50%, ${shade(base.h, 29)} 0 33%, ${shade(base.h, 19)} 33.4% 100%)`;
}

// the record half out of its sleeve, the way a copy looks when someone has just pulled it: the
// sleeve square on one side and the disc showing past its edge on the other
function SleeveOut({
  artUrl,
  accent,
  tint,
  onLayout,
  playing,
  spin,
  upright,
  roomy,
}: {
  artUrl: string | null;
  accent: Accent | null;
  tint: Prefs['vinylTint'];
  onLayout: () => void;
  playing: boolean;
  spin: boolean;
  upright: boolean;
  roomy: boolean;
}) {
  return (
    <div
      className={`relative aspect-square shrink-0 ${spin ? 'disc-swap' : ''} ${
        upright ? `self-center ${roomy ? 'h-[56%]' : 'h-[52%]'}` : 'h-full'
      }`}>
      <div className="absolute right-6 bottom-4 left-6 h-8 rounded-full bg-black/70 blur-2xl" />

      <div
        className="absolute top-1/2 left-[36%] h-[64%] w-[64%] animate-platter -translate-y-1/2 rounded-full shadow-2xl"
        style={{
          animationPlayState: playing && spin ? 'running' : 'paused',
          background: [
            'repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,0.055) 0 1px, rgba(0,0,0,0) 1px 4px)',
            pressing(tint, accent),
          ].join(','),
        }}>
        <div
          className="absolute inset-0 rounded-full opacity-70"
          style={{
            background:
              'conic-gradient(from 210deg, rgba(255,255,255,0) 0deg, rgba(255,255,255,0.16) 38deg, rgba(255,255,255,0) 92deg, rgba(255,255,255,0) 180deg, rgba(255,255,255,0.11) 220deg, rgba(255,255,255,0) 275deg)',
          }}
        />
        <div className="absolute inset-0 rounded-full ring-1 ring-white/10" />

        {/* the paper label, in the album's colour the way a pressing wears its own */}
        <button
          aria-label="record layout"
          onClick={onLayout}
          className="absolute top-1/2 left-1/2 grid h-[34%] w-[34%] -translate-x-1/2 -translate-y-1/2 animate-hint place-items-center rounded-full ring-1 ring-black/40 transition active:scale-[0.97]"
          style={{ backgroundColor: accent?.fill ?? '#c0453f' }}>
          <span className="h-[13%] w-[13%] rounded-full bg-screen ring-1 ring-black/30" />
        </button>
      </div>

      {/* the sleeve, square and flat, over the half of the record still inside it */}
      <div className="absolute top-1/2 left-0 aspect-square h-[64%] -translate-y-1/2 overflow-hidden rounded-[3px] shadow-[0_18px_40px_rgba(0,0,0,0.6)] ring-1 ring-white/12">
        {artUrl ? (
          <img src={artUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-white/8" />
        )}
        {/* the opening the record came out of, and the light along the spine */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-[6%] bg-gradient-to-l from-black/45 to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 left-0 w-[3%] bg-gradient-to-r from-white/12 to-transparent" />
      </div>
    </div>
  );
}

function Turntable({
  artUrl,
  accent,
  tint,
  onLayout,
  front,
  onSwap,
  playing,
  spin,
  upright,
  roomy,
}: {
  artUrl: string | null;
  accent: Accent | null;
  tint: Prefs['vinylTint'];
  onLayout: () => void;
  // which of the two is on top; touching the sleeve trades their places
  front: Prefs['vinylFront'];
  onSwap: () => void;
  playing: boolean;
  spin: boolean;
  upright: boolean;
  // with the transport hidden there is a row's worth of height going spare, and the record takes it
  roomy: boolean;
}) {
  const sleeveFront = front === 'sleeve';
  return (
    <div
      className={`relative aspect-square shrink-0 ${spin ? 'disc-swap' : ''} ${
        upright ? `self-center ${roomy ? 'h-[56%]' : 'h-[52%]'}` : 'h-full'
      }`}>
      <div className="absolute bottom-3 left-6 right-6 h-8 rounded-full bg-black/75 blur-2xl" />

      {/* the sleeve: tucked behind the record, or pulled out over it and larger, on a touch */}
      <button
        aria-label="swap the record and the sleeve"
        onClick={onSwap}
        className={`absolute overflow-hidden rounded shadow-2xl ring-1 ring-white/10 transition-all duration-500 ease-spring ${
          sleeveFront ? 'bottom-0 left-0 z-[2] h-[88%] w-[88%] -rotate-2' : 'top-[3%] left-0 h-[62%] w-[62%] -rotate-6'
        }`}>
        {artUrl ? (
          <img src={artUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-white/8" />
        )}
      </button>

      <div
        className={`absolute animate-platter rounded-full shadow-2xl transition-all duration-500 ease-spring ${
          sleeveFront ? 'top-[3%] right-0 h-[62%] w-[62%]' : 'right-0 bottom-0 h-[88%] w-[88%]'
        }`}
        style={{
          animationPlayState: playing && spin ? 'running' : 'paused',
          background: [
            'repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,0.055) 0 1px, rgba(0,0,0,0) 1px 4px)',
            pressing(tint, accent),
          ].join(','),
        }}>
        {/* the sheen stays with the disc, which is what makes the rotation legible on a plain black circle */}
        <div
          className="absolute inset-0 rounded-full opacity-70"
          style={{
            background:
              'conic-gradient(from 210deg, rgba(255,255,255,0) 0deg, rgba(255,255,255,0.16) 38deg, rgba(255,255,255,0) 92deg, rgba(255,255,255,0) 180deg, rgba(255,255,255,0.11) 220deg, rgba(255,255,255,0) 275deg)',
          }}
        />
        <div className="absolute inset-0 rounded-full ring-1 ring-white/10" />

        {/* the label is the one part of a turning record you can put a finger on, so it carries the
            choice between the two layouts: a tap takes the record out of its sleeve and back again */}
        <button
          aria-label="record layout"
          onClick={onLayout}
          className="absolute top-1/2 left-1/2 h-[34%] w-[34%] -translate-x-1/2 -translate-y-1/2 animate-hint overflow-hidden rounded-full ring-1 ring-black/40 transition active:scale-[0.97]">
          {artUrl ? (
            <img src={artUrl} alt="" className="h-full w-full scale-[1.6] object-cover" />
          ) : (
            <div className="h-full w-full bg-white/12" />
          )}
        </button>
        <div className="pointer-events-none absolute top-1/2 left-1/2 h-[4.5%] w-[4.5%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-screen ring-1 ring-white/25" />
      </div>

      <Tonearm playing={playing} />
    </div>
  );
}

const TICKS = 64;

// the ticks are a fixed pattern per track rather than real loudness, so they are seeded from its name
function tickHeights(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return Array.from({ length: TICKS }, (_, i) => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ i;
    const wave = 0.5 + 0.5 * Math.sin(i * 0.37 + (h & 7));
    return 0.28 + 0.72 * (((h >>> 8) & 255) / 255) * (0.45 + 0.55 * wave);
  });
}

function Ticks({
  seed,
  rotate,
  progress,
  playing,
  tint,
  onSeek,
}: {
  seed: string;
  rotate: Prefs['rotate'];
  progress: number;
  playing: boolean;
  tint: string;
  onSeek: (ratio: number) => void;
}) {
  const heights = useMemo(() => tickHeights(seed), [seed]);
  const at = Math.min(1, Math.max(0, progress));
  const pick = (e: PointerEvent<HTMLDivElement>) => onSeek(alongBar(e, rotate));
  return (
    <div
      data-no-swipe
      className="relative flex h-14 w-full cursor-pointer items-center justify-between"
      onPointerDown={pick}
      onPointerMove={e => e.buttons === 1 && pick(e)}>
      {heights.map((h, i) => (
        <span
          key={i}
          className="tick-pulse w-px rounded-full transition-colors duration-300"
          style={{
            height: `${h * 100}%`,
            backgroundColor: i / (TICKS - 1) <= at ? tint : 'rgba(255,255,255,0.28)',
            // periods that do not divide each other keep neighbours out of step, so it reads as a level, not a wave
            animationDuration: `${620 + ((i * 137) % 5) * 110}ms`,
            animationDelay: `-${(i * 211) % 900}ms`,
            animationPlayState: playing ? 'running' : 'paused',
          }}
        />
      ))}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-off-white transition-[left] duration-500 ease-linear"
        style={{ left: `${at * 100}%` }}>
        {playing && (
          <span className="absolute top-1/2 left-1/2 h-3 w-3 animate-halo rounded-full" style={{ backgroundColor: tint }} />
        )}
        <span className="absolute top-1/2 left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-off-white bg-screen" />
      </div>
    </div>
  );
}

// closest-side makes the stops a share of the radius: the ring is 36% of the disc across and its hole 46% of the ring
const HOLE = 'radial-gradient(circle closest-side, transparent 16.3%, #000 16.8%)';
const RING = 'radial-gradient(circle closest-side, transparent 45.5%, #000 46.5%)';

// a picture disc, the cover pressed into the whole face, run off the edge of the screen so only its
// centre and one side show, with the track set out plainly beside it
function PictureDisc({
  artUrl,
  title,
  artist,
  album,
  explicit,
  accent,
  playing,
  motion,
  upright,
  rotate,
  showTransport,
  progress,
  wallClock,
  clockSize,
  onLayout,
  onToggle,
  onPrev,
  onNext,
  onSeek,
}: {
  artUrl: string | null;
  title: string;
  artist: string;
  album: string | null;
  explicit: boolean;
  accent: Accent | null;
  playing: boolean;
  motion: boolean;
  upright: boolean;
  rotate: Prefs['rotate'];
  showTransport: boolean;
  progress: number;
  wallClock: ClockParts | null;
  clockSize: number;
  onLayout: () => void;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (ratio: number) => void;
}) {
  const tint = accent?.soft ?? '#efefef';
  return (
    <div
      className={`absolute inset-0 flex overflow-hidden ${upright ? 'flex-col' : ''}`}>
      <div className={`relative shrink-0 ${upright ? 'h-[44%] w-full' : 'h-full w-[46%]'}`}>
        <div
          className={`absolute aspect-square ${motion ? 'disc-swap' : ''} ${
            upright ? 'bottom-0 left-1/2 w-[118%] -translate-x-1/2' : 'top-1/2 right-0 h-[118%] -translate-y-1/2'
          }`}>
          <div
            className="absolute inset-0 animate-platter overflow-hidden rounded-full"
            // a whole cover turning at record speed is a blur, so the picture disc goes round slower.
            // the hole is cut rather than painted, so the backdrop shows through it like the rest of the screen
            style={{
              animationDuration: '9s',
              animationPlayState: playing && motion ? 'running' : 'paused',
              mask: HOLE,
              WebkitMask: HOLE,
            }}>
            {artUrl ? (
              <img src={artUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-white/8" />
            )}
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background:
                  'repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,0.05) 0 1px, rgba(0,0,0,0) 1px 4px)',
              }}
            />
          </div>

          {/* the clear ring a picture disc has around its middle, and the hole through it */}
          <button
            aria-label="record layout"
            onClick={onLayout}
            className="absolute top-1/2 left-1/2 h-[36%] w-[36%] -translate-x-1/2 -translate-y-1/2 animate-hint rounded-full bg-[rgba(150,155,162,0.5)] backdrop-blur-sm transition active:scale-[0.97]"
            style={{ mask: RING, WebkitMask: RING }}
          />
        </div>
      </div>

      <div className={`flex min-w-0 flex-1 flex-col items-center justify-between ${upright ? 'px-8 pt-6 pb-12' : 'py-7 pr-8 pl-10'}`}>
        <div className="flex min-h-5 w-full items-center justify-center">
          <ClockView parts={wallClock} size={(11 * clockSize) / 100} className="text-dim" color={accent?.soft} />
        </div>

        <div className="flex w-full min-w-0 flex-col items-center text-center">
          <div className="flex w-full min-w-0 justify-center">
            <Roll
              text={title}
              className="font-display text-[2rem] leading-[1.2] font-semibold tracking-display text-off-white"
            />
          </div>
          <dl className="mt-2 grid grid-cols-[auto_auto] items-baseline justify-center gap-x-2.5 gap-y-0.5 text-row-lg">
            <dt className="text-right text-dim">artist</dt>
            <dd className="flex min-w-0 items-center gap-2 text-left font-medium text-near">
              {explicit && <Explicit />}
              <span className="truncate">{artist}</span>
            </dd>
            {album && (
              <>
                <dt className="text-right text-dim">album</dt>
                <dd className="truncate text-left font-medium text-near">{album}</dd>
              </>
            )}
          </dl>
        </div>

        <Ticks seed={title + artist} rotate={rotate} progress={progress} playing={playing && motion} tint={tint} onSeek={onSeek} />

        {showTransport ? (
          <div className="flex items-center gap-9">
            <Round label="previous" size="h-14 w-14" onClick={onPrev}>
              <Skip className="h-5 w-5 -scale-x-100" />
            </Round>
            <Round label={playing ? 'pause' : 'play'} size="h-[4.5rem] w-[4.5rem]" tint={accent?.fill} onClick={onToggle}>
              <span key={playing ? 'pause' : 'play'} className="grid animate-swap place-items-center">
                {playing ? <Pause className="h-8 w-8" /> : <Play className="h-8 w-8" />}
              </span>
            </Round>
            <Round label="next" size="h-14 w-14" onClick={onNext}>
              <Skip className="h-5 w-5" />
            </Round>
          </div>
        ) : (
          <div />
        )}
      </div>
    </div>
  );
}

function Round({
  label,
  size,
  tint,
  onClick,
  children,
}: {
  label: string;
  size: string;
  tint?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      style={tint ? { color: tint } : undefined}
      className={`grid shrink-0 place-items-center rounded-full bg-black/22 text-off-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ring-1 ring-white/8 transition-transform duration-300 ease-spring active:scale-90 ${size}`}>
      {children}
    </button>
  );
}

// a cd sat in a dark tray: a mirrored disc, the track lettered across the bottom of it, and the
// album art as a small print in the corner the way a case carries it. the disc is plain chrome
// rather than the artwork, which is what a pressed disc actually looks like from the top
function CdDeck({
  artUrl,
  context,
  title,
  artist,
  explicit,
  accent,
  playing,
  motion,
  rotate,
  upright,
  showTransport,
  progress,
  elapsed,
  duration,
  remaining,
  wallClock,
  clockSize,
  look,
  onLook,
  printed,
  onPrint,
  onToggle,
  onPrev,
  onNext,
  onSeek,
}: {
  artUrl: string | null;
  context: string;
  title: string;
  artist: string;
  explicit: boolean;
  accent: Accent | null;
  playing: boolean;
  motion: boolean;
  rotate: Prefs['rotate'];
  upright: boolean;
  showTransport: boolean;
  progress: number;
  elapsed: number;
  duration: number;
  remaining: boolean;
  wallClock: ClockParts | null;
  clockSize: number;
  /** the cartridge's shell: 'tray' is the smoked black one, 'cartridge' the frosted white; the hub trades them */
  look: Prefs['cdStyle'];
  onLook: () => void;
  printed: boolean;
  onPrint: () => void;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (ratio: number) => void;
}) {
  const tint = accent?.fill ?? '#efefef';

  // one cartridge, frosted white or smoked black; the hub trades the shells
  const tray = (
    <div className={`relative shrink-0 ${upright ? 'aspect-square w-full' : 'aspect-square h-full'} ${motion ? 'disc-swap' : ''}`}>
      <Cartridge
        artUrl={artUrl}
        accent={accent}
        shell={look === 'cartridge' ? 'white' : 'black'}
        printed={printed}
        onPrint={onPrint}
        playing={playing}
        motion={motion}
        label="O-Music"
        onLook={onLook}
      />
    </div>
  );

  const titles = (
    <div className="min-w-0 shrink-0">
      {/* the clock heads the track, so the time and what is playing read together */}
      {wallClock && (
        <div className="mb-2">
          <ClockView parts={wallClock} size={(11 * clockSize) / 100} className="text-off-white/70" color={accent?.soft} />
        </div>
      )}
      <div className="mb-1 truncate font-mono text-eyebrow tracking-[0.22em] text-dim uppercase">{context}</div>
      {/* the track is centred in the space the controls leave, which is deep enough to wrap into
          whether or not the on-screen buttons are drawn */}
      <FitTitle
        text={title}
        max={upright ? 28 : 26}
        lines={3}
        className="font-display font-semibold leading-[1.2] tracking-display text-off-white"
      />
      <div className="mt-1 flex min-w-0 items-center gap-2">
        {explicit && <Explicit />}
        <Roll text={artist} wrap lines={2} className="min-w-0 text-title text-soft" />
      </div>
    </div>
  );

  const bar = (
    <div className="shrink-0">
      <Rail rotate={rotate} dot progress={progress} playing={playing && motion} tint={tint} tint2={tint} onSeek={onSeek} />
      <div className="mt-2 flex justify-between font-mono text-hint tabular-nums text-dim">
        <span>{clock(elapsed)}</span>
        <span>{duration ? (remaining ? `-${clock(duration - elapsed)}` : clock(duration)) : '--:--'}</span>
      </div>
    </div>
  );

  // one outlined block split into three, rather than three separate buttons
  const keys = showTransport ? (
    <div
      className="flex shrink-0 divide-x divide-white/10 overflow-hidden rounded-2xl ring-1 ring-white/12"
      style={{
        // the same wash the tray takes, over a lighter base, so the bar reads as part of the style
        // without sinking to the tray's depth
        background: accent
          ? `linear-gradient(155deg, color-mix(in oklab, ${accent.fill} 14%, #1c1e22), #1c1e22 75%)`
          : '#1c1e22',
      }}>
      {[
        { label: 'previous', on: onPrev, icon: <Skip className="h-6 w-6 -scale-x-100" /> },
        {
          label: playing ? 'pause' : 'play',
          on: onToggle,
          icon: playing ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />,
        },
        { label: 'next', on: onNext, icon: <Skip className="h-6 w-6" /> },
      ].map(k => (
        <button
          key={k.label}
          aria-label={k.label}
          onClick={k.on}
          className="grid flex-1 place-items-center py-4 text-near transition-colors duration-200 active:bg-white/12">
          {k.icon}
        </button>
      ))}
    </div>
  ) : null;

  if (upright)
    return (
      <div className="relative flex h-full w-full flex-col justify-between gap-4 p-6">
        {tray}
        {titles}
        <div className="flex flex-col gap-4">
          {bar}
          {keys}
        </div>
      </div>
    );

  return (
    <div className="absolute inset-0 flex items-stretch gap-7 p-6">
      {tray}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {/* the track sits in the middle of what the controls leave, rather than at the top of it.
            min-w-0 or this refuses to shrink under the marquee's full text width and pushes the
            column past the edge of the screen */}
        <div className="flex min-h-0 min-w-0 flex-1 items-center">
          {/* titles carries shrink-0 for the column it sits in when turned, where it stops the block
              being squeezed vertically. in a row that same flag refuses to give up width, so it goes
              inside something that can */}
          <div className="min-w-0 flex-1">{titles}</div>
        </div>
        {/* the bar belongs directly above the buttons, not spread away from them */}
        <div className="flex flex-col gap-4">
          {bar}
          {keys}
        </div>
      </div>
    </div>
  );
}

function Tonearm({ playing }: { playing: boolean }) {
  // box coordinates: the record is 373 wide anchored bottom right, so its centre is 237,237 with radius 186
  return (
    <svg viewBox="0 0 424 424" className="pointer-events-none absolute inset-0 h-full w-full">
      <defs>
        <linearGradient id="chrome" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f6f8fa" />
          <stop offset="45%" stopColor="#bcc3c9" />
          <stop offset="100%" stopColor="#79828a" />
        </linearGradient>
      </defs>

      {/* the pivot sits clear of the record, up and to its right, the way a deck is actually laid out */}
      <circle cx="386" cy="40" r="27" fill="rgba(255,255,255,0.09)" />
      <circle cx="386" cy="40" r="15" fill="url(#chrome)" />
      <circle cx="386" cy="40" r="5.5" fill="#6b747b" />

      <g
        style={{
          transformOrigin: '386px 40px',
          transform: `rotate(${playing ? 0 : -16}deg)`,
          transition: 'transform 700ms cubic-bezier(0.4,0,0.2,1)',
        }}>
        <path
          d="M386 40 C 398 92, 380 128, 336 152"
          fill="none"
          stroke="url(#chrome)"
          strokeWidth="7"
          strokeLinecap="round"
        />
        {/* the headshell lands on the outer grooves, never over the label */}
        <rect x="322" y="142" width="17" height="26" rx="4" fill="url(#chrome)" transform="rotate(28 330 155)" />
      </g>
    </svg>
  );
}

// the artwork is the whole ground here, so everything else sits on top of it
function Poster({
  artUrl,
  context,
  title,
  artist,
  explicit,
  accent,
  playing,
  motion,
  seekStyle,
  dot,
  showTransport,
  wallClock,
  clockPos,
  clockSize,
  rotate,
  progress,
  elapsed,
  duration,
  onToggle,
  onPrev,
  onNext,
  onSeek,
}: {
  artUrl: string | null;
  context: string;
  title: string;
  artist: string;
  explicit: boolean;
  accent: Accent | null;
  playing: boolean;
  motion: boolean;
  seekStyle: SeekKind;
  dot: boolean;
  showTransport: boolean;
  wallClock: ClockParts | null;
  clockPos: 'left' | 'center' | 'right';
  clockSize: number;
  rotate: Prefs['rotate'];
  progress: number;
  elapsed: number;
  duration: number;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (ratio: number) => void;
}) {
  // soft is the lighter, less saturated variant; over an arbitrary cover it holds up where the full fill would not
  const tint = accent?.soft ?? '#f2f4f6';
  const tint2 = accent?.soft2 ?? '#f2f4f6';
  // the lines breathe together from their left edge, on their own layer so the glyphs do not shimmer as they
  // scale, and hold still while paused
  const breathe = motion ? 'origin-left animate-breathe will-change-[scale]' : '';
  const breathing = { animationPlayState: playing ? 'running' : 'paused' } as const;
  return (
    <div className="absolute inset-0 overflow-hidden">
      {artUrl ? (
        <img src={artUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-white/6" />
      )}
      {/* the art is arbitrary, so the text needs its own guaranteed contrast underneath */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/45" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-transparent to-black/40" />

      <div className={`absolute inset-x-8 top-6 flex ${JUSTIFY[clockPos]}`}>
        <ClockView parts={wallClock} size={(18 * clockSize) / 100} className="text-off-white/75" color={tint} />
      </div>

      {showTransport && (
        <button
          aria-label={playing ? 'pause' : 'play'}
          onClick={onToggle}
          style={accent ? { color: accent.ink } : undefined}
          className="absolute right-7 top-1/2 grid h-24 w-24 -translate-y-1/2 place-items-center text-screen">
          {/* the shape turns on its own layer; the glyph sits above it and stays upright */}
          <span
            className={`absolute inset-0 rounded-[30px] shadow-2xl ${motion ? 'animate-platter' : ''}`}
            style={{
              backgroundColor: accent?.fill ?? '#efefef',
              animationDuration: '9s',
              animationPlayState: playing && motion ? 'running' : 'paused',
            }}
          />
          <span key={playing ? 'pause' : 'play'} className="relative grid animate-swap place-items-center">
            {playing ? <Pause className="h-9 w-9" /> : <Play className="h-9 w-9" />}
          </span>
        </button>
      )}

      {/* the 52% is there to clear the play button; with it gone the track gets the whole width,
          inset the same on both sides */}
      <div className={`absolute top-1/2 -translate-y-1/2 ${showTransport ? 'left-8 w-[52%]' : 'inset-x-8'}`}>
        <div
          className={`mb-2 truncate font-mono text-eyebrow tracking-[0.22em] text-off-white/65 uppercase ${breathe}`}
          style={breathing}>
          {context}
        </div>
        <FitTitle
          text={title}
          max={38}
          lines={3}
          className="font-display leading-[1.15] font-semibold tracking-display text-off-white"
        />
        <div className={`mt-1 flex min-w-0 items-center gap-2 ${breathe}`} style={breathing}>
          {explicit && <Explicit />}
          <Roll text={artist} wrap lines={2} className="min-w-0 text-title text-off-white/70" />
        </div>
        <div className={`mt-2.5 font-mono text-hint tabular-nums text-off-white/60 ${breathe}`} style={breathing}>
          {clock(elapsed)} / {duration ? clock(duration) : '--:--'}
        </div>
      </div>

      <div className="absolute inset-x-8 bottom-7 flex items-center gap-6">
        {showTransport && (
          <button
            aria-label="previous"
            onClick={onPrev}
            style={{ color: tint }}
            className="-m-3 shrink-0 p-3 text-off-white transition-[transform,color] duration-300 ease-spring active:scale-90">
            <Skip className="h-9 w-9 -scale-x-100" />
          </button>
        )}

        <Seek
          style={seekStyle}
          rotate={rotate}
          dot={dot}
          progress={progress}
          playing={playing && motion}
          tint={tint}
          tint2={tint2}
          onSeek={onSeek}
        />

        {showTransport && (
          <button
            aria-label="next"
            onClick={onNext}
            style={{ color: tint }}
            className="-m-3 shrink-0 p-3 text-off-white transition-[transform,color] duration-300 ease-spring active:scale-90">
            <Skip className="h-9 w-9" />
          </button>
        )}
      </div>


    </div>
  );
}

const WAVE_AMPLITUDE = 5;
const WAVE_LENGTH = 26;

// played is drawn as a wave and the rest as a flat line, which is what separates this style from a plain bar.
// it runs a wavelength past each end so the travelling animation always has crests to pull into view.
// the phone lock screen card: art above, then the track, a bar with the times either side, the
// transport and a volume slider. the arrangement never changes; only the frame around it does.
// landscape floats it as a narrow card over the blurred art, because stacking six rows is the whole
// look and a full width version of it would just be the Cover style again
type CoverLook = 'coverEdge' | 'coverPanel';
const TAP_SLOP_PX = 12;

function Widget({
  artUrl,
  context,
  title,
  artist,
  explicit,
  accent,
  playing,
  motion,
  seekStyle,
  dot,
  showTransport,
  edge,
  panel,
  showVolume,
  pulse,
  pulseMs,
  onLook,
  rotate,
  upright,
  progress,
  elapsed,
  duration,
  remaining,
  volume,
  wallClock,
  clockPos,
  clockSize,
  onToggle,
  onPrev,
  onNext,
  onSeek,
  onVolume,
}: {
  artUrl: string | null;
  context: string;
  title: string;
  artist: string;
  explicit: boolean;
  accent: Accent | null;
  playing: boolean;
  motion: boolean;
  seekStyle: SeekKind;
  dot: boolean;
  showTransport: boolean;
  edge: boolean;
  panel: boolean;
  showVolume: boolean;
  pulse: boolean;
  pulseMs: number;
  onLook: (key: CoverLook) => void;
  rotate: Prefs['rotate'];
  upright: boolean;
  progress: number;
  elapsed: number;
  duration: number;
  remaining: boolean;
  volume: Volume | null;
  wallClock: ClockParts | null;
  clockPos: 'left' | 'center' | 'right';
  clockSize: number;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (ratio: number) => void;
  onVolume: (level: number) => void;
}) {
  const tint = accent?.fill ?? '#efefef';
  const tint2 = accent?.fill2 ?? '#efefef';
  const level = volume?.level ?? 0;
  // the card is 280px wide against a 480px tall screen, so every row it holds has to come down a size
  const small = !upright;

  const round = small ? 'rounded-2xl' : 'rounded-[22px]';
  // a tap on the cover runs the art to the edge and back; a press that travelled was a swipe for the next track
  const downAt = useRef<{ x: number; y: number } | null>(null);
  // the track's own side trades the panel on and off, as long as the tap missed every control on it
  const panelDownAt = useRef<{ x: number; y: number } | null>(null);
  const panelTap = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => (panelDownAt.current = { x: e.clientX, y: e.clientY }),
    onClick: (e: MouseEvent<HTMLDivElement>) => {
      const from = panelDownAt.current;
      if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > TAP_SLOP_PX) return;
      if (e.target instanceof Element && e.target.closest('button, input, .cursor-pointer')) return;
      onLook('coverPanel');
    },
  };
  const cover = (
    <div
      onPointerDown={e => (downAt.current = { x: e.clientX, y: e.clientY })}
      onClick={e => {
        const from = downAt.current;
        if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > TAP_SLOP_PX) return;
        onLook('coverEdge');
      }}
      className={`relative aspect-square bg-white/6 ${small ? 'h-full shrink-0' : 'w-full min-h-0 shrink'} ${
        edge ? '' : `overflow-hidden shadow-2xl ring-1 ring-white/10 ${round}`
      }`}>
      {/* the glow sits outside the art rather than over it, so it never veils the cover */}
      {accent && pulse && (
        <div
          className={`cover-pulse pointer-events-none absolute inset-0 ${edge ? '' : round}`}
          style={{
            boxShadow: `0 0 0 1.5px ${accent.soft}, 0 0 38px 5px ${accent.fill}`,
            ['--pulse-duration' as string]: `${pulseMs}ms`,
          }}
        />
      )}
      {artUrl ? (
        <img src={artUrl} alt="" className={`relative h-full w-full object-cover ${edge ? '' : round}`} />
      ) : (
        <div className={`relative grid h-full w-full place-items-center ${edge ? '' : round}`}>
          <Disc className={`text-off-white/25 ${small ? 'h-12 w-12' : 'h-16 w-16'}`} />
        </div>
      )}
    </div>
  );

  const clockRow = wallClock ? (
    <div className={`flex shrink-0 ${JUSTIFY[clockPos]}`}>
      <ClockView
        parts={wallClock}
        size={((small ? 14 : 16) * clockSize) / 100}
        className="text-dim"
        color={accent?.soft}
      />
    </div>
  ) : null;

  const titles = (
    <div className="min-w-0 shrink-0">
      {!small && <div className="mb-1 truncate font-mono text-eyebrow tracking-[0.22em] text-dim uppercase">{context}</div>}
      {/* the column is deep in either orientation, so a long track grows into it rather than
          scrolling past on one line */}
      <FitTitle
        text={title}
        max={small ? 28 : 30}
        lines={3}
        className="font-display leading-[1.2] font-semibold tracking-display text-off-white"
      />
      <div className="mt-1.5 flex min-w-0 items-center gap-2">
        {explicit && <Explicit />}
        <Roll text={artist} wrap lines={2} className="min-w-0 text-title text-soft" />
      </div>
    </div>
  );

  const bar = (
    <Seek
      style={seekStyle}
      rotate={rotate}
      dot={dot}
      progress={progress}
      playing={playing && motion}
      tint={tint}
      tint2={tint2}
      onSeek={onSeek}
    />
  );

  const times = (
    <div className="flex justify-between font-mono text-hint tabular-nums text-dim">
      <span>{clock(elapsed)}</span>
      <span>{duration ? (remaining ? `-${clock(duration - elapsed)}` : clock(duration)) : '--:--'}</span>
    </div>
  );

  const transport = !showTransport ? null : (
    <div className={`flex shrink-0 items-center justify-center ${small ? 'gap-12' : 'gap-10'}`}>
      <Ghost label="previous" onClick={onPrev}>
        <Skip className={small ? 'h-9 w-9 -scale-x-100' : 'h-8 w-8 -scale-x-100'} />
      </Ghost>
      <Ghost label={playing ? 'pause' : 'play'} tint={accent?.fill} onClick={onToggle}>
        <span key={playing ? 'pause' : 'play'} className="grid animate-swap place-items-center">
          {playing ? (
            <Pause className={small ? 'h-10 w-10' : 'h-9 w-9'} />
          ) : (
            <Play className={small ? 'h-10 w-10' : 'h-9 w-9'} />
          )}
        </span>
      </Ghost>
      <Ghost label="next" onClick={onNext}>
        <Skip className={small ? 'h-9 w-9' : 'h-8 w-8'} />
      </Ghost>
    </div>
  );

  const volumeRow = !showVolume ? null : (
    <div className="flex shrink-0 items-center gap-2.5">
      <Speaker className="h-4 w-4 shrink-0 text-dim" muted={volume?.muted === true} />
      <div className="min-w-0 flex-1">
        <VolumeBar level={level} rotate={rotate} tint={tint} onPick={onVolume} />
      </div>
      <Speaker className="h-5 w-5 shrink-0 text-dim" />
    </div>
  );

  // the track and the controls on a panel of their own rather than straight over the artwork
  const wrap = (inner: ReactNode) =>
    panel ? (
      <div
        className="flex min-h-0 flex-1 flex-col rounded-2xl px-5 py-4 ring-1 ring-white/10 backdrop-blur-md"
        style={{
          background: accent
            ? `linear-gradient(155deg, color-mix(in oklab, ${accent.fill} 18%, rgba(10,12,14,0.72)), rgba(10,12,14,0.72) 78%)`
            : 'rgba(10,12,14,0.72)',
        }}>
        {inner}
      </div>
    ) : (
      <>{inner}</>
    );

  const rest = (
    <>
      {clockRow}
      {titles}
      {/* the times sit either side of the bar upright, where the column is too tall to stack them */}
      <div className="flex shrink-0 items-center gap-2.5 font-mono text-hint tabular-nums text-dim">
        <span className="w-11 shrink-0">{clock(elapsed)}</span>
        <div className="min-w-0 flex-1">{bar}</div>
        <span className="w-11 shrink-0 text-right">
          {duration ? (remaining ? `-${clock(duration - elapsed)}` : clock(duration)) : '--:--'}
        </span>
      </div>
      {transport}
      {volumeRow}
    </>
  );

  if (upright)
    return (
      <div className={`relative flex h-full w-full flex-col ${edge ? 'p-0' : 'p-7'}`}>
        {cover}
        <div {...panelTap} className={`flex min-h-0 flex-1 flex-col ${edge ? 'p-7' : 'pt-4'}`}>
          {wrap(<div className="flex min-h-0 flex-1 flex-col justify-between gap-4">{rest}</div>)}
        </div>
      </div>
    );

  return (
    // one surface: no panel of its own, so the blurred artwork behind runs the whole screen and the
    // content sits straight on it. inset-0 also keeps the box definite, which the cover's aspect
    // ratio needs or a content-sized track grows to fit it
    <div className={`absolute inset-0 flex items-stretch overflow-hidden ${edge ? 'gap-0 p-0' : 'gap-7 p-7'}`}>
      {cover}
      <div {...panelTap} className={`flex min-w-0 flex-1 flex-col ${edge ? 'p-7' : ''}`}>
        {wrap(
          <div className="flex min-h-0 flex-1 flex-col gap-5">
            {/* the track takes the space above; the controls hold the bottom edge whatever is left */}
            <div className="flex min-h-0 flex-1 flex-col justify-between gap-4 py-1">
              {clockRow}
              {titles}
              <div className="shrink-0">
                {bar}
                <div className="mt-2">{times}</div>
              </div>
            </div>
            {transport}
            {volumeRow}
          </div>,
        )}
      </div>
    </div>
  );
}

// the same drag as the seek rail, against the daemon's volume rather than the track position
function VolumeBar({
  level,
  rotate,
  tint,
  onPick,
}: {
  level: number;
  rotate: Prefs['rotate'];
  tint: string;
  onPick: (level: number) => void;
}) {
  const pick = (e: PointerEvent<HTMLDivElement>) => onPick(alongBar(e, rotate));
  return (
    <div
      data-no-swipe
      className="group -my-3 flex h-6 w-full cursor-pointer items-center py-3"
      onPointerDown={pick}
      onPointerMove={e => e.buttons === 1 && pick(e)}>
      <div className="relative h-[5px] w-full rounded-full bg-white/18">
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-150"
          style={{ width: `${Math.round(Math.min(1, Math.max(0, level)) * 100)}%`, backgroundColor: tint }}
        />
      </div>
    </div>
  );
}

function wavePath(from: number, to: number, mid: number) {
  if (to <= from) return '';
  let d = '';
  for (let x = from; x <= to; x += 2) {
    const y = (mid - Math.sin((x / WAVE_LENGTH) * Math.PI * 2) * WAVE_AMPLITUDE).toFixed(2);
    d += `${d ? ' L' : 'M'} ${x.toFixed(1)} ${y}`;
  }
  return d;
}

function Wave({
  rotate,
  dot,
  progress,
  playing,
  tint,
  tint2,
  onSeek,
}: {
  rotate: Prefs['rotate'];
  dot: boolean;
  progress: number;
  playing: boolean;
  tint: string;
  tint2: string;
  onSeek: (ratio: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  // the settings preview draws a wave too, so the clip and gradient need ids of their own
  const id = useId();

  useEffect(() => {
    if (!box.current) return;
    const measure = () => box.current && setWidth(box.current.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const height = 22;
  const mid = height / 2;
  const played = Math.max(0, Math.min(width, width * progress));
  const pick = (e: PointerEvent<HTMLDivElement>) => onSeek(alongBar(e, rotate));

  return (
    <div
      ref={box}
      data-no-swipe
      className="-my-3 flex h-11 w-full min-w-0 flex-1 cursor-pointer items-center py-3"
      onPointerDown={pick}
      onPointerMove={e => e.buttons === 1 && pick(e)}>
      <svg width="100%" height={height} viewBox={`0 0 ${Math.max(1, width)} ${height}`} className="overflow-visible">
        <path
          d={`M ${played} ${mid} L ${width} ${mid}`}
          stroke="rgba(255,255,255,0.32)"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
        <defs>
          {/* the wave is drawn long and clipped back to the playhead, so travel never spills past it */}
          <clipPath id={`${id}p`}>
            <rect x="0" y="0" width={Math.max(0, played)} height={height} />
          </clipPath>
          <linearGradient id={`${id}t`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={Math.max(1, width)} y2="0">
            <stop offset="0%" stopColor={tint} />
            <stop offset="100%" stopColor={tint2} />
          </linearGradient>
        </defs>
        <g clipPath={`url(#${id}p)`}>
          <path
            className="wave-travel"
            style={{
              ['--wave-step' as string]: `${WAVE_LENGTH}px`,
              animationPlayState: playing ? 'running' : 'paused',
            }}
            d={wavePath(-WAVE_LENGTH, played + WAVE_LENGTH, mid)}
            stroke={`url(#${id}t)`}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
        {dot && <rect x={played - 1.5} y={mid - 9} width="3" height="18" rx="1.5" fill={tint2} />}
      </svg>
    </div>
  );
}

function Seek({
  style,
  rotate,
  dot,
  progress,
  playing,
  tint,
  tint2,
  onSeek,
}: {
  style: SeekKind;
  rotate: Prefs['rotate'];
  dot: boolean;
  progress: number;
  playing: boolean;
  tint: string;
  tint2: string;
  onSeek: (ratio: number) => void;
}) {
  if (style === 'wave') {
    return <Wave rotate={rotate} dot={dot} progress={progress} playing={playing} tint={tint} tint2={tint2} onSeek={onSeek} />;
  }
  if (style === 'bar') {
    return <Rail rotate={rotate} dot={dot} progress={progress} playing={playing} tint={tint} tint2={tint2} onSeek={onSeek} />;
  }
  const Look = { cells: Cells, dots: Dots, glow: Glow, hand: Hand, pill: Pill, ruler: Ruler, pulse: Pulse, stripes: Stripes }[style];
  const pick = (e: PointerEvent<HTMLDivElement>) => onSeek(alongBar(e, rotate));
  // the drawings only draw; this is what makes them draggable, with room above and below for a finger
  return (
    <div
      data-no-swipe
      className="-my-3 flex h-11 w-full min-w-0 flex-1 cursor-pointer items-center py-3"
      onPointerDown={pick}
      onPointerMove={e => e.buttons === 1 && pick(e)}>
      <Look progress={progress} playing={playing} dot={dot} tint={tint} tint2={tint2} />
    </div>
  );
}

const JUSTIFY: Record<'left' | 'center' | 'right', string> = {
  left: 'justify-start',
  center: 'justify-center',
  right: 'justify-end',
};

// the colon is its own element so it can blink without the digits reflowing
function ClockView({
  parts,
  size,
  className,
  color,
}: {
  parts: ClockParts | null;
  size: number;
  className?: string;
  color?: string;
}) {
  if (!parts) return null;
  const colon = (
    <span className="transition-opacity duration-150" style={{ opacity: parts.colon ? 1 : 0.2 }}>
      :
    </span>
  );
  return (
    <span
      className={`shrink-0 font-mono tabular-nums transition-colors duration-500 ${className ?? ''}`}
      style={{ fontSize: `${size}px`, color }}>
      {parts.hour}
      {colon}
      {parts.minute}
      {parts.second !== null && (
        <>
          {colon}
          {parts.second}
        </>
      )}
      {parts.dayPeriod && <span className="ml-1.5">{parts.dayPeriod}</span>}
    </span>
  );
}

function Backdrop({
  url,
  intensity,
  drift,
  blur,
}: {
  url: string | null;
  intensity: number;
  drift: number;
  blur: number;
}) {
  // 60 lands on the 72px the backdrop always used, so the default look is unchanged
  const blurPx = Math.round((Math.min(100, Math.max(0, blur)) / 100) * 120);
  const level = Math.min(1, Math.max(0, intensity / 100));
  // travel has to stay inside the overhang the zoom creates, or the pan would drag an edge into frame
  const d = Math.min(1, Math.max(0, drift / 100));
  const driftVars = {
    '--drift-scale': (1.5 + 0.6 * d).toFixed(3),
    '--drift-x': `${-(1 + 9 * d).toFixed(2)}%`,
    '--drift-y': `${(0.6 + 5 * d).toFixed(2)}%`,
    '--drift-duration': `${Math.round(40 - 22 * d)}s`,
  } as CSSProperties;
  // the scrims were fixed, so raising the image opacity alone did almost nothing; they have to yield as it rises
  const scrim = (alpha: number) => `rgba(6, 8, 9, ${(alpha * (1 - 0.62 * level)).toFixed(3)})`;

  // the outgoing art stays underneath while the incoming one fades over it, so a track change is a
  // dissolve rather than a cut back to bare screen and up again
  const [shown, setShown] = useState(url);
  const [under, setUnder] = useState<string | null>(null);
  useEffect(() => {
    if (url === shown) return;
    setUnder(shown);
    setShown(url);
    const t = setTimeout(() => setUnder(null), BACKDROP_FADE_MS);
    return () => clearTimeout(t);
  }, [url, shown]);

  // tailwind's scale utility sets the separate scale property, which would compound with the
  // keyframes' own transform, so the zoom is owned by one of them and never both
  const art = (src: string) => (
    <img
      src={src}
      alt=""
      style={{
        opacity: level,
        filter: `blur(${blurPx}px) saturate(1.6)`,
        transform: d > 0 ? undefined : 'scale(1.5)',
        ...(d > 0 ? driftVars : {}),
      }}
      className={`absolute inset-0 h-full w-full object-cover ${d > 0 ? 'drift' : ''}`}
    />
  );

  return (
    <div className="pointer-events-none absolute inset-0">
      {level > 0 && under && art(under)}
      {level > 0 && shown && (
        <div key={shown} className="backdrop-in absolute inset-0">
          {art(shown)}
        </div>
      )}
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(to right, ${scrim(0.62)}, ${scrim(0.58)}, ${scrim(0.86)})` }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(to top, ${scrim(0.72)}, rgba(6, 8, 9, 0), ${scrim(0.45)})` }}
      />
      <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 140px 60px ${scrim(1)}` }} />
    </div>
  );
}

// pointer anywhere on the strip seeks, and the hit area is taller than the visible rail
function Rail({
  rotate,
  dot,
  progress,
  playing,
  tint,
  tint2,
  onSeek,
}: {
  rotate: Prefs['rotate'];
  dot: boolean;
  progress: number;
  playing: boolean;
  tint: string;
  tint2: string;
  onSeek: (ratio: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // the gradient spans the whole track, so its colours do not slide as the played length grows
  useEffect(() => {
    if (!track.current) return;
    const measure = () => track.current && setWidth(track.current.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track.current);
    return () => observer.disconnect();
  }, []);
  const pick = (e: PointerEvent<HTMLDivElement>) => onSeek(alongBar(e, rotate));
  return (
    <div
      data-no-swipe
      className="group -my-3 flex h-6 w-full cursor-pointer items-center py-3"
      onPointerDown={pick}
      onPointerMove={e => e.buttons === 1 && pick(e)}>
      <div ref={track} className="relative h-[3px] w-full rounded-full bg-white/18">
        <div
          className="absolute inset-y-0 left-0 overflow-hidden rounded-full"
          style={{ width: `${Math.min(100, progress * 100)}%` }}>
          <div
            className="absolute inset-y-0 left-0 transition-[background] duration-500"
            style={{
              width: width ? `${width}px` : '100%',
              background: `linear-gradient(90deg, ${tint}, ${tint2})`,
            }}
          />
          {playing && (
            <div className="absolute inset-y-0 w-1/3 animate-sheen bg-gradient-to-r from-transparent via-white/70 to-transparent" />
          )}
        </div>
        {dot && playing && (
          <div
            className="pointer-events-none absolute top-1/2 h-3 w-3 animate-halo rounded-full bg-off-white"
            style={{ left: `${Math.min(100, progress * 100)}%`, backgroundColor: tint2 }}
          />
        )}
        {dot && (
          <div
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-off-white shadow transition-colors duration-500"
            style={{ left: `${Math.min(100, progress * 100)}%`, backgroundColor: tint2 }}
          />
        )}
      </div>
    </div>
  );
}

function Ghost({
  label,
  tint,
  onClick,
  children,
}: {
  label: string;
  tint?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  // remounting on the tap counter is what replays the keyframes on every press
  const [tap, bump] = useState(0);
  return (
    <button
      aria-label={label}
      onPointerDown={() => bump(n => n + 1)}
      onClick={onClick}
      // the padding is the only hit area a bare glyph has, and the negative margin keeps it off the layout
      style={tint ? { color: tint } : undefined}
      className="-m-3 shrink-0 p-3 text-off-white transition-[transform,color] duration-300 ease-spring active:scale-90">
      <span key={tap} className="grid animate-tap place-items-center">
        {children}
      </span>
    </button>
  );
}

// a bubble machine for music notes. every note is one element with two css animations on it, a rise
// and a sway at a different period, so nothing here costs a frame of javascript. the seeded values
// are generated once and never change, or a re-render would restart every note mid-flight.
const NOTE_GLYPHS = ['\u266a', '\u266b', '\u266c', '\u2669'];

const NOTES = Array.from({ length: 14 }, (_, i) => {
  // a fixed spread rather than Math.random at render: same layout every mount, no clustering
  const t = (i * 0.6180339887) % 1;
  return {
    left: 4 + t * 92,
    glyph: NOTE_GLYPHS[i % NOTE_GLYPHS.length],
    size: 15 + ((i * 7) % 5) * 5,
    life: 8.5 + ((i * 5) % 7) * 0.9,
    delay: (i * 11) % 9,
    sway: 10 + ((i * 3) % 5) * 6,
    tilt: 8 + ((i * 5) % 4) * 5,
    period: 2.1 + ((i * 4) % 5) * 0.45,
    peak: 0.34 + ((i * 3) % 4) * 0.08,
    mix: ((i * 2) % 5) / 4,
  };
});

// over the car stereo the notes are pixel art in the display's own colour, and they sway without
// tilting, since a turned grid of dots stops reading as one
function Notes({
  accent,
  playing,
  pixel,
  rainbow,
}: {
  accent: Accent | null;
  playing: boolean;
  pixel: string | null;
  rainbow: boolean;
}) {
  const from = accent?.fill ?? '#efefef';
  const to = accent?.fill2 ?? accent?.soft ?? '#cfd6de';
  return (
    <div className={`pointer-events-none absolute inset-0 z-[1] overflow-hidden ${rainbow ? 'rainbow' : ''}`}>
      {NOTES.map((n, i) => (
        <span
          key={i}
          className="note-rise absolute block will-change-transform"
          style={{
            left: `${n.left}%`,
            bottom: '-12%',
            ['--note-life' as string]: `${n.life}s`,
            ['--note-delay' as string]: `${n.delay}s`,
            ['--note-peak' as string]: `${n.peak}`,
            animationPlayState: playing ? 'running' : 'paused',
          }}>
          <span
            className="note-sway block will-change-transform"
            style={{
              ['--note-sway' as string]: `${n.sway}px`,
              ['--note-tilt' as string]: pixel ? '0deg' : `${n.tilt}deg`,
              ['--note-period' as string]: `${n.period}s`,
              ['--note-delay' as string]: `${n.delay}s`,
              animationPlayState: playing ? 'running' : 'paused',
              fontSize: `${n.size}px`,
              lineHeight: 1,
              // each note lands somewhere between the two accent tones, so no two are the same shade
              color: `color-mix(in oklab, ${from} ${Math.round(n.mix * 100)}%, ${to})`,
            }}>
            {pixel ? <PixelNote kind={i} size={n.size} color={pixel} /> : n.glyph}
          </span>
        </span>
      ))}
    </div>
  );
}

// with the on-screen buttons off, the presets are the only way to work the player, so a marker sits
// against the edge at each button's own position rather than floating in the middle of the layout.
//
// the presets run across the top of the device, evenly spread. the stage turns the whole ui to suit
// how the device is mounted, so that edge lands somewhere different in layout space each time, and
// the run of buttons can end up mirrored along it. rotate(90) maps layout +x to screen down, so the
// screen's top edge is the layout's left, and screen-left is the layout's bottom: hence the flips.
// four presets, evenly spread across the width of the screen with a matching margin at each end.
// the fourth sits just inside the screen's right edge; the settings button past it is over the dial,
// off the glass entirely, so there is nowhere on screen to point at it
const PRESET_AT = [12.5, 37.5, 62.5, 87.5];
// how long the glyphs stay up after a track changes before they fade back to just the bumps
const PRESET_ICON_MS = 4200;

const PRESET_EDGE: Record<number, { edge: 'top' | 'bottom' | 'left' | 'right'; mirror: boolean }> = {
  0: { edge: 'top', mirror: false },
  90: { edge: 'left', mirror: true },
  180: { edge: 'bottom', mirror: true },
  270: { edge: 'right', mirror: false },
};

function PresetHint({
  playing,
  rotate,
  accent,
  neutral,
  cue,
}: {
  playing: boolean;
  rotate: Prefs['rotate'];
  accent: Accent | null;
  // the album's colour is already drawn along an edge in some styles, so the bump takes plain white
  neutral: boolean;
  cue: string;
}) {
  // the glyphs are there to teach the mapping, not to sit on the artwork forever. they show
  // themselves on every new track and then fade, leaving the bumps to mark where the buttons are
  const [showIcons, setShowIcons] = useState(true);
  useEffect(() => {
    setShowIcons(true);
    const t = setTimeout(() => setShowIcons(false), PRESET_ICON_MS);
    return () => clearTimeout(t);
  }, [cue]);
  const { edge, mirror } = PRESET_EDGE[rotate];
  const vertical = edge === 'left' || edge === 'right';
  // one soft band along the whole edge rather than a chip behind each glyph: four dark discs read as
  // stuck on top of the player, a single fade reads as part of the edge they are pointing at
  const scrim = { top: 'bg-gradient-to-b', bottom: 'bg-gradient-to-t', left: 'bg-gradient-to-r', right: 'bg-gradient-to-l' }[edge];
  const icons = [
    <Skip key="p" className="h-4 w-4 -scale-x-100" />,
    playing ? <Pause key="t" className="h-4 w-4" /> : <Play key="t" className="h-4 w-4" />,
    <Skip key="n" className="h-4 w-4" />,
    <Turn key="r" className="h-4 w-4" />,
  ];
  return (
    <div key={rotate} className="preset-settle pointer-events-none absolute inset-0 z-[5]">
      <div
        className={`absolute ${scrim} from-black/55 via-black/20 to-transparent ${
          vertical ? 'inset-y-0 w-16' : 'inset-x-0 h-16'
        }`}
        style={{ [edge]: 0 }}
      />
      {PRESET_AT.map((at, i) => {
        const along = `${mirror ? 100 - at : at}%`;
        return (
          <div
            key={i}
            className={`absolute flex items-center gap-1.5 ${
              vertical ? '-translate-y-1/2 flex-row' : '-translate-x-1/2 flex-col'
            } ${edge === 'bottom' ? 'flex-col-reverse' : ''} ${edge === 'right' ? 'flex-row-reverse' : ''}`}
            style={{
              [vertical ? 'top' : 'left']: along,
              [edge]: 0,
            }}>
            {/* the bump takes the album's colour, so the marker belongs to the player it sits over */}
            {/* once the glyphs have gone the bump is the whole marker, so it thins out and dims
                rather than staying as loud as it was while it had a label to introduce */}
            <span
              className={`shrink-0 transition-opacity duration-700 ${
                showIcons ? 'opacity-80' : 'opacity-40'
              } ${
                vertical
                  ? `h-[61px] rounded-r-full ${showIcons ? 'w-[2px]' : 'w-px'}`
                  : `w-[61px] rounded-b-full ${showIcons ? 'h-[2px]' : 'h-px'}`
              } ${edge === 'bottom' ? 'rounded-t-full rounded-b-none' : ''} ${
                edge === 'right' ? 'rounded-l-full rounded-r-none' : ''
              }`}
              style={{ backgroundColor: neutral ? 'rgba(244,244,244,0.9)' : (accent?.soft ?? 'rgba(239,239,239,0.7)') }}
            />
            {/* the stage turns the interface; these describe hardware, so they turn back and stay
                square to the device however the player around them is laid out */}
            <span
              className={`text-off-white/65 transition-opacity duration-700 ${showIcons ? 'opacity-100' : 'opacity-0'}`}
              style={{ transform: `rotate(${-rotate}deg)` }}>
              {icons[i]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// the presets already do previous, play and next, which is worth saying once rather than leaving
// someone to find the setting
function Tip({
  tint,
  again,
  onAgain,
  onHide,
  onKeep,
}: {
  tint: string;
  again: boolean;
  onAgain: (v: boolean) => void;
  onHide: () => void;
  onKeep: () => void;
}) {
  return (
    <div className="absolute inset-0 z-20 grid place-items-center bg-screen/80 px-16 backdrop-blur-sm">
      <div className="w-full max-w-[30rem] rounded-3xl bg-screen p-6 ring-1 ring-white/12 shadow-2xl">
        <div className="font-display text-title font-semibold text-off-white">Use the buttons on the device?</div>
        <p className="mt-2 text-body text-soft">
          The four presets already do previous, play and next. Hiding the on-screen ones gives the
          artwork the room, and a small marker shows which preset does what.
        </p>

        <button
          onClick={() => onAgain(!again)}
          className="mt-4 flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left"
          role="checkbox"
          aria-checked={!again}>
          <span
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md ring-1 ring-white/25"
            style={{ backgroundColor: again ? 'transparent' : tint }}>
            {!again && <Tick className="h-3.5 w-3.5 text-screen" />}
          </span>
          <span className="text-body text-soft">Don’t show this again</span>
        </button>

        <div className="mt-5 flex justify-end gap-3">
          <button
            onClick={onKeep}
            className="rounded-full bg-white/10 px-5 py-2.5 text-row font-medium text-near transition active:scale-[0.97]">
            Keep them
          </button>
          <button
            onClick={onHide}
            className="rounded-full px-5 py-2.5 text-row font-medium transition active:scale-[0.97]"
            style={{ backgroundColor: tint, color: '#060809' }}>
            Hide them
          </button>
        </div>
      </div>
    </div>
  );
}

function Tick({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 12.5 5 5L19 7" />
    </svg>
  );
}

// the words, with the line being sung held on the middle of the screen and the rest falling away
// above and below it. the column moves rather than the lines, which is one transform for the lot
const LYRIC_LINE_PX = 58;

// the ends are masked rather than covered. laying a dark gradient over the screen dims the artwork
// along with the words; masking takes the words themselves to nothing and leaves what is behind them
// alone. the stops are eased for the same reason a fade was: a straight ramp shows its own edge.
const MASK_STOPS = [
  [0, 0],
  [7, 0.07],
  [13, 0.2],
  [19, 0.4],
  [25, 0.63],
  [31, 0.84],
  [38, 0.96],
  [45, 1],
] as const;
const LYRIC_MASK = `linear-gradient(to bottom, ${[
  ...MASK_STOPS.map(([at, a]) => `rgba(0, 0, 0, ${a}) ${at}%`),
  ...[...MASK_STOPS].reverse().map(([at, a]) => `rgba(0, 0, 0, ${a}) ${100 - at}%`),
].join(', ')})`;

function Lyrics({
  lyrics,
  elapsed,
  duration,
  artUrl,
  title,
  artist,
  accent,
  motion,
  upright,
  offset,
  words,
  onWords,
  size,
  onSize,
  corner,
  playing,
  showTransport,
  onToggle,
  onPrev,
  onNext,
  onSeekMs,
}: {
  lyrics: ReturnType<typeof useLyrics>;
  elapsed: number;
  duration: number;
  artUrl: string | null;
  title: string;
  artist: string;
  accent: Accent | null;
  motion: boolean;
  upright: boolean;
  offset: number;
  words: boolean;
  onWords: () => void;
  size: number;
  onSize: (step: number) => void;
  corner: Prefs['lyricsInfo'];
  playing: boolean;
  showTransport: boolean;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeekMs: (ms: number) => void;
}) {
  const tint = accent?.fill ?? '#efefef';
  const fill = useRef({ at: -1, started: 0 });
  const zoom = size / 100;
  const linePx = Math.round(LYRIC_LINE_PX * zoom);
  // there is only something to hide when the phone actually gave us words
  const has = lyrics.state === 'timed' || lyrics.state === 'plain';
  const right = corner === 'tr' || corner === 'br';
  const bottom = corner === 'bl' || corner === 'br';
  // a bottom corner clears the transport row that now runs along that edge
  const edge = `${bottom ? 'bottom-20' : 'top-5'} ${right ? 'right-6' : 'left-6'}`;

  const done = Math.min(1, Math.max(0, duration > 0 ? elapsed / duration : 0));
  // the screen's own top edge is the progress bar: nothing is drawn for it to live in
  const edgeBar = (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[4] h-[2px] bg-white/10">
      <div
        className="h-full transition-[width] duration-300 ease-linear"
        style={{ width: `${done * 100}%`, backgroundColor: tint, opacity: playing ? 1 : 0.55 }}
      />
    </div>
  );

  const chrome = (
    <>
      {edgeBar}
      {/* on the right the artwork leads and the track reads back towards it, so the pair stays
          anchored to its own corner rather than pointing out of the screen. a corner along the
          bottom sits above the transport rather than under it */}
      <div className={`pointer-events-none absolute z-[3] flex max-w-[38%] items-center gap-3 ${edge} ${right ? 'flex-row-reverse' : ''}`}>
        {artUrl ? (
          <img src={artUrl} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover shadow-lg ring-1 ring-white/15" />
        ) : (
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-white/8 ring-1 ring-white/15">
            <Disc className="h-6 w-6 text-off-white/30" />
          </div>
        )}
        <div className={`min-w-0 ${right ? 'text-right' : ''}`}>
          <div className="line-clamp-2 text-row-lg leading-tight font-semibold text-off-white">{title}</div>
          <div className="truncate text-hint text-soft">{artist}</div>
        </div>
      </div>

      {/* the time reads under the line that draws it, on the same band as the track */}
      <div className="pointer-events-none absolute top-5 left-1/2 z-[3] flex h-14 -translate-x-1/2 items-center font-mono text-hint tabular-nums text-off-white/80">
        {clock(elapsed)}
        <span className="text-off-white/40"> / {duration ? clock(duration) : '--:--'}</span>
      </div>

      {has && words && (
        <div className="absolute top-1/2 left-2 z-[4] flex -translate-y-1/2 flex-col items-center gap-2">
          {([1, -1] as const).map(step => (
            <button
              key={step}
              aria-label={step > 0 ? 'larger words' : 'smaller words'}
              onClick={() => onSize(step * 10)}
              disabled={step > 0 ? size >= LYRIC_SIZE_MAX : size <= LYRIC_SIZE_MIN}
              className="grid h-12 w-12 place-items-center rounded-full text-[1.4rem] leading-none transition active:scale-90 disabled:opacity-20"
              style={{ color: tint }}>
              {step > 0 ? '+' : '\u2212'}
            </button>
          ))}
        </div>
      )}

      {has && (
        <button
          aria-label={words ? 'hide the words' : 'show the words'}
          onClick={onWords}
          style={{ color: words ? tint : undefined }}
          className={`absolute top-5 z-[3] grid h-14 place-items-center px-3 transition-[transform,color,opacity] duration-300 ease-spring active:scale-90 ${
            corner === 'tr' ? 'left-3' : 'right-3'
          } ${words ? '' : 'text-off-white/50'}`}>
          <Words className="h-6 w-6" off={!words} />
        </button>
      )}

      {showTransport && (
        <>
          {/* the transport reads as one row along the bottom: the skips at the ends of it and play
              in the middle, which is where a thumb lands */}
          <button
            aria-label={playing ? 'pause' : 'play'}
            onClick={onToggle}
            style={{ color: tint }}
            className="absolute bottom-3 left-1/2 z-[3] -translate-x-1/2 p-3 transition-[transform,color] duration-300 ease-spring active:scale-90">
            <span key={playing ? 'pause' : 'play'} className="grid animate-swap place-items-center">
              {playing ? <Pause className="h-9 w-9" /> : <Play className="h-9 w-9" />}
            </span>
          </button>

          <button
            aria-label="previous"
            onClick={onPrev}
            style={{ color: tint }}
            className="absolute bottom-6 left-6 z-[3] -m-3 p-3 transition-[transform,color] duration-300 ease-spring active:scale-90">
            <Skip className="h-9 w-9 -scale-x-100" />
          </button>
          <button
            aria-label="next"
            onClick={onNext}
            style={{ color: tint }}
            className="absolute right-6 bottom-6 z-[3] -m-3 p-3 transition-[transform,color] duration-300 ease-spring active:scale-90">
            <Skip className="h-9 w-9" />
          </button>
        </>
      )}
    </>
  );

  if (words && lyrics.state === 'timed') {
    const at = activeIndex(lyrics.lines, elapsed);
    const from = lyrics.lines[at]?.startMs ?? 0;
    const to = lyrics.lines[at + 1]?.startMs ?? (duration || from + 4000);
    const lineMs = Math.max(300, to - from);
    // the fill runs as one animation over what is left of the line rather than a step per tick, so
    // it moves evenly and arrives at the end of the line as the next one takes over. the point it
    // starts from is taken once, when the line becomes the sung one, and held for the rest of it
    if (fill.current.at !== at || elapsed < fill.current.started) fill.current = { at, started: elapsed };
    const into = Math.min(lineMs, Math.max(0, fill.current.started - from));
    const sung = Math.min(1, Math.max(0, (elapsed - from) / lineMs));
    // the line the column is parked on, which is the sung one unless the wheel has moved away
    const shown = Math.min(lyrics.lines.length - 1, Math.max(0, at + offset));
    return (
      <div className="absolute inset-0 overflow-hidden">
        {/* the mask goes on the words alone, not on this box, or it would take the corners with it */}
        <div className="absolute inset-0" style={{ maskImage: LYRIC_MASK, WebkitMaskImage: LYRIC_MASK }}>
        <div
          className={`absolute inset-x-0 top-1/2 ${motion ? 'lyric-scroll' : ''}`}
          style={{ transform: `translate3d(0, ${-(shown + 0.5) * linePx}px, 0)` }}>
          {lyrics.lines.map((line, i) => {
            const away = Math.abs(i - at);
            return (
              <button
                key={i}
                onClick={() => onSeekMs(line.startMs)}
                aria-label={`play from ${line.text}`}
                className={`mx-auto flex w-[84%] cursor-pointer items-center justify-center px-6 text-center ${
                  motion ? 'lyric-line' : ''
                }`}
                style={{
                  height: linePx,
                  color: i === at ? tint : '#ffffff',
                  // a line steps down in weight as it gets further from the one being sung: full,
                  // then middling, then faint, and a clear step down in size with each
                  opacity: [1, 0.6, 0.38, 0.22][Math.min(3, away)],
                  transform: `scale(${[1, 0.78, 0.68, 0.62][Math.min(3, away)]})`,
                }}>
                <span
                  className="relative inline-block align-middle font-display leading-tight font-semibold tracking-display whitespace-nowrap"
                  style={{
                    // a long line is set smaller rather than cut off: nothing here is ever truncated
                    fontSize: `${(upright ? 1.5 : 1.75) * fitted(line.text.length) * zoom}rem`,
                    ...(i === at ? { color: 'rgba(255,255,255,0.6)' } : null),
                  }}>
                  {line.text || '\u00b7 \u00b7 \u00b7'}
                  {/* the sung part is a second copy of the line, clipped to how far into it the song
                      is. a width transition slides between the phone's ticks rather than stepping */}
                  {i === at && (
                    <span
                      key={at}
                      aria-hidden
                      className="pointer-events-none absolute inset-0 overflow-hidden whitespace-nowrap"
                      style={
                        {
                          color: tint,
                          width: motion ? undefined : `${sung * 100}%`,
                          animation: motion ? `lyric-fill ${lineMs - into}ms linear forwards` : undefined,
                          '--fill-from': `${(into / lineMs) * 100}%`,
                        } as CSSProperties
                      }>
                      {line.text || '\u00b7 \u00b7 \u00b7'}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        </div>

        {chrome}
      </div>
    );
  }

  if (words && lyrics.state === 'plain')
    return (
      <div className="absolute inset-0">
        <div
          data-lyric-page
          className="absolute inset-0 overflow-y-auto overscroll-contain px-24 py-24 [scrollbar-width:none]">
          <div className="whitespace-pre-line text-center font-display text-title leading-relaxed text-soft">
            {lyrics.text}
          </div>
        </div>
        {chrome}
      </div>
    );

  // with no words on screen there is nothing for the corners to keep clear of, so the track comes
  // to the middle and brings the transport with it
  return (
    <div className="absolute inset-0 grid place-items-center px-16 text-center">
      {edgeBar}
      <div className="flex flex-col items-center gap-4">
        {artUrl ? (
          <img src={artUrl} alt="" className="h-36 w-36 rounded-2xl object-cover shadow-2xl ring-1 ring-white/12" />
        ) : (
          <div className="grid h-36 w-36 place-items-center rounded-2xl bg-white/6 ring-1 ring-white/12">
            <Disc className="h-12 w-12 text-off-white/25" />
          </div>
        )}
        <div className="flex flex-col items-center gap-1">
          <Roll
            text={title}
            wrap
            lines={2}
            className="font-display text-[1.875rem] leading-tight font-semibold tracking-display text-off-white"
          />
          <div className="text-title text-soft">{artist}</div>
        </div>
        <div className="text-hint text-dim">
          {lyrics.state === 'loading'
            ? 'looking for the words'
            : has
              ? 'words hidden'
              : 'no lyrics for this track'}
        </div>
        {showTransport && (
          <div className="mt-1 flex items-center gap-10">
            <button
              aria-label="previous"
              onClick={onPrev}
              style={{ color: tint }}
              className="-m-3 p-3 transition-[transform,color] duration-300 ease-spring active:scale-90">
              <Skip className="h-8 w-8 -scale-x-100" />
            </button>
            <button
              aria-label={playing ? 'pause' : 'play'}
              onClick={onToggle}
              className="grid h-16 w-16 place-items-center rounded-[22px] bg-off-white text-screen shadow-2xl transition-[transform,background-color,color] duration-300 ease-spring active:scale-90"
              style={accent ? { backgroundColor: accent.fill, color: accent.ink } : undefined}>
              <span key={playing ? 'pause' : 'play'} className="grid animate-swap place-items-center">
                {playing ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7" />}
              </span>
            </button>
            <button
              aria-label="next"
              onClick={onNext}
              style={{ color: tint }}
              className="-m-3 p-3 transition-[transform,color] duration-300 ease-spring active:scale-90">
              <Skip className="h-8 w-8" />
            </button>
          </div>
        )}
      </div>
      {has && (
        <button
          aria-label="show the words"
          onClick={onWords}
          className={`absolute top-5 z-[3] grid h-14 place-items-center px-3 text-off-white/50 transition-[transform,color] duration-300 ease-spring active:scale-90 ${
            corner === 'tr' ? 'left-3' : 'right-3'
          }`}>
          <Words className="h-6 w-6" off />
        </button>
      )}
    </div>
  );
}

// a line is never cut short: past a certain length it is set smaller until it fits the screen
function fitted(length: number) {
  if (length > 74) return 0.56;
  if (length > 62) return 0.64;
  if (length > 50) return 0.74;
  if (length > 38) return 0.86;
  return 1;
}

// lines of text, struck through when the words are off
function Words({ className, off }: { className?: string; off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 6h16M4 11h11M4 16h14M4 21h8" />
      {off && <path d="M3 21 21 3" strokeWidth="2.2" />}
    </svg>
  );
}

// the rows the words roll through on the card, which is three of them tall
const DIAL_ROW_PX = 40;

// a jog wheel and a card: the track runs round the outside of a black disc with the cover as its
// label, and everything you read or press sits on a panel beside it in the album's colour
function Dial({
  lyrics,
  artUrl,
  title,
  artist,
  album,
  accent,
  playing,
  motion,
  upright,
  showTransport,
  progress,
  elapsed,
  duration,
  remaining,
  onToggle,
  onPrev,
  onNext,
  onSeekMs,
}: {
  lyrics: ReturnType<typeof useLyrics>;
  artUrl: string | null;
  title: string;
  artist: string;
  album: string | null;
  accent: Accent | null;
  playing: boolean;
  motion: boolean;
  upright: boolean;
  showTransport: boolean;
  progress: number;
  elapsed: number;
  duration: number;
  remaining: boolean;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeekMs: (ms: number) => void;
}) {
  const tint = accent?.fill ?? '#3b5bff';
  const hue = readHsl(tint);
  // the card is the album's colour taken down to something you can read white type on, rather than
  // the full-strength accent, which lights the whole right half of the screen
  const card = hue ? `hsl(${hue.h} ${Math.min(52, hue.s)}% 16%)` : '#14161c';
  const lip = hue ? `hsl(${hue.h} ${Math.min(52, hue.s)}% 26%)` : '#20242c';
  const deep = alpha(hue ? `hsl(${hue.h} 60% 6%)` : '#05070c', 80);
  const done = Math.min(1, Math.max(0, progress));
  const at = lyrics.state === 'timed' ? activeIndex(lyrics.lines, elapsed) : -1;

  return (
    <div className={`relative flex h-full w-full items-stretch gap-5 p-5 ${upright ? 'flex-col' : ''}`}>
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(120% 90% at 22% 8%, ${alpha(tint, 26)}, transparent 62%), radial-gradient(90% 70% at 88% 96%, ${alpha(
            accent?.fill2 ?? tint,
            20,
          )}, transparent 60%)`,
        }}
      />
      {/* the wheel */}
      <div className={`relative aspect-square shrink-0 self-center ${upright ? 'h-[46%]' : 'h-[88%]'}`}>
        <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full">
          <defs>
            <radialGradient id="dial-face" cx="42%" cy="34%" r="78%">
              <stop offset="0" stopColor="#2b2b2e" />
              <stop offset="0.55" stopColor="#161618" />
              <stop offset="1" stopColor="#0a0a0c" />
            </radialGradient>
          </defs>
          <circle cx="200" cy="200" r="186" fill="url(#dial-face)" />
          {/* the ring the track runs round, drawn from the top */}
          <circle cx="200" cy="200" r="186" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="13" />
          <path
            d="M 200 14 A 186 186 0 1 1 199.9 14"
            fill="none"
            stroke={tint}
            strokeWidth="13"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={`${done} 1`}
          />
          {/* the machined ticks inside it */}
          {Array.from({ length: 96 }, (_, i) => {
            const a = ((i * (360 / 96) - 90) * Math.PI) / 180;
            const long = i % 8 === 0;
            const r1 = long ? 146 : 154;
            return (
              <line
                key={i}
                x1={200 + r1 * Math.cos(a)}
                y1={200 + r1 * Math.sin(a)}
                x2={200 + 170 * Math.cos(a)}
                y2={200 + 170 * Math.sin(a)}
                stroke="#f6f7f9"
                strokeOpacity={long ? 0.75 : 0.3}
                strokeWidth={long ? 2.4 : 1.4}
              />
            );
          })}
          {[62, 84, 106, 128].map(r => (
            <circle key={r} cx="200" cy="200" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
          ))}
        </svg>

        {/* the cover, turning with the record it stands in for */}
        <div
          className={`absolute top-1/2 left-1/2 h-[26%] w-[26%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full ring-1 ring-white/15 ${
            motion ? 'animate-platter' : ''
          }`}
          style={{ animationDuration: '12s', animationPlayState: playing && motion ? 'running' : 'paused' }}>
          {artUrl ? (
            <img src={artUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center bg-white/8">
              <Disc className="h-6 w-6 text-off-white/40" />
            </div>
          )}
        </div>

        {/* ten seconds either way, which is what a wheel this size is for */}
        <button
          aria-label="back ten seconds"
          onClick={() => onSeekMs(elapsed - 10000)}
          className="absolute top-1/2 left-[16%] grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-off-white/75 transition active:scale-90">
          <Ten className="h-9 w-9" back />
        </button>
        <button
          aria-label="forward ten seconds"
          onClick={() => onSeekMs(elapsed + 10000)}
          className="absolute top-1/2 right-[16%] grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-off-white/75 transition active:scale-90">
          <Ten className="h-9 w-9" />
        </button>

        <div className="absolute inset-x-0 top-[67%] flex flex-col items-center gap-0.5">
          <span className="font-mono text-row tabular-nums text-off-white/85">{clock(elapsed)}</span>
          <span className="font-mono text-hint tabular-nums text-off-white/35">
            {duration ? (remaining ? `−${clock(duration - elapsed)}` : clock(duration)) : '--:--'}
          </span>
        </div>
      </div>

      {/* the card */}
      <div
        className="relative flex min-w-0 flex-1 flex-col justify-between gap-4 rounded-[26px] p-5"
        style={{
          color: '#f2f4f7',
          background: `linear-gradient(168deg, ${lip}, ${card} 46%)`,
          boxShadow: `0 22px 44px -16px ${deep}, 0 1px 0 ${alpha('#ffffff', 14)} inset, 0 -20px 34px -24px #000 inset`,
        }}>
        <div
          className="relative min-h-0 flex-1 overflow-hidden rounded-[18px] text-center"
          style={{
            // a well: darker than the card it is cut into, a shadow along its top lip and a
            // catch of light along the bottom one
            background: alpha('#000000', 26),
            boxShadow: `inset 0 12px 20px -12px #000, inset 0 1px 0 ${alpha('#000000', 45)}, inset 0 -1px 0 ${alpha(
              '#ffffff',
              12,
            )}`,
          }}>
          {lyrics.state === 'timed' ? (
            // the fade belongs to the window, not to the column: a mask on the column itself would
            // fade its own far ends, which are nowhere near the panel
            <div
              className="absolute inset-0 overflow-hidden"
              style={{
                maskImage: 'linear-gradient(to bottom, transparent, #000 24%, #000 76%, transparent)',
                WebkitMaskImage: 'linear-gradient(to bottom, transparent, #000 24%, #000 76%, transparent)',
              }}>
            <div
              className="absolute inset-x-4 top-1/2"
              style={{
                transform: `translate3d(0, ${-(at + 0.5) * DIAL_ROW_PX}px, 0)`,
                transition: motion ? 'transform 520ms cubic-bezier(0.22, 0.7, 0.3, 1)' : undefined,
              }}>
              {lyrics.lines.map((l, i) => (
                <div key={i} className="flex items-center justify-center" style={{ height: DIAL_ROW_PX }}>
                  <span
                    className={`truncate transition-opacity duration-500 ${
                      i === at ? 'font-display leading-tight font-semibold tracking-display' : 'text-row opacity-40'
                    }`}
                    // a long line is set smaller rather than cut off, the way the Lyrics style does it
                    style={i === at ? { fontSize: `${1.4 * fitted(l.text.length + 14)}rem` } : undefined}>
                    {l.text || '· · ·'}
                  </span>
                </div>
              ))}
            </div>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-center gap-1 px-5">
              <span className="truncate font-mono text-eyebrow tracking-[0.22em] uppercase opacity-60">
                {album ?? 'now playing'}
              </span>
              <span className="line-clamp-2 font-display text-[1.4rem] leading-tight font-semibold tracking-display">
                {title}
              </span>
              <span className="truncate text-row opacity-60">{artist}</span>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full ring-2 ring-white/25">
            {artUrl ? (
              <img src={artUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-white/15" />
            )}
          </div>
          <div className="min-w-0">
            <div className="truncate text-row-lg font-semibold">{title}</div>
            <div className="truncate text-hint opacity-60">{artist}</div>
          </div>
        </div>

        {showTransport && (
          <div className="flex shrink-0 items-center justify-center gap-7">
            <button
              aria-label="previous"
              onClick={onPrev}
              className="grid h-11 w-11 place-items-center rounded-full transition active:scale-90">
              <Skip className="h-7 w-7 -scale-x-100" />
            </button>
            <button
              aria-label={playing ? 'pause' : 'play'}
              onClick={onToggle}
              className="grid h-16 w-16 place-items-center rounded-full bg-white shadow-lg transition active:scale-[0.97]"
              style={{ color: tint }}>
              <span key={playing ? 'pause' : 'play'} className="grid animate-swap place-items-center">
                {playing ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7" />}
              </span>
            </button>
            <button
              aria-label="next"
              onClick={onNext}
              className="grid h-11 w-11 place-items-center rounded-full transition active:scale-90">
              <Skip className="h-7 w-7" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ten seconds: a loop with a head on it and the number inside. the loop turns for the direction it
// jumps, but the number cannot be mirrored with it, so only the loop is flipped
function Ten({ className, back }: { className?: string; back?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <g transform={back ? 'translate(24 0) scale(-1 1)' : undefined}>
        <path
          d="M14.9 4.1 A 8.5 8.5 0 1 1 9.1 4.1"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path d="M13 1.1 17.9 4.1 13 7.1Z" fill="currentColor" />
      </g>
      <text
        x="12"
        y="15.9"
        textAnchor="middle"
        fontSize="9"
        fontWeight="700"
        letterSpacing="-0.4"
        fill="currentColor">
        10
      </text>
    </svg>
  );
}

// a tape in a deck. the reels turn while it plays and the spools change size as it winds across,
// which is the honest way for a cassette to show progress
// the accent arrives as css, and the tape needs the hue itself to strike its own palette from
function readHsl(css: string | undefined) {
  const m = css && /hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/.exec(css);
  return m ? { h: Number(m[1]), s: Number(m[2]), l: Number(m[3]) } : null;
}

type Skin = ReturnType<typeof tapeSkin>;

// every colour on the tape is struck from the cover's own hue, so a warm album gives a warm tape
function tapeSkin(accent: Accent | null) {
  const base = readHsl(accent?.fill) ?? { h: 28, s: 52, l: 62 };
  const second = readHsl(accent?.fill2) ?? base;
  const sat = Math.min(76, Math.max(46, base.s));
  return {
    tint: accent?.fill ?? '#e7d9c9',
    paper: `hsl(${base.h} ${Math.min(34, sat)}% 95%)`,
    plate: `hsl(${base.h} ${Math.min(30, sat)}% 85%)`,
    shell: [
      `hsl(${base.h} ${Math.min(42, sat)}% 90%)`,
      `hsl(${second.h} ${Math.min(38, second.s)}% 79%)`,
      `hsl(${base.h} ${Math.min(40, sat)}% 66%)`,
    ],
    ink: `hsl(${base.h} ${Math.min(46, sat)}% 17%)`,
    well: `hsl(${base.h} ${Math.min(32, sat)}% 11%)`,
    tapeIn: `hsl(${base.h} ${Math.min(36, sat)}% 16%)`,
    tapeOut: `hsl(${base.h} ${Math.min(30, sat)}% 32%)`,
    label: `hsl(${base.h} ${Math.min(88, sat + 24)}% 41%)`,
    // anodised rather than painted: the hue is barely in it, and the light does the rest
    metal: [
      `hsl(${base.h} ${Math.min(14, sat)}% 38%)`,
      `hsl(${base.h} ${Math.min(16, sat)}% 23%)`,
      `hsl(${base.h} ${Math.min(12, sat)}% 13%)`,
    ],
    labelInk: `hsl(${base.h} ${Math.min(30, sat)}% 96%)`,
    labelDeep: `hsl(${base.h} ${Math.min(80, sat + 10)}% 22%)`,
    hub: [
      `hsl(${base.h} ${Math.min(88, sat + 22)}% 52%)`,
      `hsl(${base.h} ${Math.min(88, sat + 22)}% 43%)`,
      `hsl(${base.h} ${Math.min(82, sat + 16)}% 64%)`,
    ],
    stripes: [-56, -28, 0, 28, 56].map(
      (d, i) => `hsl(${(base.h + d + 360) % 360} ${sat}% ${[71, 64, 59, 64, 71][i]}%)`,
    ),
  };
}

const alpha = (colour: string, pct: number) => `color-mix(in oklab, ${colour} ${pct}%, transparent)`;

// every tape was printed with something; a new track gets a new one, so it reads as a different tape
// rather than the same one relabelled
const PATTERNS: ((c: string) => { backgroundImage: string; backgroundSize?: string })[] = [
  c => ({ backgroundImage: `repeating-linear-gradient(45deg, ${c} 0 5px, transparent 5px 13px)` }),
  c => ({ backgroundImage: `radial-gradient(${c} 1.6px, transparent 1.8px)`, backgroundSize: '13px 13px' }),
  c => ({ backgroundImage: `repeating-conic-gradient(${c} 0% 25%, transparent 0% 50%)`, backgroundSize: '16px 16px' }),
  c => ({
    backgroundImage: `repeating-linear-gradient(0deg, ${c} 0 1px, transparent 1px 11px), repeating-linear-gradient(90deg, ${c} 0 1px, transparent 1px 11px)`,
  }),
  c => ({
    backgroundImage: `repeating-linear-gradient(135deg, ${c} 0 2px, transparent 2px 9px), repeating-linear-gradient(45deg, ${c} 0 2px, transparent 2px 9px)`,
  }),
  c => ({
    backgroundImage: `radial-gradient(circle at 50% 130%, transparent 7px, ${c} 7px 8.5px, transparent 9px)`,
    backgroundSize: '16px 11px',
  }),
  c => ({ backgroundImage: `repeating-linear-gradient(90deg, ${c} 0 3px, transparent 3px 11px)` }),
  c => ({
    backgroundImage: `radial-gradient(circle at 50% 50%, transparent 4px, ${c} 4px 5px, transparent 5.5px)`,
    backgroundSize: '18px 18px',
  }),
];

function Pattern({ seed, colour, opacity }: { seed: string; colour: string; opacity: number }) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return <div className="pointer-events-none absolute inset-0" style={{ ...PATTERNS[hash % PATTERNS.length](colour), opacity }} />;
}

type Face = {
  title: string;
  artist: string;
  album: string | null;
  playing: boolean;
  motion: boolean;
  progress: number;
  elapsed: number;
  duration: number;
  remaining: boolean;
  artUrl: string | null;
  showTransport: boolean;
  quarter: boolean;
  skin: Skin;
};

function Reel({
  cx,
  cy,
  r,
  hubR,
  motion,
  spin,
  hub,
  spoke,
  pin,
  tape,
}: {
  cx: number;
  cy: number;
  r: number;
  hubR: number;
  motion: boolean;
  spin: { animationDuration: string; animationPlayState: string };
  hub: string;
  spoke: string;
  pin: string;
  tape: string;
}) {
  return (
    <g>
      <circle cx={cx} cy={cy + r * 0.06} r={r} fill="rgba(0,0,0,0.5)" />
      <circle cx={cx} cy={cy} r={r} fill={tape} />
      {[0.86, 0.68, 0.5].map(f => (
        <circle key={f} cx={cx} cy={cy} r={r * f} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
      ))}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="0.8" />
      <g className={motion ? 'animate-platter' : ''} style={{ ...spin, transformOrigin: `${cx}px ${cy}px` }}>
        {Array.from({ length: 6 }, (_, i) => (
          <rect
            key={i}
            x={cx - hubR * 0.155}
            y={cy - hubR * 1.62}
            width={hubR * 0.31}
            height={hubR * 0.7}
            rx={hubR * 0.08}
            fill={spoke}
            transform={`rotate(${i * 60} ${cx} ${cy})`}
          />
        ))}
        <circle cx={cx} cy={cy} r={hubR} fill={hub} stroke="rgba(0,0,0,0.35)" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={hubR * 0.35} fill={pin} />
        <circle
          cx={cx}
          cy={cy - hubR * 0.27}
          r={hubR}
          fill="none"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth={hubR * 0.11}
          strokeDasharray={`${hubR * 0.7} ${hubR * 2.3}`}
        />
      </g>
    </g>
  );
}

// the written tape: a blank label somebody filled in, with the band of colour every one of them wore
function WrittenTape({ title, artist, album, playing, motion, progress, elapsed, duration, remaining, artUrl, showTransport, quarter, skin }: Face) {
  const done = Math.min(1, Math.max(0, progress));
  // a spool never empties completely: the hub is still there under the last of the tape
  const left = 40 - 16 * done;
  const right = 24 + 16 * done;
  const spin = { animationDuration: '2.6s', animationPlayState: playing && motion ? 'running' : 'paused' };
  const inkAt = (pct: number) => alpha(skin.ink, pct);
  const seed = `${title}|${album ?? ''}`;

  return (
    <div
      className={`relative aspect-[100/62] max-h-full max-w-full rounded-[16px] p-[2.2%] shadow-[0_24px_48px_-18px_rgba(0,0,0,0.9),0_8px_16px_-8px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.6),inset_0_-3px_8px_rgba(0,0,0,0.28)] ring-1 ring-black/45 ${
        quarter ? 'h-auto w-[84%]' : 'h-auto w-auto'
      }`}
      style={{
        height: quarter ? undefined : showTransport ? '84%' : '97%',
        background: `linear-gradient(150deg, ${skin.shell[0]}, ${skin.shell[1]} 58%, ${skin.shell[2]})`,
      }}>
      <Screws light />

      <div
        className="relative flex h-full w-full flex-col overflow-hidden rounded-[10px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12),inset_0_2px_5px_rgba(0,0,0,0.18)]"
        style={{ backgroundColor: skin.paper }}>
        {/* the written label */}
        <div
          className="relative flex min-h-0 flex-[42] flex-col overflow-hidden px-[3.5%] pt-[2.5%]"
          style={{ paddingRight: artUrl ? '29%' : undefined }}>
          <Pattern seed={seed} colour={skin.ink} opacity={0.055} />
          {artUrl && (
            <>
              <img
                src={artUrl}
                alt=""
                className="absolute inset-y-0 right-0 aspect-square h-full object-cover"
                style={{ maskImage: 'linear-gradient(to right, transparent, #000 22%)' }}
              />
              <div
                className="absolute inset-y-0 right-0 aspect-square h-full"
                style={{ boxShadow: 'inset 5px 0 10px -7px rgba(0,0,0,0.5)' }}
              />
            </>
          )}
          <div
            className="relative flex shrink-0 items-baseline justify-between font-mono text-[0.5rem] tracking-[0.22em] uppercase"
            style={{ color: inkAt(52) }}>
            <span>side a &middot; {playing ? 'play' : 'pause'}</span>
            <span>type ii &middot; stereo</span>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center">
            {/* a -webkit-box flex item sizes to max-content and runs off the label, so it is held to the width */}
            <span
              className="line-clamp-2 w-full min-w-0 pr-[0.12em] font-display leading-[1.12] font-semibold italic [text-shadow:0_1px_0_rgba(255,255,255,0.55)]"
              style={{ color: skin.ink, fontSize: title.length > 58 ? '0.95rem' : title.length > 34 ? '1.15rem' : '1.5rem' }}>
              {title}
            </span>
          </div>
          <div className="relative shrink-0 border-b" style={{ borderColor: inkAt(35) }} />
          <div className="relative shrink-0 truncate pt-[1.5%] pb-[1.5%] text-right text-hint" style={{ color: inkAt(62) }}>
            {artist}
          </div>
        </div>

        {/* the stripes a tape always wore */}
        <div className="flex h-[10%] shrink-0 flex-col shadow-[0_1px_2px_rgba(0,0,0,0.3)]">
          {skin.stripes.map((c, i) => (
            <div key={i} className="flex-1" style={{ backgroundColor: c }} />
          ))}
        </div>

        {/* the window: spools carry the progress */}
        <div className="relative min-h-0 flex-[48]" style={{ backgroundColor: skin.plate }}>
          <Pattern seed={seed} colour={skin.ink} opacity={0.055} />
          <svg viewBox="0 0 360 100" className="absolute inset-0 h-full w-full">
            <Shading id="cass" />
            <rect x="10" y="4" width="340" height="92" rx="10" fill={skin.well} />
            <rect x="105" y="43" width="150" height="14" fill={skin.tapeOut} />
            <Reel cx={105} cy={50} r={left} hubR={13} motion={motion} spin={spin} hub="url(#cass-hub)" spoke="url(#cass-hub)" pin="#6a5a53" tape="url(#cass-tape)" />
            <Reel cx={255} cy={50} r={right} hubR={13} motion={motion} spin={spin} hub="url(#cass-hub)" spoke="url(#cass-hub)" pin="#6a5a53" tape="url(#cass-tape)" />
            <rect x="10" y="4" width="340" height="92" rx="10" fill="url(#cass-shade)" />
            <rect x="10" y="4" width="340" height="92" rx="10" fill="url(#cass-gloss)" />
            <rect x="10" y="4" width="340" height="92" rx="10" fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth="2" />
            <rect x="11.5" y="5.5" width="337" height="89" rx="9" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
          </svg>
        </div>

        <div
          className="flex shrink-0 items-center justify-between gap-3 px-[3.5%] py-[1.4%] font-mono text-hint tabular-nums"
          style={{ color: inkAt(66) }}>
          <span className="min-w-0 truncate uppercase">{album ?? 'tape'}</span>
          <span>
            {clock(elapsed)}
            {duration ? ` / ${remaining ? `-${clock(duration - elapsed)}` : clock(duration)}` : ''}
          </span>
        </div>

        <Grain />
      </div>

      <Gloss />
    </div>
  );
}

// the printed tape: a release somebody pressed, the cover die-cut into the shell and the track
// printed on the plastic under it
function PrintedTape({ title, artist, album, playing, motion, progress, elapsed, duration, remaining, artUrl, showTransport, quarter, skin }: Face) {
  const done = Math.min(1, Math.max(0, progress));
  const left = 36 - 14 * done;
  const right = 22 + 14 * done;
  const spin = { animationDuration: '2.6s', animationPlayState: playing && motion ? 'running' : 'paused' };

  return (
    <div
      className={`relative aspect-[100/62] max-h-full max-w-full rounded-[14px] shadow-[0_24px_48px_-18px_rgba(0,0,0,0.95),0_8px_16px_-8px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_0_rgba(0,0,0,0.8),inset_0_-4px_10px_rgba(0,0,0,0.5)] ring-1 ring-white/12 ${
        quarter ? 'h-auto w-[84%]' : 'h-auto w-auto'
      }`}
      style={{
        height: quarter ? undefined : showTransport ? '84%' : '97%',
        // brushed grain, then the sheen rolled metal carries in bands, then the anodised colour itself
        backgroundImage: [
          'repeating-linear-gradient(92deg, rgba(255,255,255,0.055) 0 1px, rgba(0,0,0,0.07) 1px 2px, rgba(255,255,255,0) 2px 5px)',
          'linear-gradient(174deg, rgba(255,255,255,0.22) 0 5%, rgba(255,255,255,0.03) 14%, rgba(0,0,0,0.26) 46%, rgba(255,255,255,0.10) 62%, rgba(0,0,0,0.30) 88%, rgba(0,0,0,0.42) 100%)',
          `linear-gradient(160deg, ${skin.metal[0]}, ${skin.metal[1]} 52%, ${skin.metal[2]})`,
        ].join(','),
      }}>
      <Screws hex />
      <Pattern seed={`${title}|${album ?? ''}`} colour="#ffffff" opacity={0.055} />

      {/* the cover is the label, edge to edge, with the window cut through it */}
      <div
        className="absolute inset-x-[3.4%] top-[4.2%] h-[54%] rotate-[-0.4deg] rounded-[4px] p-[0.7%] shadow-[0_5px_12px_-3px_rgba(0,0,0,0.7),0_1px_0_rgba(255,255,255,0.14)]"
        style={{ backgroundColor: '#efe8dd' }}>
        <div className="relative h-full w-full overflow-hidden rounded-[2px]" style={{ backgroundColor: skin.label }}>
          {artUrl && <img src={artUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          <div className="absolute inset-0 shadow-[inset_0_0_26px_rgba(0,0,0,0.4)]" />
          {/* the sheen of a printed sticker, which is what tells it apart from print on the plastic */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(112deg, rgba(255,255,255,0.20) 0 10%, rgba(255,255,255,0.05) 22%, rgba(255,255,255,0) 38%)',
            }}
          />

          <div className="absolute bottom-[7%] left-1/2 h-[54%] w-[54%] -translate-x-1/2">
            <svg viewBox="0 0 300 96" className="absolute inset-0 h-full w-full">
              <Shading id="print" />
              <rect x="2" y="2" width="296" height="92" rx="6" fill="#100d0c" />
              <rect x="70" y="41" width="160" height="14" fill="#3b3330" />
              <Reel cx={70} cy={48} r={left} hubR={17} motion={motion} spin={spin} hub={skin.label} spoke={skin.labelDeep} pin={skin.labelDeep} tape="url(#print-tape)" />
              <Reel cx={230} cy={48} r={right} hubR={17} motion={motion} spin={spin} hub={skin.label} spoke={skin.labelDeep} pin={skin.labelDeep} tape="url(#print-tape)" />
              {/* the counter: ticks printed on the window, and the tape read against them */}
              <rect x="112" y="30" width="76" height="36" rx="2" fill="rgba(232,226,214,0.92)" />
              {Array.from({ length: 11 }, (_, i) => (
                <rect key={i} x={114 + i * 7.2} y="33" width="1" height={i % 5 === 0 ? 7 : 4} fill="rgba(0,0,0,0.55)" />
              ))}
              <rect x="114" y="44" width="72" height="18" fill="#4a423e" />
              <rect x={113 + 74 * done} y="31" width="2" height="34" fill={skin.label} />
              <rect x="112" y="30" width="76" height="36" rx="2" fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth="1.5" />
              <rect x="2" y="2" width="296" height="92" rx="6" fill="url(#print-shade)" />
              <rect x="2" y="2" width="296" height="92" rx="6" fill="url(#print-gloss)" />
              <rect x="2" y="2" width="296" height="92" rx="6" fill="none" stroke="rgba(0,0,0,0.7)" strokeWidth="2" />
            </svg>
          </div>
        </div>
      </div>

      {/* the track printed on the moulded half, the way a shell is stamped rather than labelled */}
      <div className="absolute inset-x-[5%] top-[60%] bottom-[3.5%] flex flex-col items-center justify-center text-center">
        <span
          className={`block font-display leading-[0.98] font-bold uppercase [text-shadow:0_1px_0_rgba(0,0,0,0.5)] ${
            quarter ? 'line-clamp-3' : 'line-clamp-2'
          }`}
          style={{
            color: skin.labelInk,
            fontSize: quarter
              ? title.length > 26
                ? '0.8rem'
                : '1rem'
              : title.length > 26
                ? '1.05rem'
                : title.length > 16
                  ? '1.4rem'
                  : '1.75rem',
          }}>
          {title}
        </span>
        <span
          className="mt-[3%] block max-w-full truncate font-mono text-[0.5rem] tracking-[0.16em] uppercase"
          style={{ color: skin.label }}>
          side a &middot; {artist}
        </span>
        <span
          className="mt-[1.5%] block max-w-full truncate font-mono text-[0.42rem] tracking-[0.12em] uppercase"
          style={{ color: alpha(skin.labelInk, 42) }}>
          {album ? `${album} · ` : ''}
          {clock(elapsed)}
          {duration ? ` / ${remaining ? `-${clock(duration - elapsed)}` : clock(duration)}` : ''} &middot; type ii high bias
        </span>
        {/* the holes a deck's spindles and pinch rollers reach through, along the very bottom */}
        <div className="mt-[3%] flex w-[70%] items-center justify-center gap-[7%]">
          {[0.5, 1, 0.62, 0.62, 1, 0.5].map((f, i) => (
            <span
              key={i}
              className="rounded-full bg-black/65 shadow-[inset_0_1px_2px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.22)]"
              style={{ width: `${f * 5}%`, aspectRatio: '1' }}
            />
          ))}
        </div>
      </div>
      <span
        className="absolute right-[4%] bottom-[3%] font-display text-[1.1rem] leading-none font-bold text-white/8"
        style={{ textShadow: '0 1px 0 rgba(255,255,255,0.06)' }}>
        A
      </span>

      <Gloss metal />
    </div>
  );
}

// the clear tape: a shell you can see into, stood on end. the spools are the whole face of it, the
// mechanism shows through the plastic on the left, and the track is printed down the label strip
function ClearTape({ title, artist, album, playing, motion, progress, elapsed, duration, remaining, artUrl, showTransport, quarter, skin }: Face) {
  const done = Math.min(1, Math.max(0, progress));
  const upper = 268 - 132 * done;
  const lower = 136 + 132 * done;
  const spin = { animationDuration: '3.4s', animationPlayState: playing && motion ? 'running' : 'paused' };
  const hub = skin.hub;
  const seed = `${title}|${album ?? ''}`;

  const spool = (cy: number, r: number) => (
    <g>
      <circle cx="330" cy={cy} r={r} fill="url(#clear-wind)" />
      {Array.from({ length: 9 }, (_, i) => (
        <circle
          key={i}
          cx="330"
          cy={cy}
          r={100 + ((r - 100) * (i + 1)) / 10}
          fill="none"
          stroke="rgba(0,0,0,0.3)"
          strokeWidth="2"
        />
      ))}
      <circle cx="330" cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
      <g className={motion ? 'animate-platter' : ''} style={{ ...spin, transformOrigin: `330px ${cy}px` }}>
        <circle cx="330" cy={cy} r="96" fill={hub[0]} />
        <circle cx="330" cy={cy} r="96" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="3" />
        <circle cx="330" cy={cy} r="78" fill={hub[1]} />
        {/* the crown of teeth a hub grips the spindle with */}
        {Array.from({ length: 8 }, (_, i) => (
          <rect
            key={i}
            x="322"
            y={cy - 74}
            width="16"
            height="30"
            rx="4"
            fill="#0d0f12"
            transform={`rotate(${i * 45} 330 ${cy})`}
          />
        ))}
        <circle cx="330" cy={cy} r="42" fill="#0b0d10" />
        <circle cx="330" cy={cy} r="42" fill="none" stroke={hub[2]} strokeWidth="4" />
      </g>
    </g>
  );

  return (
    <div
      className={`relative aspect-[1000/653] max-h-full max-w-full rounded-[10px] shadow-[0_24px_50px_-16px_rgba(0,0,0,0.9)] ring-1 ring-white/25 ${
        quarter ? 'h-auto w-[84%]' : 'h-auto w-auto'
      }`}
      style={{
        height: quarter ? undefined : showTransport ? '84%' : '97%',
        background:
          'linear-gradient(148deg, rgba(255,255,255,0.22), rgba(255,255,255,0.06) 34%, rgba(255,255,255,0.02) 62%, rgba(255,255,255,0.14))',
        backdropFilter: 'blur(1px)',
      }}>
      <Pattern seed={seed} colour="#ffffff" opacity={0.03} />

      <svg viewBox="0 0 1000 653" className="absolute inset-0 h-full w-full">
        <defs>
          <radialGradient id="clear-wind" cx="50%" cy="50%" r="50%">
            <stop offset="0.1" stopColor="#59402f" />
            <stop offset="0.7" stopColor="#7c5a41" />
            <stop offset="1" stopColor="#5b4130" />
          </radialGradient>
          <clipPath id="clear-art">
            <rect x="428" y="248" width="144" height="150" rx="6" />
          </clipPath>
          <linearGradient id="clear-plastic" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="rgba(255,255,255,0.30)" />
            <stop offset="0.5" stopColor="rgba(255,255,255,0.05)" />
            <stop offset="1" stopColor="rgba(255,255,255,0.22)" />
          </linearGradient>
        </defs>

        {/* drawn as a tape stands and turned onto its side, so the mechanism keeps its proportions */}
        <g transform="translate(0,653) rotate(-90)">
        {/* the inside of the shell, seen through the plastic */}
        <rect x="18" y="16" width="617" height="968" rx="14" fill="rgba(8,9,11,0.55)" />

        {spool(288, upper)}
        {spool(712, lower)}

        {/* the tape path, and the window the head reads through, with the cover behind the plastic */}
        <rect x="255" y="428" width="150" height="144" rx="6" fill="rgba(255,255,255,0.06)" />
        <rect x="255" y="428" width="150" height="144" rx="6" fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth="2" />
        {!artUrl && (
          <>
            {[450, 478, 506, 534, 562].map(y => (
              <rect key={y} x="315" y={y} width="30" height="4" rx="2" fill="rgba(255,255,255,0.5)" />
            ))}
            <circle cx="330" cy="500" r="9" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
          </>
        )}

        {/* the guide assembly down the left, and the pressure pad in the middle of it */}
        <rect x="34" y="150" width="150" height="700" rx="10" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
        {[240, 340, 620, 720].map(y => (
          <rect key={y} x="62" y={y} width="46" height="60" rx="10" fill="rgba(0,0,0,0.55)" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
        ))}
        <rect x="44" y="452" width="120" height="96" rx="6" fill="rgba(255,255,255,0.10)" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
        <rect x="58" y="474" width="92" height="52" rx="3" fill="#6b5a3a" />
        <circle cx="150" cy="500" r="22" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.4)" strokeWidth="3" />

        {/* the spindle holes at the corners of a shell, and the ones a deck's posts drop into */}
        {[[150, 96], [150, 904], [500, 96], [500, 904]].map(([cx, cy]) => (
          <g key={`${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r="30" fill="#4a4038" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
            <circle cx={cx} cy={cy} r="12" fill="#201914" />
            <path d={`M${cx - 20} ${cy} h40 M${cx} ${cy - 20} v40`} stroke="rgba(0,0,0,0.55)" strokeWidth="5" />
          </g>
        ))}

        <rect x="18" y="16" width="617" height="968" rx="14" fill="url(#clear-plastic)" />
        <rect x="18" y="16" width="617" height="968" rx="14" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="3" />
        <rect x="30" y="28" width="593" height="944" rx="10" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
        </g>

        {/* outside the turn: a cover that took it would be lying on its side */}
        {artUrl && (
          <g clipPath="url(#clear-art)">
            <image href={artUrl} x="428" y="248" width="144" height="150" preserveAspectRatio="xMidYMid slice" />
            <rect x="428" y="248" width="144" height="150" fill="rgba(10,12,15,0.18)" />
          </g>
        )}
      </svg>

      {/* COMPACT CASSETTE, moulded into the plastic rather than printed on it */}
      <span className="pointer-events-none absolute bottom-[25%] left-[20%] font-mono text-[0.5rem] tracking-[0.3em] text-white/22 uppercase">
        compact cassette
      </span>

      {/* the label strip: the track printed across it the way a tape says what it is */}
      <div
        className="absolute top-[4%] right-[3.4%] left-[3.4%] flex h-[19%] items-stretch justify-between gap-3 bg-[#f4f2ee] px-[1.6%] py-[0.6%] shadow-[0_1px_5px_rgba(0,0,0,0.55)]"
        style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 1.6% 100%, 0 72%)' }}>
        <div className="flex min-w-0 flex-col justify-center">
          <span className="truncate font-display text-[1.05rem] leading-none font-bold tracking-[0.04em] text-[#15171a] uppercase">
            {title}
          </span>
          <span className="mt-[4px] truncate font-mono text-[0.5rem] leading-none tracking-[0.12em] text-[#15171a]/80 uppercase">
            {artist}
          </span>
        </div>

        <div className="flex shrink-0 flex-col items-end justify-center text-right">
          <span className="font-mono text-[0.5rem] leading-none font-bold tracking-[0.1em] text-[#15171a] uppercase">
            tape type: <span style={{ color: skin.label }}>high bias / chrome</span>
          </span>
          <span className="mt-[4px] font-mono text-[0.45rem] leading-none tracking-[0.1em] text-[#15171a]/70 uppercase tabular-nums">
            stereo &middot; {clock(elapsed)}
            {duration ? ` / ${remaining ? `-${clock(duration - elapsed)}` : clock(duration)}` : ''}
          </span>
        </div>
      </div>

      {!showTransport && <span className="sr-only">{playing ? 'playing' : 'paused'}</span>}
      <Gloss />
    </div>
  );
}

const TAPES: Prefs['tape'][] = ['written', 'printed', 'clear'];

const HEX = 'polygon(50% 0%, 96% 25%, 96% 75%, 50% 100%, 4% 75%, 4% 25%)';

// the written shell is screwed together with slotted screws; the metal one takes socket bolts
function Screws({ light, hex }: { light?: boolean; hex?: boolean }) {
  return (
    <>
      {['left-[1.6%] top-[2.4%]', 'right-[1.6%] top-[2.4%]', 'left-[1.6%] bottom-[2.4%]', 'right-[1.6%] bottom-[2.4%]'].map(at => (
        <span
          key={at}
          className={`absolute z-[1] rounded-full ${
            hex
              ? 'h-3.5 w-3.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.55),0_1px_3px_rgba(0,0,0,0.7)] ring-1 ring-black/45'
              : 'h-2.5 w-2.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5),0_1px_2px_rgba(0,0,0,0.5)]'
          } ${at}`}
          style={{
            background: hex
              ? 'radial-gradient(circle at 34% 26%, #c6cbcf, #878d92 52%, #4a4f53 78%, #33383b)'
              : light
                ? 'radial-gradient(circle at 32% 30%, #d8cec3, #8d8177 70%, #6d6259)'
                : 'radial-gradient(circle at 32% 30%, #6f6862, #3b3532 70%, #232019)',
          }}>
          {hex ? (
            <span
              className="absolute inset-[15%] bg-[#9aa1a6]"
              style={{ clipPath: HEX }}>
              <span className="absolute inset-[11%] bg-[#15191b] shadow-[inset_0_1px_2px_rgba(0,0,0,0.95)]" style={{ clipPath: HEX }} />
            </span>
          ) : (
            <span className="absolute top-1/2 left-1/2 h-[1px] w-[7px] -translate-x-1/2 -translate-y-1/2 rotate-45 bg-black/50" />
          )}
        </span>
      ))}
    </>
  );
}

// moulded plastic catches the light across one corner
function Gloss({ metal }: { metal?: boolean }) {
  return (
    <div
      className="pointer-events-none absolute inset-0 rounded-[16px]"
      style={{
        // metal takes a narrow specular streak; plastic takes a broad soft one
        background: metal
          ? 'linear-gradient(114deg, rgba(255,255,255,0.30) 0 4%, rgba(255,255,255,0.08) 9%, rgba(255,255,255,0) 20%, rgba(255,255,255,0.06) 44%, rgba(255,255,255,0) 56%, rgba(0,0,0,0.20) 78%, rgba(0,0,0,0.36) 100%)'
          : 'linear-gradient(118deg, rgba(255,255,255,0.42) 0 14%, rgba(255,255,255,0.10) 24%, rgba(255,255,255,0) 42%, rgba(0,0,0,0.10) 82%, rgba(0,0,0,0.22) 100%)',
      }}
    />
  );
}

// the label is a printed one, and printed card holds a line texture
function Grain() {
  return (
    <div
      className="pointer-events-none absolute inset-0 opacity-[0.045]"
      style={{ backgroundImage: 'repeating-linear-gradient(0deg, #000 0 1px, transparent 1px 3px)' }}
    />
  );
}

function Shading({ id }: { id: string }) {
  return (
    <defs>
      <radialGradient id={`${id}-tape`} cx="50%" cy="50%" r="50%">
        <stop offset="0.2" stopColor="#1a1513" />
        <stop offset="1" stopColor="#37302c" />
      </radialGradient>
      <linearGradient id={`${id}-hub`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fdf8f2" />
        <stop offset="1" stopColor="#bfae9f" />
      </linearGradient>
      <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="rgba(0,0,0,0.55)" />
        <stop offset="0.4" stopColor="rgba(0,0,0,0)" />
      </linearGradient>
      <linearGradient id={`${id}-gloss`} x1="0" y1="0" x2="0.7" y2="1">
        <stop offset="0" stopColor="rgba(255,255,255,0.16)" />
        <stop offset="0.45" stopColor="rgba(255,255,255,0.03)" />
        <stop offset="0.46" stopColor="rgba(255,255,255,0)" />
      </linearGradient>
    </defs>
  );
}

function Cassette({
  title,
  artist,
  album,
  accent,
  playing,
  motion,
  progress,
  elapsed,
  duration,
  remaining,
  artUrl,
  tape,
  showTransport,
  quarter,
  onTape,
  onToggle,
  onPrev,
  onNext,
}: {
  title: string;
  artist: string;
  album: string | null;
  accent: Accent | null;
  playing: boolean;
  motion: boolean;
  progress: number;
  elapsed: number;
  duration: number;
  remaining: boolean;
  artUrl: string | null;
  tape: Prefs['tape'];
  showTransport: boolean;
  quarter: boolean;
  onTape: () => void;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const skin = tapeSkin(accent);
  // in landscape every tape stands its keys in a column down the left, the way a deck wears them
  const column = !quarter;
  const face: Face = {
    title,
    artist,
    album,
    playing,
    motion,
    progress,
    elapsed,
    duration,
    remaining,
    artUrl,
    showTransport,
    quarter,
    skin,
  };

  // deck keys: light plastic caps in a recessed strip, the way a tape deck wears its transport. a
  // latching key stays down while it is doing its job, which is what play does on a deck
  const key = (label: string, onClick: () => void, children: ReactNode, wide?: boolean, held?: boolean) => (
    <button
      aria-label={label}
      onClick={onClick}
      style={{
        background: held
          ? `linear-gradient(180deg, color-mix(in oklab, ${skin.tint} 10%, #a4a4a0), color-mix(in oklab, ${skin.tint} 10%, #c0c0bc) 55%, color-mix(in oklab, ${skin.tint} 10%, #d2d2ce))`
          : `linear-gradient(180deg, color-mix(in oklab, ${skin.tint} 6%, #f9f9f7), color-mix(in oklab, ${skin.tint} 8%, #e3e3e0) 48%, color-mix(in oklab, ${skin.tint} 10%, #bebeba))`,
      }}
      className={`grid place-items-center rounded-[3px] text-[#191715] ring-1 ring-black/40 transition active:translate-y-[2px] ${label === 'tape design' ? 'animate-hint' : ''} active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.45)] ${
        held
          ? 'translate-y-[2px] shadow-[inset_0_3px_6px_rgba(0,0,0,0.55),inset_0_-1px_0_rgba(255,255,255,0.5)]'
          : 'shadow-[inset_0_1px_0_rgba(255,255,255,0.95),inset_0_-1px_0_rgba(0,0,0,0.2),0_2px_0_rgba(0,0,0,0.6),0_4px_5px_-2px_rgba(0,0,0,0.55)]'
      } ${column ? `w-full ${wide ? 'h-[4.2rem]' : 'h-14'}` : `h-full ${wide ? 'w-[4.6rem]' : 'w-16'}`}`}>
      {children}
    </button>
  );

  const deck = showTransport && (
    <div
      className={`flex shrink-0 items-stretch gap-[3px] rounded-[6px] bg-black/55 p-[3px] shadow-[inset_0_2px_7px_rgba(0,0,0,0.8),0_1px_0_rgba(255,255,255,0.12)] ring-1 ring-white/8 ${
        column ? 'w-[3.25rem] flex-col' : 'h-[3.25rem]'
      }`}>
      {key('tape design', onTape, <TapeGlyph className="h-4 w-4" />)}
      {/* a column of keys runs the tape up and down, so the arrows point along the bar they sit in */}
      {key('previous', onPrev, <Skip className={`h-4 w-4 -scale-x-100 ${column ? 'rotate-90' : ''}`} />)}
      {key(
        playing ? 'pause' : 'play',
        onToggle,
        playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />,
        true,
        playing,
      )}
      {key('next', onNext, <Skip className={`h-4 w-4 ${column ? 'rotate-90' : ''}`} />)}
    </div>
  );

  const shell =
    tape === 'clear' ? <ClearTape {...face} /> : tape === 'printed' ? <PrintedTape {...face} /> : <WrittenTape {...face} />;

  return (
    <div className={`absolute inset-0 flex items-center justify-center gap-4 p-5 ${column ? 'flex-row' : 'flex-col'}`}>
      {column ? (
        <>
          {deck}
          {shell}
        </>
      ) : (
        <>
          {shell}
          {deck}
        </>
      )}
    </div>
  );
}

function TapeGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7">
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <circle cx="9" cy="12" r="2.4" />
      <circle cx="15" cy="12" r="2.4" />
      <path d="M9 14.4h6" strokeWidth="2.2" />
    </svg>
  );
}

function VolumeHud({ show, volume, accent }: { show: boolean; volume: Volume | null; accent: Accent | null }) {
  const level = volume ? (volume.muted ? 0 : volume.level) : 0;
  return (
    <div
      className={`pointer-events-none fixed inset-0 grid place-items-center transition-opacity duration-300 ${
        show ? 'opacity-100' : 'opacity-0'
      }`}>
      <div className="flex items-center gap-3.5 rounded-full bg-black/72 px-5 py-3.5 ring-1 ring-white/12 backdrop-blur-md">
        <Speaker className="h-5 w-5 text-off-white" muted={volume?.muted === true} />
        <div className="relative h-[3px] w-40 rounded-full bg-white/20">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-off-white transition-[width,background-color] duration-200"
            style={{ width: `${Math.round(level * 100)}%`, backgroundColor: accent?.fill }}
          />
        </div>
        <span className="w-9 text-right font-mono text-hint tabular-nums text-dim">
          {volume ? `${Math.round(level * 100)}%` : '--'}
        </span>
      </div>
    </div>
  );
}

function Speaker({ className, muted }: { className?: string; muted?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round">
      <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4Z" fill="currentColor" stroke="none" />
      {muted ? <path d="m16 9.5 4.5 5M20.5 9.5l-4.5 5" /> : <path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.2 6.8a7.6 7.6 0 0 1 0 10.4" />}
    </svg>
  );
}

function Empty({ conn, link, onLibrary }: { conn: ConnectionState; link: PhoneLink; onLibrary: () => void }) {
  // no phone at all is a different problem from a phone with nothing playing, so it says which
  const lost = conn === 'open' && link.linked === false;
  return (
    <div className="grid h-full w-full place-items-center bg-screen px-16 text-center">
      <div className="flex flex-col items-center gap-5">
        <Disc className="h-14 w-14 text-off-white/20" />
        <div className="font-display text-screen-title font-medium tracking-display text-off-white">
          {conn !== 'open' ? 'Waiting for the daemon' : lost ? 'No phone connected' : 'Nothing playing'}
        </div>
        <div className="text-title text-dim">
          {conn !== 'open'
            ? `link ${conn}`
            : lost
              ? link.phone
                ? `Trying ${link.phone} again on its own. Bluetooth on the phone has to be on.`
                : 'Pair a phone from the bridgething companion app.'
              : 'Start a track on your phone, or pick one here.'}
        </div>
        {lost && link.phone && (
          <button onClick={link.reconnect} className="rounded-full bg-white/10 px-6 py-2.5 text-row font-medium text-off-white transition active:scale-[0.97]">
            Reconnect now
          </button>
        )}
        {conn === 'open' && !lost && (
          <button onClick={onLibrary} className="min-h-11 rounded-full bg-white/10 px-6 py-2.5 text-row font-medium text-off-white transition active:scale-[0.97]">
            Browse your library
          </button>
        )}
      </div>
    </div>
  );
}

const REPEAT_NEXT = { off: 'all', all: 'one', one: 'off' } as const;

function Chip({ on, tint, onClick, children }: { on: boolean; tint: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`min-h-11 shrink-0 rounded-full px-3.5 text-hint font-medium transition active:scale-[0.97] ${on ? '' : 'bg-white/8 text-near'}`}
      style={on ? { backgroundColor: tint, color: '#060809' } : undefined}>
      {children}
    </button>
  );
}

function Heart({ filled, className, color }: { filled: boolean; className?: string; color: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? color : 'none'} stroke={color} strokeWidth="2" strokeLinejoin="round">
      <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2Z" />
    </svg>
  );
}

// what a multi-press or a hold just did, since none of them show anything of their own
function Toast({ toast }: { toast: { text: string; n: number } | null }) {
  // the last message stays readable while it leaves
  const last = useRef(toast);
  if (toast) last.current = toast;
  const { mounted, leaving } = useExit(!!toast, 180);
  if (!mounted || !last.current) return null;
  return (
    <div
      key={last.current.n}
      role="status"
      data-leaving={leaving || undefined}
      className="toast-in pointer-events-none absolute top-4 left-1/2 z-40 -translate-x-1/2 rounded-full bg-black/80 px-5 py-2.5 text-title font-medium whitespace-nowrap text-off-white ring-1 ring-white/12 backdrop-blur-md">
      {last.current.text}
    </div>
  );
}

function Play({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      {/* the triangle's ink runs 8 to 20.5, so it is pulled back to sit centred with a hair of optical lead */}
      <path
        transform="translate(-1.6 0)"
        d="M8 5.2v13.6a1 1 0 0 0 1.53.85l10.7-6.8a1 1 0 0 0 0-1.7L9.53 4.35A1 1 0 0 0 8 5.2Z"
      />
    </svg>
  );
}

function Pause({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <rect x="5.5" y="3.5" width="4.6" height="17" rx="0.9" />
      <rect x="13.9" y="3.5" width="4.6" height="17" rx="0.9" />
    </svg>
  );
}

// two solid triangles rather than a triangle and a bar: the pair reads as scan at a glance, and the
// mirrored copy is what draws previous
function Skip({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M1.6 5.6v12.8a0.9 0.9 0 0 0 1.38.76l9.6-6.4a0.9 0.9 0 0 0 0-1.52l-9.6-6.4a0.9 0.9 0 0 0-1.38.76Z" />
      <path d="M11.4 5.6v12.8a0.9 0.9 0 0 0 1.38.76l9.6-6.4a0.9 0.9 0 0 0 0-1.52l-9.6-6.4a0.9 0.9 0 0 0-1.38.76Z" />
    </svg>
  );
}

// preset 4 turns the screen, so the marker over it says so
function Turn({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20 4v4.6h-4.6" strokeLinejoin="round" />
    </svg>
  );
}

// the mark a store puts on a track, at the size a store puts it
function Explicit({ className }: { className?: string }) {
  return (
    <span
      aria-label="explicit"
      className={`grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[3px] bg-off-white/65 font-mono text-[0.5625rem] leading-none font-bold text-screen ${
        className ?? ''
      }`}>
      E
    </span>
  );
}

function Disc({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}
