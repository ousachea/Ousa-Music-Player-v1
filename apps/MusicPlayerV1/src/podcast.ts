// whether what is playing is spoken, a podcast or an audiobook, so the transport skips through it rather than past it.
// each source says so differently: an iphone sends a media type, spotify an episode uri, a desktop only the
// player's own name, inside the uri
import type { PlayerState } from '@bridgething/client';

export type PodcastPref = 'auto' | 'always' | 'off';
// the app named on the last playback update, and which source it came from, so a stale one is never read
export type SourceApp = { bundle: string | null; name: string | null; source: string | null };

export const BACK_MS = 15_000;
export const AHEAD_MS = 30_000;
export const SPEEDS = [1, 1.25, 1.5, 2];

const SPOKEN_URI = /^spotify:(episode|show|audiobook|chapter):/;
// a desktop source names its player in the uri: an mpris bus name, a mac bundle id, or a windows app id
const SYSTEM_URI = /^system:([^:]+):/;
// podcast and audiobook players, matched inside a bundle id, a package, an app id or a display name
const SPOKEN_APP = new RegExp(
  [
    'podcast', 'overcast', 'castro', 'pocket\\s?casts', 'shiftyjelly', 'gpodder', 'kasts', 'audible', 'castbox',
    'antenna\\s?pod', 'audio\\s?bookshelf', 'book\\s?player', 'libby', 'player\\.fm', 'podverse', 'downcast', 'snipd',
  ].join('|'),
  'i',
);

const SHOW_NAME = /\bpodcasts?\b/i;
// a browser says nothing of what a tab plays, so a long one is taken for a show: a song is almost never this long
const BROWSER = new RegExp(
  [
    'firefox', 'librewolf', 'waterfox', 'floorp', 'chrom', 'brave', 'vivaldi', 'opera', 'msedge', 'microsoft.?edge',
    'safari', 'thebrowser', 'epiphany', 'falkon',
  ].join('|'),
  'i',
);
export const LONG_TAB_MS = 20 * 60_000;

// the text before the first colon, iap2, spotify or system, which tells one source's items from another's
export function sourceOf(id: string | null | undefined) {
  if (!id) return null;
  const at = id.indexOf(':');
  return at > 0 ? id.slice(0, at) : null;
}

export function isSpoken(state: PlayerState | null, app: SourceApp | null, pref: PodcastPref): boolean {
  if (pref === 'off') return false;
  if (pref === 'always') return true;
  const track = state?.track;
  if (!track) return false;
  if (track.mediaTypes?.some(t => t === 'podcast' || t === 'audioBook')) return true;
  const ids = [track.uri, track.persistentId, state.context?.uri];
  if (ids.some(id => id && SPOKEN_URI.test(id))) return true;
  const here = sourceOf(track.persistentId ?? track.uri);
  const players = [
    ...ids.map(id => (id && SYSTEM_URI.exec(id)?.[1]) || null),
    ...(app && app.source === here ? [app.bundle, app.name] : []),
  ].filter((n): n is string => !!n);
  if (players.some(n => SPOKEN_APP.test(n))) return true;
  // a browser tab names no app and no media type, but a show nearly always calls itself one
  if ([track.artist, track.album, track.albumArtist].some(n => n && SHOW_NAME.test(n))) return true;
  if (players.some(n => BROWSER.test(n)) && (track.durationMs ?? 0) > LONG_TAB_MS) return true;
  return false;
}

// the next speed up from the one playing, back round to normal after the fastest
export function nextSpeed(current: number) {
  const at = SPEEDS.findIndex(s => s > current + 0.01);
  return at < 0 ? SPEEDS[0] : SPEEDS[at];
}

export function speedLabel(speed: number) {
  return `${String(Math.round(speed * 100) / 100)}×`;
}
