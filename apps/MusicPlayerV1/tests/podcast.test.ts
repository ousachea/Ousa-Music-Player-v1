// each source as the companion builds it: an iphone sends a media type, spotify an episode uri, a desktop
// only its player's name inside the uri
import { expect, test } from 'bun:test';
import type { PlayerState } from '@bridgething/client';

import { isSpoken, nextSpeed, sourceOf, speedLabel, type SourceApp } from '../src/podcast';

function state(track: Partial<NonNullable<PlayerState['track']>>, context: string | null = null): PlayerState {
  return {
    track: { uri: null, persistentId: null, title: 'x', mediaTypes: null, ...track } as PlayerState['track'],
    playback: {} as PlayerState['playback'],
    queue: [],
    options: { speed: 1, crossfadeMs: null },
    context: context ? { uri: context, name: null } : null,
  };
}

const song = state({ uri: 'spotify:track:abc', persistentId: 'spotify:track:abc' }, 'spotify:playlist:p');

test('a plain song is music', () => {
  expect(isSpoken(song, null, 'auto')).toBe(false);
  expect(isSpoken(null, null, 'auto')).toBe(false);
  const desktopSong = state({ uri: 'system:sidra:-1977752309', persistentId: 'system:sidra:-1977752309' });
  expect(isSpoken(desktopSong, null, 'auto')).toBe(false);
});

test('an iphone says so in the media type', () => {
  expect(isSpoken(state({ persistentId: 'iap2:track:9', mediaTypes: ['podcast'] }), null, 'auto')).toBe(true);
  expect(isSpoken(state({ persistentId: 'iap2:track:9', mediaTypes: ['audioBook'] }), null, 'auto')).toBe(true);
  expect(isSpoken(state({ persistentId: 'iap2:track:9', mediaTypes: ['music'] }), null, 'auto')).toBe(false);
});

test('spotify says so in the uri, of the episode or of the show it plays from', () => {
  expect(isSpoken(state({ persistentId: 'spotify:episode:1' }), null, 'auto')).toBe(true);
  expect(isSpoken(state({ uri: 'spotify:chapter:1' }), null, 'auto')).toBe(true);
  expect(isSpoken(state({ persistentId: 'spotify:track:1' }, 'spotify:show:2'), null, 'auto')).toBe(true);
});

test('a desktop names its player inside the uri', () => {
  expect(isSpoken(state({ uri: 'system:kasts:1686824222' }), null, 'auto')).toBe(true);
  expect(isSpoken(state({ uri: 'system:org.gnome.Podcasts:5' }), null, 'auto')).toBe(true);
  expect(isSpoken(state({ uri: 'system:com.apple.podcasts:5' }), null, 'auto')).toBe(true);
  expect(isSpoken(state({ uri: 'system:spotify:5' }), null, 'auto')).toBe(false);
});

test('a browser tab is known by the show naming itself a podcast', () => {
  const tab = 'system:firefox.instance_1_91:-1287911584';
  expect(isSpoken(state({ uri: tab, artist: 'Accidental Tech Podcast' }), null, 'auto')).toBe(true);
  expect(isSpoken(state({ uri: tab, artist: 'Someone', album: 'The Daily Podcasts' }), null, 'auto')).toBe(true);
  const short = state({ uri: tab, title: 'A song', artist: 'Eric Parker', durationMs: 214_000 });
  expect(isSpoken(short, null, 'auto')).toBe(false);
  // a word that only starts the same is not one
  expect(isSpoken(state({ uri: tab, artist: 'Podcastle Band' }), null, 'auto')).toBe(false);
});

test('a long browser tab is taken for a show, a long song from a music app is not', () => {
  const video = { title: 'The truth about Free VPNs', artist: 'Eric Parker', durationMs: 1_869_000 };
  expect(isSpoken(state({ uri: 'system:firefox.instance_1_91:-2025044964', ...video }), null, 'auto')).toBe(true);
  expect(isSpoken(state({ uri: 'system:com.google.Chrome:1', ...video }), null, 'auto')).toBe(true);
  expect(isSpoken(state({ uri: 'system:sidra:1', ...video }), null, 'auto')).toBe(false);
  const safari: SourceApp = { bundle: 'com.apple.mobilesafari', name: 'Safari', source: 'iap2' };
  expect(isSpoken(state({ persistentId: 'iap2:track:9', ...video }), safari, 'auto')).toBe(true);
  const shortTab = state({ uri: 'system:firefox.instance_1_91:1', ...video, durationMs: 800_000 });
  const overFifteen = state({ uri: 'system:firefox.instance_1_91:1', ...video, durationMs: 960_000 });
  expect(isSpoken(overFifteen, null, 'auto')).toBe(true);
  expect(isSpoken(shortTab, null, 'auto')).toBe(false);
});

test('an app named on a playback update counts only for its own source', () => {
  const overcast: SourceApp = { bundle: 'fm.overcast.overcast', name: 'Overcast', source: 'iap2' };
  expect(isSpoken(state({ persistentId: 'iap2:track:9' }), overcast, 'auto')).toBe(true);
  // the iphone's podcast app is stale once a desktop player has taken over
  expect(isSpoken(state({ uri: 'system:sidra:1', persistentId: 'system:sidra:1' }), overcast, 'auto')).toBe(false);
  // a source can name the app with no bundle, and display names carry spaces
  const named: SourceApp = { bundle: null, name: 'Pocket Casts', source: 'iap2' };
  expect(isSpoken(state({ persistentId: 'iap2:track:9' }), named, 'auto')).toBe(true);
  const books: SourceApp = { bundle: null, name: 'Audio Bookshelf', source: 'iap2' };
  expect(isSpoken(state({ persistentId: 'iap2:track:9' }), books, 'auto')).toBe(true);
  const spotify: SourceApp = { bundle: 'com.spotify.client', name: 'Spotify', source: 'spotify' };
  expect(isSpoken(song, spotify, 'auto')).toBe(false);
});

test('the setting overrides what is detected', () => {
  expect(isSpoken(song, null, 'always')).toBe(true);
  expect(isSpoken(state({ persistentId: 'spotify:episode:1' }), null, 'off')).toBe(false);
});

test('sources are told apart by their prefix', () => {
  expect(sourceOf('iap2:track:9')).toBe('iap2');
  expect(sourceOf('system:kasts:1')).toBe('system');
  expect(sourceOf(null)).toBeNull();
  expect(sourceOf('nocolon')).toBeNull();
});

test('speed steps up and wraps back to normal', () => {
  expect(nextSpeed(1)).toBe(1.25);
  expect(nextSpeed(1.5)).toBe(2);
  expect(nextSpeed(2)).toBe(1);
  // an app left at a speed between the steps moves to the next one up
  expect(nextSpeed(1.1)).toBe(1.25);
  expect(speedLabel(1.25)).toBe('1.25×');
  expect(speedLabel(1)).toBe('1×');
});
