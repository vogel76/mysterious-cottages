/* The discovery's moment, in milliseconds from its start, which the screen
   gives once it is really on screen (DiscoveryReveal's gate).
   The light gathers for a little under a second (the phone ticks faster
   and faster, the plucks of the rise climb with it), then the cottage
   bursts out of it on the stamp; the seal comes down on the medallion a
   beat later and the words follow one by one, the count turning last,
   just before the way on to the tale. A touch anywhere jumps to the end
   of it; under reduced motion there is no gathering at all, only the end
   state fading in. The rise's plucks are written to these moments
   (art/sounds/synth.py, RISE_AT), so a change here is a change there. */

/* The find: the medallion's burst, the flash, the sparks, the stamp haptic
   and the chord. */
export const STAMP_MS = 950

/* The gathering's ticks, on the rise's second, fourth, sixth and eighth
   pluck, each gap shorter than the one before. */
export const TICKS_MS = [200, 510, 710, 840] as const

export const TIMELINE = {
  /* The seal coming down on the medallion, and the success haptic. */
  seal: STAMP_MS + 300,
  eyebrow: STAMP_MS + 220,
  title: STAMP_MS + 400,
  line: STAMP_MS + 600,
  progress: STAMP_MS + 820,
  /* The ring's sweep and the count turning to the new number. */
  count: STAMP_MS + 1250,
  action: STAMP_MS + 1650,
} as const

/* How long the sparks fly, the flash fades and the medallion's veil of
   light clears. */
export const BURST_MS = 1700
export const FLASH_MS = 560
export const VEIL_MS = 620
/* The highlight that crosses the medallion once the veil has cleared. */
export const SHINE_DELAY_MS = 520
export const SHINE_MS = 900
/* The picture easing back from a slight zoom. */
export const SETTLE_MS = 2600

/* The loops of the end state: the rays' full turn and the drift of the
   sparkles around the medallion. */
export const SPIN_MS = 48000
export const DRIFT_MS = 7000

/* A block of words rising into place. */
export const WORDS_MS = 420
/* The whole end state fading in under reduced motion. */
export const STILL_FADE_MS = 260
