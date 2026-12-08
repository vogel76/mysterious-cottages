import { useCallback, useEffect, useRef } from 'react'
import { createAudioPlayer, type AudioPlayer } from 'expo-audio'
import { enterAudioSession } from '../../lib/audio'
import { releasePlayer } from '../../lib/sound-pool'
import { useSoundPrefs } from '../../lib/sounds-store'

/* The two sounds of a discovery, both synthesised (art/sounds/synth.py,
   assets/elf/sounds/CREDITS.md): the rise, a run of plucks climbing under
   the gathering light, and the find, a low thump under a chord of bells
   left to ring. They sit under the same switch in the preferences as the
   elf's sounds and on the same effects session (src/lib/audio.ts): quiet
   while the phone is on silent, never taking the audio from whatever else
   plays.

   Making a player is the slowest thing the moment of a discovery would
   have to do as it mounts, and the moment has to be on screen the instant
   the code is accepted. So the players are not the screen's own: they are
   made ahead, while the seeker is still at the code gate (the sheet or
   the scanner holds them from a beat after it opens), and the discovery's
   screen only takes hold of what is already there. They are shared and
   counted: made on the first hold, and let go a few seconds after the
   last one is dropped, long enough for the gate to hand over to the
   screen and for the chord to ring out under the tale that opens next,
   instead of being cut off with the screen. A discovery that comes
   without the gate having been open for that beat (a plaque's link
   carrying its code) makes them on the spot, which only delays the
   moment's start.

   The switch is read from the device once per launch, and this may be the
   first screen to ask: a sound called for before the answer is in waits
   for it for a moment, and is dropped if the answer is late, so a player
   who switched the sounds off never hears one. */

export type DiscoverySound = 'rise' | 'found'

const SOUNDS: Record<DiscoverySound, { module: number; volume: number }> = {
  rise: { module: require('../../../assets/elf/sounds/discovery-rise.wav'), volume: 0.7 },
  found: { module: require('../../../assets/elf/sounds/discovery-found.wav'), volume: 0.9 },
}

/* How long a sound waits for the switch to be read. */
const PATIENCE_MS = 200
/* How long the players outlive their last holder: longer than the chord. */
const LINGER_MS = 4000

const players = new Map<DiscoverySound, AudioPlayer>()
let holds = 0
let parting: ReturnType<typeof setTimeout> | null = null

function hold() {
  holds += 1
  if (parting) {
    clearTimeout(parting)
    parting = null
  }
  for (const sound of Object.keys(SOUNDS) as DiscoverySound[]) {
    if (players.has(sound)) continue
    const player = createAudioPlayer(SOUNDS[sound].module)
    player.volume = SOUNDS[sound].volume
    players.set(sound, player)
  }
}

function drop() {
  holds -= 1
  if (holds > 0 || parting) return
  parting = setTimeout(() => {
    parting = null
    players.forEach(releasePlayer)
    players.clear()
  }, LINGER_MS)
}

/* Holds the discovery's players while the caller is mounted and the
   sounds are on: at once, or from `afterMs` after that became true (the
   code gate gives its own opening a beat first). */
export function useDiscoverySoundsHeld(afterMs = 0) {
  const { enabled, loaded } = useSoundPrefs()
  useEffect(() => {
    if (!loaded || !enabled) return
    if (afterMs <= 0) {
      hold()
      return drop
    }
    let held = false
    const timer = setTimeout(() => {
      held = true
      hold()
    }, afterMs)
    return () => {
      clearTimeout(timer)
      if (held) drop()
    }
  }, [enabled, loaded, afterMs])
}

function sound(name: DiscoverySound) {
  const player = players.get(name)
  if (!player) return
  void enterAudioSession('effects').then(() => {
    /* The players may have been let go while the session was coming. */
    if (players.get(name) !== player) return
    void player.seekTo(0).then(() => player.play())
  })
}

/* The discovery screen's sounds: holds the players for as long as it is
   up, enters the effects session as it mounts, so the rise does not wait
   for it, and returns the way to play one. */
export function useDiscoverySounds(): (sound: DiscoverySound) => void {
  const { enabled, loaded } = useSoundPrefs()
  useDiscoverySoundsHeld()
  useEffect(() => {
    if (loaded && enabled) void enterAudioSession('effects')
  }, [loaded, enabled])

  const latest = useRef({ enabled, loaded })
  latest.current = { enabled, loaded }
  const waiting = useRef<{ name: DiscoverySound; at: number } | null>(null)

  useEffect(() => {
    const held = waiting.current
    if (!loaded || !held) return
    waiting.current = null
    /* The players were made by the hold above, whose effect runs first. */
    if (enabled && Date.now() - held.at <= PATIENCE_MS) sound(held.name)
  }, [loaded, enabled])

  return useCallback((name: DiscoverySound) => {
    if (!latest.current.loaded) waiting.current = { name, at: Date.now() }
    else if (latest.current.enabled) sound(name)
  }, [])
}
