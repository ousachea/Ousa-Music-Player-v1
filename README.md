# Ousa apps for the Car Thing

Twelve apps for the [Spotify Car Thing](https://bridgething.com), published from one source. Add the
source once and all of them are available. Every app carries its own Khmer font, since the device has
none, so Khmer in titles, quotes, names and captions displays properly.

![Cover style](apps/MusicPlayerV1/screenshots/01-cover.jpg)

|  | App | What it does |
| --- | --- | --- |
| <img src="apps/MusicPlayerV1/public/icon.jpg" width="40" alt=""> | **O-Music Player** | Now playing, in thirty-four styles, coloured by the album art, on a screen that turns |
| <img src="apps/clock/public/icon.png" width="40" alt=""> | **O-Clock** | A clock in ten faces, eight timers, a stopwatch and an alarm |
| <img src="apps/network-monitor/public/icon.png" width="40" alt=""> | **O-System Monitor** | CPU, GPU, memory, network and storage for your machines |
| <img src="apps/quote-flow/public/icon.png" width="40" alt=""> | **O-Quote Flow** | A quote of the moment, with favourites and your own lines |
| <img src="apps/desk-exchange/public/icon.png" width="40" alt=""> | **O-Desk Exchange** | A fictional stock market: invented tickers, headlines and prices |
| <img src="apps/gold-tracker/public/icon.png" width="40" alt=""> | **O-Gold Tracker** | Live gold spot, Khmer weight conversion and a private purchase ledger |
| <img src="apps/o-map/public/icon.png" width="40" alt=""> | **O-Map** | Cambodia on the dash, with live traffic when you bring a key |
| <img src="apps/o-photos/public/icon.png" width="40" alt=""> | **O-Photos** | An Immich library on the dash, as a photo frame |
| <img src="apps/pixel-art/public/icon.png" width="40" alt=""> | **O-Pixel Art** | A glowing LED wall: animated scenes, and pixel art you draw yourself |
| <img src="apps/deck/public/icon.png" width="40" alt=""> | **O-Deck** | Big tiles that work your Mac: shortcuts, apps, volume, mic, screenshot, sleep |
| <img src="apps/dev-board/public/icon.png" width="40" alt=""> | **O-Dev Board** | GitHub at a glance: repos and their checks, pull requests, reviews and inbox |
| <img src="apps/phone-dock/public/icon.png" width="40" alt=""> | **O-Phone Dock** | Your phone on the dash: answer calls and act on notifications |

## Put it on your Car Thing

Your device needs [bridgething](https://bridgething.com) installed, with its companion app paired
to your phone. Then:

1. Open the **companion app** on your phone.
2. Go to the app store section and **add a source**.
3. Paste this url:

   ```
   https://ousachea.github.io/Ousa-Music-Player-v1/catalog.v1.json
   ```

4. Install the apps you want and open them from the device's launcher.

Updates show up in the same place. Music Player can also check for one under **Settings → Software
update**.

> Music Player and System Monitor ask for `net.proxy`. Music Player uses it for sharper album art
> (found by song when the source, like a browser tab, sends no album), missing artist names and explicit
> tags (all optional in its settings); System Monitor uses it to
> time its measurements.

> System Monitor also ships a desktop extension, which reads the computer your Car Thing is plugged
> into. Install it from the bridgething desktop app on that computer, which asks you to allow the
> exact system tools it runs.

## O-Music Player

Thirty-four player styles, all tinted by the album art, with music notes drifting up over them (**Display →
Floating notes**). Switch styles with **Mode** or in the settings; a small tag at the bottom names
the current one. Track changes cross-fade the blurred background, and Vinyl and CD swap in a new
record or disc. Anything you can tap to change a style's look, such as the record's label, the CD's hub and
slider, the tape-design key and the Polaroid's photo, lights up for a moment every so often so it gets found.
In Poster the album line, artist and timer slowly breathe together while a song plays: a small swell with a soft glow.

In Cover, CD, Flow, Pocket and Poster a long song title shrinks to fit rather than being cut off.

Car and Desk modes: triple-press the button under the wheel, double-press Mode, or tap Desk / Car under About in the settings. Car mode makes the title,
text and play buttons bigger, and keeps its own style, wheel, preset buttons, screen-off timer and night dimming, so
switching back to Desk brings back exactly how Desk was. The phone settings page sets Desk's values.

At power-on the player shows Starting… until it is up. If the Car Thing wasn't ready to serve it yet, it tries again on its
own rather than leaving the screen black. If the player itself crashes, it shows Restarting the player… with the
error underneath and keeps reloading, waiting longer each time; tap the screen to reload straight away.

Swiping left or right to skip moves the player with your finger, and it stretches against a little resistance
once you've dragged far enough to skip. Let go short of that and it springs back without skipping. Dragging a seek bar
never skips a track.

### 1. Cover

![Cover style](apps/MusicPlayerV1/screenshots/01-cover.jpg)

A phone lock screen layout: the art, the track, a progress bar, the transport and its own volume
slider. Options: **Panel behind the track**, **Volume slider**, **Art to the edge**, and **Art pulse**
with a tempo. Tap the cover to run the art to the edge and back, and tap the track's side, away from the
buttons and bars, to put the panel on or off.

### 2. Poster

![Poster style](docs/music-player/poster.jpg)

The artwork fills the screen with the track laid over it, a slowly turning play button, and a wavy
progress line that travels while the music runs.

### 3. Ambient

![Ambient style](docs/music-player/ambient.jpg)

Only the album's colours, drifting and swirling across the screen. The song's name shows when it starts and fades away; tap the
screen to bring the name and the buttons back for a few seconds. The presets work throughout.

### 4. Mosaic

![Mosaic style](docs/music-player/mosaic.jpg)

A wall of what has recently played, each cover once, newest nearest the middle, where the song playing
now is large and lit. Every few seconds a tile turns over to another cover, and the middle one slowly
pushes in and back. Tap it to play or pause.

### 5. Flow

![Flow style](docs/music-player/flow.jpg)

Cover flow: the current cover in the middle, up next to the right and just played to the left. Tap
the middle to play or pause, or a side cover to jump to it. With nothing queued, the buttons fill the
empty right side. **Background** is a dark wash of the album's colours, or black.

### 6. Polaroid

![Polaroid style](docs/music-player/polaroid.jpg)

The cover as an instant print, with the title written under it by hand, dropped at its own slight angle
for each track on a table tinted by the album. A print in each of the other frames lies in the pile under it, in
the order they come up. Tap the photo and it is shuffled to the bottom of the pile like a card, the next print
rising in its place: white, black, cream, or album, which takes the frame's colour from the cover (**Frame**).

### 7. Vinyl

![Vinyl style](docs/music-player/vinyl.jpg)

A record that turns while the track plays and holds its angle on pause. **Layout** has three
arrangements, and tapping the middle of the record steps through them:

- **Turntable**: the record on the platter, with a tonearm and the sleeve behind it. Touch the sleeve
  to bring it forward (**In front** in settings).
- **Sleeve**: the cover flat on one side, the record half pulled out of it.
- **Picture disc**: the cover pressed into the whole record, run off the edge of the screen, with a
  clear ring and a see-through hole. The track sits beside it under a centred clock, with a tick
  scrubber that pulses while playing and round transport buttons.

**Record colour** presses the disc in black, the album's colour, or a marble of its two colours.

### 8. CD

![CD style](docs/music-player/cd.jpg)

A disc in a cartridge, like a MiniDisc: screws in the corners, a slider carrying the cover and a black
hub. The disc takes the cover's colours with a metallic sheen (gold for a colourless cover) and turns
while the track plays. **Look** picks a frosted **White** shell or a smoked **Black** one; tap the hub
to switch. Tap the cover on the slider to print it across the disc instead: the slider slides away
and the shell takes the cover's colour; tap the disc to bring them back (**Disc**: Colour or Artwork). The clock sits above the song, with the progress bar and a three-part transport below.

### 9. Cassette

![Cassette style](docs/music-player/cassette.jpg)

A tape in a deck, in three designs (**Tape design**, or the fourth deck key):

- **Written**: a handwritten cream label with the rainbow band and a window onto the spools.
- **Printed**: the cover as a sticker label on a brushed metal shell.
- **Clear**: a see-through shell showing the spools, hubs and tape guides.

The whole tape is coloured from the cover, and each track gets its own pattern. The spools are the
progress bar: the left empties as the right fills. The play key latches down while playing.
**Artwork on the label** adds the cover to the written label.

### 10. Film strip

![Film strip style](docs/music-player/film-strip.jpg)

What has played runs past as frames on a strip of film, sprocket holes and all, with the song playing now
lit in the projector's gate in the middle.

### 11. Stereo

![Stereo style](docs/music-player/stereo.jpg)

A car head unit's dot matrix display across the whole screen, with a level meter, a scrolling
title, a line that steps through artist, album and time (tap it or **DISP**), shuffle and repeat
badges, and a volume readout on the display itself.

- **Display colour**: the album's colour, ice, amber, red, green, white, or rainbow. Tap the level
  meter to step through them.
- **Light or dark**: the glowing night display, a crisp daylight one with dark dots on pale glass, or
  **Auto** (light in the AM, dark in the PM, by the phone's clock). Tap the clock to switch.

### 12. Tuner

![Tuner style](docs/music-player/tuner.jpg)

An old radio: a red needle travels the FM scale as the song plays, the song is written on the station
card, and the buttons are ivory preset keys.

### 13. Dial

![Dial style](docs/music-player/dial.jpg)

A jog wheel beside a card. Progress runs round the dial as an arc in the album's colour, with the
cover turning in the middle and ten-second skip keys either side. The card shows scrolling lyrics
(or the album and track when there are none), and the transport underneath.

### 14. Jukebox

![Jukebox style](docs/music-player/jukebox.jpg)

What is playing sits under a lit arch in the album's colours, and what is queued on the phone shows as
the title strips of a jukebox selector. Tap a strip to play it. A source with no queue of its own, such
as a browser tab on the computer, shows what has recently played instead, where the latest can be tapped
to go back to it.

### 15. Pocket

![Pocket style](docs/music-player/pocket.jpg)

A pocket music player held sideways: a full-height screen with the cover, track and progress bar,
and a click wheel beside it. Turned upright, the screen stands above the wheel.

- **The wheel**: top opens the queue, left and right skip, bottom and centre play or pause, and
  dragging round the ring turns the volume, shown on the screen.
- **The screen**: tap it to show just the artwork, tap again to bring the track back.
- **Body colour**: silver, black, blue, pink, green, red, gold, or Album, which takes the cover's
  colour. Tap the dot in the screen's corner to step through them.

### 16. Handheld

![Handheld style](docs/music-player/handheld.jpg)

An old pocket console with a four shade green screen. The cover is sampled down to a few dozen pixels in
the four greens, the pad skips, A plays or pauses and B goes to the next song.

### 17. Pixel

![Pixel style](docs/music-player/pixel.jpg)

The cover taken down to 32 by 32 in a handheld's few colours, with the track in block letters and the
progress as a row of cells.

### 18. Dashboard

![Dashboard style](docs/music-player/dashboard.jpg)

The song as a car's instrument cluster: the big gauge's needle sweeps the length of the track, the
small one reads the volume, and the screen between them shows the cover, the title and an odometer of
the time played.

### 19. Speedometer

![Speedometer style](docs/music-player/speedometer.jpg)

One big sports car dial. The needle sweeps the song's length, the dial is marked in its minutes, and the
last stretch is the red line.

### 20. Night

![Night style](docs/music-player/night.jpg)

For driving after dark. Nothing is bright: a clock across the width of the screen leads, the track sits
under it, all in a dim tint of the cover's colour, and the cover is only a faint smear of its own colour behind them. The seek
bar and large outlined buttons share the bottom row, easy to hit without looking.

### 21. Lyrics

![Lyrics style](docs/music-player/lyrics.jpg)

Timed lyrics with the current line centred and filling with the album's colour as it's sung. Long
lines shrink rather than get cut. Tap a line to play from it; the wheel scrolls the words. Progress
runs as a hairline along the top. The art and track sit in a corner you pick (**Track corner**), and
plus and minus set the text size. Unsynced lyrics show as a page; with none, the art and track show
instead.

### 22. Typewriter

![Typewriter style](docs/music-player/typewriter.jpg)

Each song typed onto a sheet that runs the width of the screen, a letter at a time when it starts, with
the last few still on the page above, and the machine's round keys for the buttons.

### 23. Sheet music

![Sheet music style](docs/music-player/sheet-music.jpg)

The song engraved as a score: the title heads the page, the artist signs it, and a tune made from the song
runs across the staff, inked in as the song plays past each note.

### 24. Terminal

![Terminal style](docs/music-player/terminal.jpg)

The song printed on a green-on-black command line while code rains down the screen behind it non-stop,
the way it does in The Matrix. Each new song streams in under the last few, with an ASCII progress bar, a
cursor at the prompt, and bracketed commands for the buttons. The **[ green ]** key in the bottom right
trades the classic green for the cover's own colour, text and rain alike (**Text colour**).

### 25. Oscilloscope

![Oscilloscope style](docs/music-player/oscilloscope.jpg)

A green trace on a CRT with its graticule, made from the song and moving while it plays. Tap the screen
for an X-Y circle.

### 26. Split-flap

![Split-flap style](docs/music-player/split-flap.jpg)

The track on a departures board that fills the screen: the cells are as big as the title allows in up
to three rows, so a short title gets huge tiles. Each letter flips through the drum before it lands, in a
ripple from the left, whenever the song changes, and the time flips along with it. Khmer and other joined scripts
land whole rather than flipping.

### 27. Departures

![Departures style](docs/music-player/departures.jpg)

An airport board. The song playing is the flight boarding now, and what is queued on the phone lines up
under it, each due when the songs before it have played.

### 28. Neon

![Neon style](docs/music-player/neon.jpg)

The title bent in glowing tube on a dark brick wall, in the album's colours. It flickers on when the song
changes and buzzes now and then while it plays.

### 29. Vaporwave

![Vaporwave style](docs/music-player/vaporwave.jpg)

A striped sun behind a grid running to the horizon, a chrome title, and the cover in an old desktop
window.

### 30. Receipt

![Receipt style](docs/music-player/receipt.jpg)

Every song is printed on a till roll that fills the screen, with the time it came on, so what has
played stacks up above what is playing, one line each, with a song count and total time at the foot.
The torn edge stays at the bottom of the screen; drag the roll to read back. The roll lasts until the
app restarts.

### 31. Ticket

![Ticket style](docs/music-player/ticket.jpg)

The song as a concert ticket: the whole cover as a square poster, the title as the act, the artist as the venue, and a
stub with a seat and barcode made from the song. Tap the stub to tear it off; a new one grows back.

### 32. Postage stamp

![Postage stamp style](docs/music-player/stamp.jpg)

The cover as a perforated stamp on an airmail envelope, the artist as its country and the length as its
value, cancelled by a postmark with today's date.

### 33. Magazine

![Magazine style](docs/music-player/magazine.jpg)

The song as the front of a magazine: a masthead, the art full bleed, the title as the cover story, and the
artist, album and running time as the cover lines.

### 34. Comic

![Comic style](docs/music-player/comic.jpg)

The cover as a halftone comic panel, the title in a speech bubble, the artist in a caption box, and a burst
(POW!, BAM!, ZAP!) going off when the song changes. Tap the artwork for another word, and the burst moves to another corner. Turned upright, the
panel fills the width as a square with everything else stacked under it.

### The queue

![The queue](docs/music-player/queue.jpg)

Swipe up from the bottom edge for the phone's queue: what's playing, what's next and what just
played. Tap a row to skip to it. Swipe down or press Back to close; the queue slides back down the way it came.

An iPhone shares where you are in the list (song 13 of 73, say) but not the songs in it, so with one the
queue shows that position and what has played rather than what is coming up.

Along the top of the queue: **Like** hearts the song in your Spotify library, **Shuffle** and **Repeat**
(off, all, this song) set the phone's player, **Sleep** steps a timer through 15, 30 and 60 minutes and
off, after which the music pauses and the screen goes dark, and **Library** opens your library.

### Your library

Pull down from the top edge, tap **Library** in the queue, or tap **Browse your library** when nothing is
playing. It drops in from the top and slides back up when it closes. The library and liking need Spotify linked in the bridgething app on your phone. **Liked** lists what you have saved, **Browse** walks your playlists and folders, and **Search**
has an on-screen keyboard; on a Car Thing with voice turned on, hold the mic and say what to play. Tap
anything to play it. The wheel scrolls, Back steps out of a folder and then closes.

### Preset favourites

Set **Controls → Preset buttons** to **Favourites** and the four presets become shortcuts, the way the
original Car Thing used them: hold one for a second to save the playlist or album playing now, press it to
play that again. The wheel still plays, pauses and skips.

### Controls

| What you do | What happens |
| --- | --- |
| Preset button 1 | Previous track, or a saved favourite (see below) |
| Preset button 2 | Play or pause, or a saved favourite |
| Preset button 3 | Next track, or a saved favourite |
| Preset button 4 | Turn the screen a quarter: 0, 90, 180, 270, or a saved favourite |
| Hold a preset, in favourites mode | Save what's playing to it |
| Mode, the button past the presets | Cycle the player style in its numbered order: Cover, Poster, Ambient, Mosaic, Flow, Polaroid, Vinyl, CD, Cassette, Film strip, Stereo, Tuner, Dial, Jukebox, Pocket, Handheld, Pixel, Dashboard, Speedometer, Night, Lyrics, Typewriter, Sheet music, Terminal, Oscilloscope, Split-flap, Departures, Neon, Vaporwave, Receipt, Ticket, Stamp, Magazine, Comic |
| `5` on a keyboard | The same, for working against the dev server |
| Hold Mode | Back to the Car Thing's home screen (the style stays as it was) |
| Turn the wheel | Volume, or scrub the track — your choice in settings |
| Press the wheel once | Play or pause |
| Press it twice | Next track |
| Press it three times | Previous track |
| Hold the wheel | Like or unlike the song |
| Button under the wheel | Opens and closes settings |
| Double-press the button under the wheel | Shows or hides the on-screen buttons |
| Triple-press the button under the wheel | Switches between Car and Desk mode |
| Press the button under the wheel four times | Turns the screen off; any button, turn or touch wakes it |
| Tap the play button | Play or pause |
| Drag the progress bar | Seek |
| Swipe across the screen | Next track, or previous if you swipe the other way |
| Swipe up from the bottom edge | Open the queue |
| Swipe it back down, or Back | Close the queue |
| Pull down from the top edge | Open your library |

### When the phone drops

If the link to the phone blinks, the song stays on screen, paused, with a small **Reconnecting** note for up to
twenty seconds, rather than flashing the empty screen. Whenever a song is on screen with no phone connected, a
small **Phone not connected** note sits at the top. If no phone is connected at all, the screen says so, the
player asks the Car Thing to reconnect the default paired phone on its own (after 10, 30 and 60 seconds, then every
two minutes), and **Reconnect now** tries straight away. It never redials while a phone, or the desktop app, is
connected; the link itself belongs to the Car Thing and the phone.

### Screen orientation

Preset 4 (or **Display → Screen rotation**) turns the screen for a device mounted on its side. Each
style lays itself out for portrait rather than stretching, and the preset markers and swipes follow
the physical buttons.

### Settings

![Settings: the style picker, numbered and grouped](docs/music-player/settings.jpg)

Press the button under the wheel; it opens where you left it, section and scroll. Sections run down the left, each with an icon, and the one you pick fills the rest of
the screen; the wheel scrolls it. (Turned on its side, the sections become a row across the top.) Each style
tile carries a small picture of the style, and a setting that needs explaining has a line under it.

- **Style**: the thirty-four styles as a numbered grid, kin kept together under a heading for each group
  (Artwork, Records & tapes, Devices, On the road, Words, Screens, Signs, Paper), in the order Mode steps
  through them. Tap one to switch to it: the settings close so you see the
  style first, and next time they open on its own settings (backdrop, time remaining and the rest), or on
  the grid for a style with none; **All styles**, or the button under the wheel, goes back
- **Display**: on-screen buttons, dim in the dark (the light sensor turns the screen down to a glow at night), screen off after 5, 15 or 30 minutes paused, accent colour, HD album art, animations, floating notes, rotation
- **Controls**: what the wheel does, what the presets do (transport or favourites), seek step, the offer to hide the on-screen buttons, seek bar
  style and playhead dot. The seek bar comes as a plain line, a wave, lit cells, dots, a neon glow, a
  hand-drawn line, a chunky pill, a ruler, a heartbeat or running stripes, each tile showing what it looks
  like; Auto gives each style the one that suits it (the wave in Poster, the glow in Night and
  Jukebox, cells on Split-flap, the hand-drawn line on Polaroid). Button style draws previous, play and
  next as Round, Square, Outline, Glass, Pill or Minimal, again each tile showing the look; Auto keeps
  each style's own. Cover, Vinyl, CD, Cassette, Dial, Stereo, Flow, Pocket, Poster, Lyrics, Terminal
  and Handheld draw their own buttons and keep them

  ![Settings: Controls, with the seek bar and button style tiles](docs/music-player/settings-controls.jpg)

- **Clock**: position, size, 12/24 hour, seconds
- **Help**: every button, press, hold and swipe, and what it does
- **About**: check for updates, and the size of the album art that arrived. The installed version is
  under the About tab's name

A setting that only matters once another is on stays hidden until then: clock size with the clock on,
seek step with the wheel set to scrub, backdrop blur with a backdrop at all.

With the on-screen buttons off, small markers at the screen edge show what each preset does. Every
setting is also in the companion app, laid out the same way: the current style's settings first, help
behind each setting's name, and changes saved as you make them. The last change wins.

## O-Clock

![Digital face](apps/clock/screenshots/01-digital.jpg)

A clock, timers, a stopwatch and an alarm, one per preset.

- **1, the clock**: ten faces (Digital, Digital + Date, Minimal, Border, Flip, Analogue, Calendar,
  World, Binary, Word); the digital ones glow softly in your colour and roll each digit into place. Press 1 again or turn the wheel to change face.
- **2, timers**: Countdown, Circular, Bezel, Pomodoro, Interval, Kitchen, Preset and Multi.
- **3, stopwatch**: hundredths, with laps.
- **4, alarm**: set it, switch it on, and it survives a restart.

![Border face](apps/clock/screenshots/07-border.jpg)

![Analogue face](apps/clock/screenshots/02-analogue.jpg)

The wheel button opens settings for the current screen. Options include a flashing colon, face size
(up to Fill), screen rotation, **Light mode**, eight colour pairs, or **Follow the album art**. A now-playing strip
with previous, play and next sits along the bottom while music plays. Time comes from the phone.

![Stopwatch](apps/clock/screenshots/05-stopwatch.jpg)

## O-System Monitor

![System Monitor](apps/network-monitor/screenshots/01-dashboard.png)

A small hardware monitoring station: CPU, GPU, memory, network, storage and processes for the
machines around you, one at a time, on the Car Thing.

- **Home** shows the four that matter most for the device you're watching; a phone with no CPU data
  gets battery and storage in their place. **Home style** draws them as cards with bars; as rings, a
  gradient arc round each figure that eases to every new reading; or as widgets, tiles in their own
  colours with a soft light drifting slowly across each, network wide along the bottom and the disk
  as a row of slats. Swipe (the page follows your finger) or turn the wheel for more widgets: the weather with an animated sky,
  Claude Code's plan limits (the session and the week, used, left and when each resets, as its
  /usage shows them) with today and this week from its logs on the computer,
  a clock (digital, LED or analog), a calendar (month, week or day), what the phone is playing with
  its controls, an animated battery with its health and cycle count, the sun's day as a glowing arc,
  every core, the busiest apps, uptime, displays and any other drives. Tap the clock or the calendar
  to change its face. Cards and rings have the same pages after their first. Tap any card for more:
  the weather's next twelve hours, the sun's dawn, dusk and the moon, the calendar's month with week
  numbers, the music with a scrubber, the battery's history, Claude Code's split and the machine's
  every detail. A thin bar along the bottom edge marks the page, and Home keeps its page while you
  are away.
- **CPU, GPU, RAM, network and disk** each have their own screen, opened from their tile on Home; CPU shows every core, and DISK every
  drive with its space and read and write speed.
- **The gear** beside the clock reaches Processes (a radar of the busiest eight, or a list with share bars and trends), Devices, Settings and Debug, which shows the
  raw telemetry.
- A device that goes quiet shows **Offline** with how long ago it last reported, and a banner says so
  when it comes back.

**Live**, the default, shows the computer your Car Thing is plugged into. Install O-System Monitor in
the bridgething desktop app and allow its extension: it reads the machine and reports every one to
five seconds, as Refresh is set, while the app is on screen, and does nothing while it is not. Nothing
needs admin rights:

- **macOS:** CPU per core and load, memory as Activity Monitor counts it, GPU load, Wi-Fi or
  Ethernet speed and signal, drives with read and write speed, battery health, displays and the
  busiest processes. No temperatures, which macOS keeps behind admin rights.
- **Windows:** the same through one PowerShell that stays running, plus the live CPU clock, and for
  an NVIDIA card its temperature, clock, power and fan. No CPU temperature, which needs admin rights.
- **Linux:** the same from `/proc` and `/sys`, plus CPU, drive and GPU temperatures, which Linux
  does share; NVIDIA through `nvidia-smi`, AMD through its driver's files.

Phones cannot run the extension: an iPhone or Android agent would be an app of its own. Live also
lists the Car Thing's own link.

**Show on Home** in Settings turns each kind of information on or off: any reading, any widget.
What is hidden leaves Home in every style, and its own screen stays.

**Mock** runs four pretend machines (a Windows gaming PC, a MacBook, a Linux server that drops off
now and then, and an Android phone). Settings also choose the refresh rate, °C or °F, Mbps or MB/s,
and how much history the graphs keep.

### Controls

| What you do | What happens |
| --- | --- |
| Preset button 1 | Home; pressed again on Home, the next page of widgets |
| Preset button 2 | CPU |
| Preset button 3 | GPU |
| Preset button 4 | Turn the screen a quarter: 0, 90, 180, 270 |
| Mode | Next home style: cards, rings, widgets |
| Turn the wheel | Scroll a list or the widget pages, or step through the screens |
| Press the wheel | Hide or show the top bar and the margins; on a list, choose |
| Tap the gear | Processes, devices, settings and debug |
| Tap a tile on Home | That reading's own screen |
| Swipe across the screen | Next or previous screen |
| Back | The screen before |
| Tap the device name | Devices |

## O-Quote Flow

![Quote Flow](apps/quote-flow/screenshots/01-quote.png)

A full-screen quote that changes on a timer. The wheel moves through them, the heart saves
favourites, and 364 quotes ship across 14 categories. Add your own in the companion app, one per line
with the author after a dash or pipe.

## O-Desk Exchange

![Desk Exchange](apps/desk-exchange/screenshots/01-board.png)

A made-up stock market of twelve joke companies, with an index, a headline wire that actually moves
prices, a ticker tape, and breaking news pop-ups. Prices are computed from the clock, so they stay
consistent across restarts.

![Desk Exchange chart](apps/desk-exchange/screenshots/02-chart.png)

![Desk Exchange settings](apps/desk-exchange/screenshots/03-settings.png)

### Controls

| What you do | What happens |
| --- | --- |
| Preset button 1 | The board |
| Preset button 2 | The chart of the selected name |
| Preset button 3 | Add or drop the selected name from the watchlist |
| Preset button 4 | Hold the market where it is |
| Mode, the button past the presets | Swap between board and chart |
| Turn the wheel | Move through the names |
| Button under the wheel | Opens and closes settings |
| Tap a name | Its chart |

### Settings

Pace (0.5x to 4x), volatility, gain colour (green or red), default chart span, watchlist only, and
hiding the tape or wire. Everything in this app is invented.

## O-Gold Tracker

![Gold Tracker spot](apps/gold-tracker/screenshots/01-spot.png)

Live gold spot per troy ounce and per damlung, from gold-api.com by default (any JSON endpoint with a
USD `price` works). The 1H to 1M ranges are built from what the app has observed, so they fill in
over time.

![Unit converter](apps/gold-tracker/screenshots/02-converter.png)

A converter for li, hun, chi, damlung, grams and troy ounces at 24K, 22K, 18K or a custom purity, and
a private purchase ledger valued against live spot. Prices are spot estimates without dealer
premiums.

### Controls

| What you do | What happens |
| --- | --- |
| Preset button 1 | Spot |
| Preset button 2 | Unit converter |
| Preset button 3 | Purchases |
| Preset button 4 | Quick reference |
| Mode, the button past the presets | Next view |
| Turn the wheel | Change the window, the amount, or scroll the ledger |
| Press the wheel | Ask the provider for the price again |
| Button under the wheel | Opens and closes data settings |

### Settings

On the device: refresh interval, purity, default unit, clearing history. In the companion app: the
provider URL, API key and the ledger.

## O-Map

![O-Map](apps/o-map/screenshots/01-map.jpg)

OpenStreetMap of Cambodia, fetched through the phone. Drag to pan, wheel to zoom. Four map styles
(Streets, Minimal, Night, Plain) and optional TomTom live traffic with a free key from the companion
app.

### Controls

| What you do | What happens |
| --- | --- |
| Preset buttons 1-4 | Jump to Phnom Penh, Siem Reap, Sihanoukville or Battambang |
| Mode | The whole country |
| Turn the wheel | Zoom in and out |
| Drag the map | Pan |
| Button under the wheel | Opens and closes the settings |

## O-Photos

![O-Photos](apps/o-photos/screenshots/01-grid.jpg)

An Immich library as a photo frame. Set the server and API key in the companion app; requests go
through the phone. Browse Recent, Loved and Albums, filter by landscape or portrait, view details,
favourite, and run a slideshow with five transitions. Pictures are cached on the device, and a demo
library works without a key. Videos show their still only.

![The viewer](apps/o-photos/screenshots/02-viewer.jpg)

### Controls

| What you do | What happens |
| --- | --- |
| Preset button 1 | Recent |
| Preset button 2 | Loved |
| Preset button 3 | Albums |
| Preset button 4 | Turn the screen a quarter |
| Mode | Start or stop the slideshow |
| Turn the wheel | Scroll the grid, or move through the viewer |
| Space | Pause or resume the slideshow |
| I | What is known about the picture |
| Back | Out of the viewer, or into the settings |

## O-Pixel Art

![O-Pixel Art](apps/pixel-art/screenshots/01-fire.jpg)

A 32x19 glowing LED wall at thirty frames a second, with seven scenes: Fire, Plasma, Digital rain,
Starfield, Rain, Life and Clock.

![The scenes](apps/pixel-art/screenshots/02-scenes.jpg)

**Draw** (or preset 4) turns the wall into a canvas with a sixteen-colour palette. Your drawings join
the scenes and can be edited later. The companion app sets speed, glow and auto scene change. No
phone needed.

![Drawing](apps/pixel-art/screenshots/03-draw.jpg)

### Controls

| What you do | What happens |
| --- | --- |
| Turn the wheel, or swipe | Next or previous scene; while drawing, the next colour |
| Preset button 1 / 3 | Previous / next scene; while drawing, the colour before or after |
| Preset button 2 | Pause the scene; while drawing, the eraser |
| Preset button 4 | Draw, or edit the drawing on screen; while drawing, done |
| Mode, or the button under the wheel | All the scenes; while drawing, the button under the wheel is done |
| Touch | Show the scene's name and buttons |

## O-Deck

Big tiles that work the Mac your Car Thing is plugged into. Install it from the bridgething desktop app on that Mac
and allow its extension; the Car Thing can only run what the Mac lists for it.

![O-Deck Apps page](apps/deck/screenshots/01-apps.jpg)

- **Controls**: the song playing with its cover, transport and the Mac's volume (drag it or turn the wheel), beside
  two pages of nine that slide with your finger: mute mic, Bluetooth (with what is connected; a tap opens its settings), mute sound,
  screenshot, lock screen, Mission Control, keep awake, dark mode, show desktop, Wi-Fi (with its IP), battery,
  Focus, screen saver, quit app, brightness, empty Trash and sleep; the ones that switch something light up while
  on. Focus runs a shortcut called "Toggle Focus", since macOS has no command for it; dark mode, show desktop, quit
  app, brightness and empty Trash ask macOS once for permission
- **Shortcuts**: your own shortcuts from the Mac's Shortcuts app (not Apple's starters or untitled drafts), with
  search
- **Apps**: every installed app with its own icon, grouped by category or sorted A to Z or by last opened, with
  search on an on-screen keyboard. Opening one takes you to its keyboard shortcuts
- **Running**: the apps open on the Mac, the one in front in the middle; hold one for a second to quit it, or hold empty space for edit mode, where
  the apps wiggle with a close button each and Quit all closes the lot. Tap one to bring it forward and open its keyboard shortcuts, read from its own menus and laid out as a
  card per menu with their keys, narrowed by menu, a tap doing that one; Back, or the back button, returns to the
  apps. Reading menus needs Accessibility for bridgething, which macOS asks for once
- **Clipboard**: the text you copied lately, kept on the Mac in memory and never a password manager's, each with a
  Copy button on its left, and Clear on the left above them

Hold any tile to pin it; pinned ones lead their own list.

| Controls | Shortcuts | Running |
| --- | --- | --- |
| ![Controls](apps/deck/screenshots/02-controls.jpg) | ![Shortcuts](apps/deck/screenshots/03-shortcuts.jpg) | ![Running](apps/deck/screenshots/04-running.jpg) |

### Controls

| What you do | What happens |
| --- | --- |
| Preset buttons 1-4 | Controls, Shortcuts, Apps, Running |
| Mode | The next page, Clipboard included |
| Turn the wheel | The Mac's volume on Controls; scroll on the other pages |
| Tap a tile | Run it |
| Hold a tile | Pin it, or unpin it |

## O-Dev Board

GitHub at a glance, read on the Mac through the GitHub CLI signed in there (`gh auth login`), so no token lives on
the Car Thing. Install it from the bridgething desktop app and allow its extension.

- **Repos**: the repositories pushed to most lately, with the latest commit, its checks and open pull requests and
  issues
- **My PRs**: your open pull requests, with checks and review state
- **Reviews**: pull requests waiting on you
- **Inbox**: your notifications

It refreshes every two minutes, and the last board stays on the Car Thing, marked with its age, while the Mac is away.

### Controls

| What you do | What happens |
| --- | --- |
| Preset buttons 1-4 | Repos, My PRs, Reviews, Inbox |
| Mode | The next page |
| Turn the wheel | Move down the list |
| Press the wheel, or tap a row | Open it on the Mac |
| The refresh chip | Read GitHub again now |

## O-Phone Dock

Your phone's calls and notifications on the dash, with the song playing along the top. With nothing new, it shows a
big glowing clock, the date and the song instead.

- **Calls**: an incoming call takes the whole screen with the caller's name and number. Answer or decline it; once
  it is live, its timer runs, you can mute it or end it, and the wheel sets the volume
- **Notifications**: what your phone posts while the dock is open, newest first, each with its app and age. The
  selected one opens up to show the whole message and its actions, such as reply or mark as read, in the phone's own
  words. A notification cleared on the phone leaves the list too

The list starts empty each time the app opens, since the phone only sends what arrives after.

- **Simulate**: turn on Simulate calls and notifications in the app's settings to try it all without a phone.
  Buttons there play out an incoming call, an unknown number, a second caller during a call, the caller hanging up,
  a text, a long message, an email, a reminder with no actions, five notifications at once, and clearing it all.
  Answering, declining, muting, ending and the notification actions then work on the Car Thing as usual, but nothing
  reaches the phone, and a Simulating badge stays in the corner. Turning it off removes everything it made

### Controls

| What you do | What happens |
| --- | --- |
| Turn the wheel | Move down the notifications; the volume during a call |
| Preset 1 | The selected notification's first action; answer a ringing call |
| Preset 2 | Mute or unmute a live call |
| Preset 4 | The selected notification's second action; decline or end a call |
| Back | Back to the newest notification |
| Tap a row | Select it |

## Working on it

```sh
bun run dev <slug>                           # run one app against a connected Car Thing
bun run --cwd apps/MusicPlayerV1 sim         # the player in a desktop browser, no Car Thing needed
bun run --cwd apps/MusicPlayerV1 push        # build and install onto the device
bun run --cwd apps/MusicPlayerV1 typecheck   # types for src, settings and extension
bun run check                                # the whole gate: typecheck, build, bundle, catalog
bun run bump MusicPlayerV1 patch -m "note"   # move the version and open a changelog entry
```

`sim` starts a stand-in for the Car Thing with five made-up songs and drawn covers, plus the dev server pointed at it.
Play, pause, skip, seek, shuffle, the queue, the library and settings all work. Use the keyboard for the device's
buttons: `1`-`4` for the presets, `m` for Mode, `Escape` for Back, and a horizontal scroll for the wheel. Settings last
until the simulator stops.

| App | Dev server |
| --- | --- |
| O-Music Player | http://localhost:5173 |
| O-Clock | http://localhost:5174 |
| O-Desk Exchange | http://localhost:5175 |
| O-Gold Tracker | http://localhost:5176 |
| O-System Monitor | http://localhost:5177 |
| O-Quote Flow | http://localhost:5178 |
| O-Map | http://localhost:5179 |
| O-Photos | http://localhost:5180 |
| O-Pixel Art | http://localhost:5181 |

Pushing to main publishes the catalog. Published versions never change, so bump before shipping;
`check` refuses an unbumped change.

> `push` fails if the repository path contains spaces.

Every icon shares one look: a dark dotted tile and a glowing ring with a dot at its top right, filling
the tile to within a stroke of its edge, with the app's glyph inside in its own colour. `python3 tools/icons.py` draws them all into
`apps/<slug>/public` (it needs Google Chrome); add a new app's glyph and colour there. It renders at
256px because the device silently drops an icon over 64 KiB, and the app then shows in the launcher
without one.
