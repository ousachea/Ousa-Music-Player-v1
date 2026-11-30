// a stand-in for the car thing's daemon, so the player runs in a desktop browser with nothing plugged in.
// it plays a made-up queue with drawn covers, takes the transport, and keeps settings for the session.
// run with `bun run sim`, which starts this and the dev server pointed at it.
import { decode } from '@msgpack/msgpack';

const PORT = Number(process.env.SIM_PORT ?? 8892);

// the client sends uuids as 16 raw bytes; replies are matched on the usual dashed string
const uuid = (v: unknown) => {
  if (!(v instanceof Uint8Array) || v.length !== 16) return v;
  const h = Array.from(v, b => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

type Song = { title: string; artist: string; album: string; ms: number; hue: number; shape: number };
const SONGS: Song[] = [
  { title: 'Paper Lanterns Over the Mekong', artist: 'Sora Vale', album: 'River Hours', ms: 214_000, hue: 18, shape: 0 },
  { title: 'Night Drive', artist: 'The Low Orbit', album: 'Signal Fade', ms: 187_000, hue: 262, shape: 1 },
  { title: 'Glasshouse', artist: 'Mira Okafor', album: 'Glasshouse', ms: 241_000, hue: 152, shape: 2 },
  { title: 'Everything Arrives at Once, Then Nothing for a While', artist: 'Field Notes', album: 'Small Weather', ms: 302_000, hue: 205, shape: 3 },
  { title: 'Copper', artist: 'Ana Reyes & the Late Shift', album: 'Copper', ms: 163_000, hue: 36, shape: 1 },
];

// a cover per song: a two-tone field with one bold shape, enough to drive the accent colour and the blurred backdrop
function cover(s: Song) {
  const a = `hsl(${s.hue} 70% 52%)`;
  const b = `hsl(${(s.hue + 40) % 360} 65% 22%)`;
  const c = `hsl(${(s.hue + 180) % 360} 80% 72%)`;
  const shapes = [
    `<circle cx="300" cy="260" r="150" fill="${c}"/>`,
    `<rect x="120" y="120" width="360" height="360" rx="40" fill="${c}" transform="rotate(12 300 300)"/>`,
    `<path d="M300 90 L510 470 H90 Z" fill="${c}"/>`,
    `<g fill="${c}">${[0, 1, 2, 3].map(i => `<rect x="${90 + i * 110}" y="${150 + i * 40}" width="70" height="${300 - i * 40}" rx="35"/>`).join('')}</g>`,
  ];
  return new TextEncoder().encode(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/>${shapes[s.shape]}</svg>`,
  );
}

const art = (i: number) => `sim-art-${i}`;
const uri = (i: number) => `spotify:track:sim${i}`;

let index = 0;
let playing = true;
let startedAt = Date.now();
let pausedAt = 0;
let shuffle = false;
let repeat: 'off' | 'all' | 'one' = 'off';
let volume = 0.6;
let muted = false;
const docs = new Map<string, string>();

const position = () => Math.min(SONGS[index].ms, playing ? Date.now() - startedAt : pausedAt);
const seek = (ms: number) => {
  if (playing) startedAt = Date.now() - ms;
  else pausedAt = ms;
};

function item(i: number, queued = false) {
  const s = SONGS[i];
  return { uri: uri(i), title: s.title, artist: s.artist, artistUri: null, album: s.album, albumUri: null, artworkId: art(i), durationMs: s.ms, persistentId: `sim${i}`, queued };
}

function state() {
  const s = SONGS[index];
  return {
    state: {
      track: {
        uri: uri(index), persistentId: `sim${index}`, title: s.title, album: s.album, albumUri: null, albumArtist: s.artist,
        artist: s.artist, artistUri: null, liked: false, artworkId: art(index), durationMs: s.ms, mediaTypes: null,
        trackNumber: index + 1, trackCount: SONGS.length, isLikeSupported: true, isBanSupported: false, isBanned: false, chapterCount: null,
      },
      playback: {
        state: playing ? 'playing' : 'paused', positionMs: position(), positionAgeMs: 0, shuffle, shuffleMode: null, repeat,
        queueIndex: index, queueCount: SONGS.length, queueChapterIndex: null, setElapsedTimeAvailable: true, queueListAvail: true, appleMusicRadioAd: false,
      },
      queue: SONGS.map((_, i) => item(i, false)).slice(index + 1),
      options: { speed: 1, crossfadeMs: null },
      context: null,
    },
    activeApp: null,
  };
}

const queue = () => ({ current: item(index), items: SONGS.map((_, i) => item(i)).slice(index + 1), previous: SONGS.map((_, i) => item(i)).slice(0, index) });

const capabilities = {
  capabilities: {
    gateway: null,
    available: {},
    authority: [],
    uriSchemes: ['spotify'],
    network: {},
    audio: {},
    musicProvider: 'spotify',
  },
};

const favourites = () => ({
  page: { items: SONGS.map((s, i) => ({ type: 'track', data: { id: `sim${i}`, name: s.title, album: { id: `alb${i}`, name: s.album, artworkId: art(i) }, artist: { id: `art${i}`, name: s.artist, artworkId: null }, artists: [], durationMs: s.ms, imageId: art(i), saved: true } })), total: SONGS.length },
});

// one json frame per message; the client reads text frames as json, and bytes as a plain number array
const frame = (data: unknown, requestId?: string) =>
  JSON.stringify({ id: crypto.randomUUID(), meta: requestId ? { kind: 'response', data: { requestId } } : { kind: 'event' }, data });
const msg = (type: string, event: string, data?: unknown) => ({ type, data: data === undefined ? { event } : { event, data } });

const sockets = new Set<{ send: (s: string) => unknown }>();
const broadcast = (data: unknown) => sockets.forEach(ws => ws.send(frame(data)));
const snapshot = () => broadcast(msg('player', 'snapshot', state()));

function go(next: number) {
  index = (next + SONGS.length) % SONGS.length;
  startedAt = Date.now();
  pausedAt = 0;
  snapshot();
}

// the next song when one ends, the way the phone would move on
setInterval(() => {
  if (playing && position() >= SONGS[index].ms) {
    if (repeat === 'one') seek(0), snapshot();
    else if (index === SONGS.length - 1 && repeat === 'off') (playing = false), (pausedAt = SONGS[index].ms), snapshot();
    else go(index + 1);
  }
}, 500);

function command(type: string, event: string, data: Record<string, unknown> | undefined) {
  const key = `${type}.${event}`;
  if (key === 'player.pause') (pausedAt = position()), (playing = false);
  else if (key === 'player.resume') (startedAt = Date.now() - pausedAt), (playing = true);
  else if (key === 'player.skipNext') return go(index + 1);
  else if (key === 'player.skipPrev') return go(position() > 3000 ? index : index - 1);
  else if (key === 'player.skipToIndex') return go(Number(data?.index ?? 0));
  else if (key === 'player.seekTo') seek(Number(data?.positionMs ?? 0));
  else if (key === 'player.setShuffle') shuffle = !!data?.on;
  else if (key === 'player.setRepeat') repeat = (data?.mode as typeof repeat) ?? 'off';
  else if (key === 'player.play') {
    const at = SONGS.findIndex((_, i) => uri(i) === data?.uri);
    playing = true;
    return go(at < 0 ? 0 : at);
  } else if (type === 'audio') {
    if (event === 'volumeUp') volume = Math.min(1, volume + 0.0625);
    if (event === 'volumeDown') volume = Math.max(0, volume - 0.0625);
    if (event === 'setVolume') volume = Number(data?.level ?? volume);
    if (event === 'muteToggle') muted = !muted;
    return broadcast(msg('audio', 'volumeChanged', { level: volume, muted }));
  } else return;
  snapshot();
}

function request(type: string, event: string, data: Record<string, unknown> | undefined): unknown {
  switch (`${type}.${event}`) {
    case 'player.stateGet':
      return msg('player', 'stateReply', state());
    case 'player.queueGet':
      return msg('player', 'queueReply', queue());
    case 'asset.get': {
      const i = SONGS.findIndex((_, n) => art(n) === data?.id);
      if (i < 0) return msg('asset', 'notFound', { requestId: data?.requestId ?? '', id: data?.id });
      return msg('asset', 'got', { requestId: data?.requestId ?? '', id: data?.id, bytes: Array.from(cover(SONGS[i])), mime: 'image/svg+xml' });
    }
    case 'capabilities.get':
      return msg('capabilities', 'snapshot', capabilities);
    case 'bluetooth.list':
      return msg('bluetooth', 'pairedDevices', { sim: { id: 'SI:MU:LA:TE:D0:01', name: 'Simulated phone', kind: 'bluetooth', default: true } });
    case 'config.list':
      return msg('config', 'list', { entries: [] });
    case 'doc.list':
      return msg('doc', 'list', { entries: [...docs].map(([key, value]) => ({ key, value })) });
    case 'doc.get':
      return msg('doc', 'get', { key: data?.key, value: docs.get(String(data?.key)) ?? null });
    case 'doc.set':
      docs.set(String(data?.key), String(data?.value));
      return msg('doc', 'ack', {});
    case 'doc.delete':
      docs.delete(String(data?.key));
      return msg('doc', 'ack', {});
    case 'library.favoritesList':
      return msg('library', 'favoritesListReply', favourites());
    case 'library.browse':
      return msg('library', 'browseReply', { result: { entries: favourites().page.items.map(i => ({ type: 'item', data: i })), total: SONGS.length } });
    case 'library.search':
      return msg('library', 'searchReply', favourites());
    default:
      return { type: 'error', data: { type: 'unsupported' } };
  }
}

Bun.serve({
  port: PORT,
  fetch(req, server) {
    if (server.upgrade(req)) return;
    return new Response('bridgething simulator: connect over websocket', { status: 426 });
  },
  websocket: {
    open(ws) {
      sockets.add(ws);
      ws.send(frame(msg('bluetooth', 'status', { connected: true })));
      ws.send(frame(msg('capabilities', 'snapshot', capabilities)));
      ws.send(frame(msg('audio', 'volumeChanged', { level: volume, muted })));
      ws.send(frame(msg('player', 'snapshot', state())));
    },
    close(ws) {
      sockets.delete(ws);
    },
    message(ws, raw) {
      let m: { id: string; meta: { kind: string }; data: { type: string; data?: { event: string; data?: Record<string, unknown> } } };
      try {
        const body = typeof raw === 'string' ? JSON.parse(raw) : decode(raw as Uint8Array);
        m = body as typeof m;
      } catch {
        return;
      }
      const { type } = m.data;
      const event = m.data.data?.event ?? '';
      const data = m.data.data?.data;
      if (data && 'requestId' in data) data.requestId = uuid(data.requestId);
      if (m.meta.kind === 'request') ws.send(frame(request(type, event, data), String(uuid(m.id))));
      else command(type, event, data);
    },
  },
});

console.log(`simulated car thing on ws://127.0.0.1:${PORT}/`);

// with --vite, the dev server comes up pointed at this rather than at a plugged-in device
if (process.argv.includes('--vite')) {
  const vite = Bun.spawn(['bunx', 'vite'], { stdio: ['inherit', 'inherit', 'inherit'], env: { ...process.env, BRIDGETHING_DAEMON_URL: `ws://127.0.0.1:${PORT}` } });
  process.on('SIGINT', () => (vite.kill(), process.exit(0)));
  await vite.exited;
  process.exit(0);
}
