import { useMemo } from 'react'
import { StyleSheet } from 'react-native'
import { Canvas, Circle, Group, PaintStyle, Path, Picture, RadialGradient, Rect, Skia, vec, type SkCanvas, type SkPaint, type SkPath } from '@shopify/react-native-skia'
import { useDerivedValue, type SharedValue } from 'react-native-reanimated'
import { colors, withAlpha } from '../../ui'

/* The light of a discovery, one Skia canvas under the words: the dark the
   moment happens in, motes of gold drawn in to a point of light while it
   gathers, and at the find a flash, two rings running out, a burst of
   sparks that fly to the edges of the screen and fall a little as they
   fade, and what stays afterwards: the rays turning slowly behind the
   medallion, a halo breathing around it and a few sparkles drifting up.
   Everything is centred on the medallion, whose place and radius the
   screen measures and hands over, and everything moves on the UI thread,
   off the six values the screen animates.

   The screen has to be there the instant the code is accepted, so the
   canvas is kept light to mount: the rays, the halo and the flash are a
   handful of nodes, and every particle (the motes, the rings, the sparks,
   the drifting sparkles, eighty-odd shapes) is drawn by one worklet into
   one picture per frame, instead of a node and two derived values each.
   Nothing here is random at run time: the sparks' ways are drawn once from
   a seeded generator, the same on every device. */

export type BurstMotion = {
  /* 0 to 1 while the light gathers. */
  charge: SharedValue<number>
  /* 0 to 1 from the find: the sparks' flight and the rings. */
  burst: SharedValue<number>
  /* The flash's opacity. */
  flash: SharedValue<number>
  /* 0 to 1 as the rays, the halo and the drifting sparkles come up. */
  glow: SharedValue<number>
  /* The two loops of the end state, 0 to 1 each. */
  spin: SharedValue<number>
  drift: SharedValue<number>
}

export type DiscoveryBurstProps = {
  width: number
  height: number
  /* The medallion's centre and radius, in the screen's points. */
  cx: number
  cy: number
  radius: number
  motion: BurstMotion
}

const TAU = Math.PI * 2
/* The warm white at the heart of the light. */
const LIGHT = '#fff3cf'
const TINTS = [colors.accentStrong, '#ffe08a', colors.ink, colors.accent] as const

/* How much of the dark falls over the screen beneath, on top of the
   backdrop colour the screen itself has. */
const DARK = 0.72

/* A four-pointed sparkle and a round mote, both drawn 28 units across at
   scale 1 (the mote half of that), centred on the origin. */
const UNIT = 28
const STAR = Skia.Path.MakeFromSVGString('M 0,-14 Q 2.2,-2.2 14,0 Q 2.2,2.2 0,14 Q -2.2,2.2 -14,0 Q -2.2,-2.2 0,-14 Z') ?? Skia.Path.Make()
const DOT = Skia.Path.MakeFromSVGString('M 0,-7 A 7,7 0 1,1 0,7 A 7,7 0 1,1 0,-7 Z') ?? Skia.Path.Make()

/* A small seeded generator (mulberry32): the same numbers on every run. */
function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* A spark of the burst: where it flies (an angle and a reach in medallion
   radii), how far it falls on the way, its size as a share of the radius,
   how late it leaves, how it turns and twinkles. */
type Spark = { angle: number; reach: number; fall: number; size: number; delay: number; phase: number; turn: number; tint: number; star: boolean }

const SPARKS: readonly Spark[] = (() => {
  const random = seeded(7)
  const count = 46
  return Array.from({ length: count }, (_, index) => ({
    angle: (index / count) * TAU + (random() - 0.5) * 0.5,
    reach: 1.0 + random() * 2.6,
    fall: 0.15 + random() * 0.8,
    size: 0.045 + random() * 0.085,
    delay: random() * 0.12,
    phase: random() * TAU,
    turn: (random() - 0.5) * 3,
    tint: Math.floor(random() * TINTS.length),
    star: random() < 0.72,
  }))
})()

/* A mote of the gathering: where it starts (an angle and a distance in
   radii), how far round it swirls on its way in, and how late it sets off. */
type Mote = { angle: number; start: number; swirl: number; size: number; delay: number; tint: number }

const MOTES: readonly Mote[] = (() => {
  const random = seeded(19)
  const count = 20
  return Array.from({ length: count }, (_, index) => ({
    angle: (index / count) * TAU + (random() - 0.5) * 0.6,
    start: 1.7 + random() * 1.9,
    swirl: 0.9 + random() * 0.8,
    size: 0.035 + random() * 0.045,
    delay: random() * 0.45,
    tint: Math.floor(random() * TINTS.length),
  }))
})()

/* A sparkle of the end state, drifting up beside the medallion: where it
   starts (in radii from the centre), how far it rises in a cycle, how many
   cycles it makes per loop and where in its cycle it begins. */
type Drifter = { x: number; y: number; travel: number; size: number; speed: number; phase: number; tint: number }

const DRIFTERS: readonly Drifter[] = (() => {
  const random = seeded(43)
  return Array.from({ length: 16 }, () => ({
    x: (random() - 0.5) * 3.6,
    y: -0.9 + random() * 2.9,
    travel: 0.7 + random() * 0.9,
    size: 0.03 + random() * 0.05,
    speed: random() < 0.6 ? 1 : 2,
    phase: random(),
    tint: Math.floor(random() * TINTS.length),
  }))
})()

/* A fan of rays around the origin: wedges from `inner` to `outer`, every
   second one narrower, each a sliver at its root. */
function fan(count: number, inner: number, outer: number, spread: number, offset: number): SkPath {
  const builder = Skia.PathBuilder.Make()
  for (let index = 0; index < count; index += 1) {
    const mid = offset + (index / count) * TAU
    const half = (Math.PI / count) * spread * (index % 2 === 0 ? 1 : 0.55)
    const root = half * 0.3
    builder
      .moveTo(Math.cos(mid - root) * inner, Math.sin(mid - root) * inner)
      .lineTo(Math.cos(mid - half) * outer, Math.sin(mid - half) * outer)
      .lineTo(Math.cos(mid + half) * outer, Math.sin(mid + half) * outer)
      .lineTo(Math.cos(mid + root) * inner, Math.sin(mid + root) * inner)
      .close()
  }
  return builder.detach()
}

/* One paint per tint and one for the rings, made once and shared with
   the worklet, which only changes their alpha (and the rings' width) on
   the UI thread, the one thread that ever draws with them. */
function tinted(color: string): SkPaint {
  const paint = Skia.Paint()
  paint.setAntiAlias(true)
  paint.setColor(Skia.Color(color))
  return paint
}
const PAINTS = TINTS.map(tinted)
const RING_PAINT = (() => {
  const paint = tinted(colors.accentStrong)
  paint.setStyle(PaintStyle.Stroke)
  return paint
})()
/* The two rings that run out from the find: the share of the burst each
   waits before leaving, and the share it takes to run out. */
const RINGS = [0, 0.09] as const
const RING_RUN = 0.5

/* One shape of the picture: placed, turned (radians), scaled and faded. */
function place(canvas: SkCanvas, shape: SkPath, paint: SkPaint, x: number, y: number, turn: number, scale: number, alpha: number) {
  'worklet'
  if (alpha <= 0.004 || scale <= 0) return
  paint.setAlphaf(Math.min(1, alpha))
  canvas.save()
  canvas.translate(x, y)
  if (turn !== 0) canvas.rotate((turn * 180) / Math.PI, 0, 0)
  canvas.scale(scale, scale)
  canvas.drawPath(shape, paint)
  canvas.restore()
}

export function DiscoveryBurst({ width, height, cx, cy, radius, motion }: DiscoveryBurstProps) {
  const { charge, burst, flash, glow, spin, drift } = motion
  /* As far as the farthest corner, so the rays and the flash reach it;
     and a span no smaller than that wherever the centre is, for what is
     drawn around the origin. */
  const reach = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy))
  const span = Math.hypot(width, height)
  const wide = useMemo(() => fan(14, radius * 1.02, reach, 0.62, 0), [radius, reach])
  const fine = useMemo(() => fan(9, radius * 1.02, reach, 0.34, 0.2), [radius, reach])
  /* Everything is drawn around the origin and moved to the medallion by
     one transform, so the medallion's place, which is known only after
     the first layout, is not in any worklet's closure. */
  const origin = useMemo(() => [{ translateX: cx }, { translateY: cy }], [cx, cy])

  const breath = useDerivedValue(() => 0.5 + 0.5 * Math.sin(drift.value * TAU))
  const wideTurn = useDerivedValue(() => [{ rotate: spin.value * TAU }])
  const fineTurn = useDerivedValue(() => [{ rotate: -spin.value * TAU }])
  const wideLight = useDerivedValue(() => glow.value * (0.78 + 0.22 * breath.value))
  const fineLight = useDerivedValue(() => glow.value * (0.75 - 0.25 * breath.value))
  const haloLight = useDerivedValue(() => glow.value * (0.7 + 0.3 * breath.value))

  /* The point the motes are drawn in to, growing as they arrive and gone
     the moment the cottage bursts out of it. */
  const core = useDerivedValue(() => [{ scale: 0.08 + 0.52 * charge.value * charge.value }])
  const coreLight = useDerivedValue(() => Math.min(1, charge.value * 1.6) * (1 - Math.min(1, burst.value * 5)))

  /* The particles, in the order they lie: the sparkles drifting up beside
     the medallion once the light is up, the motes drawn in while it
     gathers, the rings and the sparks of the find. Each kind is skipped
     outright while its value says it is not on screen. */
  const particles = useDerivedValue(() => {
    const recorder = Skia.PictureRecorder()
    const canvas = recorder.beginRecording(Skia.XYWHRect(-span, -span, 2 * span, 2 * span))
    const gathered = charge.value
    const flown = burst.value
    const lit = glow.value
    const unit = radius / UNIT

    if (lit > 0) {
      for (let index = 0; index < DRIFTERS.length; index += 1) {
        const drifter = DRIFTERS[index]
        const cycle = (drift.value * drifter.speed + drifter.phase) % 1
        const swell = Math.sin(Math.PI * cycle)
        place(
          canvas,
          STAR,
          PAINTS[drifter.tint],
          radius * (drifter.x + 0.1 * Math.sin(cycle * TAU + drifter.phase * 6)),
          radius * (drifter.y - drifter.travel * cycle),
          0,
          drifter.size * unit * (0.6 + 0.4 * swell),
          0.85 * lit * swell,
        )
      }
    }

    if (gathered > 0 && flown < 0.1) {
      const leaving = 1 - Math.min(1, flown * 10)
      for (let index = 0; index < MOTES.length; index += 1) {
        const mote = MOTES[index]
        const q = (gathered - mote.delay) / (1 - mote.delay)
        if (q <= 0) continue
        const drawn = Math.min(1, q) * Math.min(1, q)
        const distance = radius * mote.start * (1 - drawn)
        const angle = mote.angle + (1 - drawn) * mote.swirl
        const rise = Math.min(1, q / 0.2)
        const arrive = q > 0.88 ? Math.max(0, 1 - (q - 0.88) / 0.12) : 1
        place(canvas, STAR, PAINTS[mote.tint], Math.cos(angle) * distance, Math.sin(angle) * distance, 0, mote.size * unit * (1 - 0.45 * drawn), rise * arrive * leaving)
      }
    }

    if (flown > 0 && flown < 1) {
      for (let index = 0; index < RINGS.length; index += 1) {
        const t = (flown - RINGS[index]) / RING_RUN
        if (t <= 0 || t >= 1) continue
        RING_PAINT.setAlphaf(0.75 * (1 - t))
        RING_PAINT.setStrokeWidth(1 + 5 * (1 - t))
        canvas.drawCircle(0, 0, radius * (1 + 2.5 * (1 - (1 - t) * (1 - t) * (1 - t))), RING_PAINT)
      }
      for (let index = 0; index < SPARKS.length; index += 1) {
        const spark = SPARKS[index]
        const t = (flown - spark.delay) / (1 - spark.delay)
        if (t <= 0 || t >= 1) continue
        const out = 1 - (1 - t) * (1 - t) * (1 - t)
        const distance = radius * (0.8 + spark.reach * out)
        const rise = Math.min(1, t / 0.05)
        const fade = t < 0.35 ? 1 : 1 - (t - 0.35) / 0.65
        place(
          canvas,
          spark.star ? STAR : DOT,
          PAINTS[spark.tint],
          Math.cos(spark.angle) * distance,
          Math.sin(spark.angle) * distance + radius * spark.fall * t * t,
          spark.phase + spark.turn * t,
          spark.size * unit * (1 - 0.5 * t),
          rise * fade * (0.7 + 0.3 * Math.sin(t * 40 + spark.phase)),
        )
      }
    }
    return recorder.finishRecordingAsPicture()
  })

  return (
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Rect x={0} y={0} width={width} height={height} color={colors.page} opacity={DARK} />
      <Group transform={origin}>
        <Rect x={-span} y={-span} width={2 * span} height={2 * span} opacity={haloLight}>
          <RadialGradient c={vec(0, 0)} r={reach} colors={[withAlpha(colors.accent, 0.2), withAlpha(colors.accent, 0.06), withAlpha(colors.accent, 0)]} positions={[0, 0.5, 1]} />
        </Rect>
        <Group transform={wideTurn} opacity={wideLight}>
          <Path path={wide} blendMode="plus">
            <RadialGradient c={vec(0, 0)} r={reach} colors={[withAlpha(colors.accentStrong, 0.46), withAlpha(colors.accentStrong, 0.18), withAlpha(colors.accentStrong, 0.05), withAlpha(colors.accentStrong, 0)]} positions={[0, 0.3, 0.65, 1]} />
          </Path>
        </Group>
        <Group transform={fineTurn} opacity={fineLight}>
          <Path path={fine} blendMode="plus">
            <RadialGradient c={vec(0, 0)} r={reach} colors={[withAlpha(LIGHT, 0.4), withAlpha(colors.accentStrong, 0.14), withAlpha(colors.accentStrong, 0)]} positions={[0, 0.4, 1]} />
          </Path>
        </Group>
        <Circle cx={0} cy={0} r={radius * 2.3} opacity={haloLight}>
          <RadialGradient c={vec(0, 0)} r={radius * 2.3} colors={[withAlpha(colors.accentStrong, 0.62), withAlpha(colors.accent, 0.22), withAlpha(colors.accent, 0)]} positions={[0.36, 0.62, 1]} />
        </Circle>
        <Group transform={core} opacity={coreLight}>
          <Circle cx={0} cy={0} r={radius}>
            <RadialGradient c={vec(0, 0)} r={radius} colors={[LIGHT, withAlpha(colors.accentStrong, 0.55), withAlpha(colors.accent, 0)]} positions={[0, 0.4, 1]} />
          </Circle>
        </Group>
        <Picture picture={particles} />
        <Rect x={-span} y={-span} width={2 * span} height={2 * span} opacity={flash}>
          <RadialGradient c={vec(0, 0)} r={reach} colors={[LIGHT, withAlpha(colors.accentStrong, 0.6), withAlpha(colors.accent, 0)]} positions={[0, 0.34, 1]} />
        </Rect>
      </Group>
    </Canvas>
  )
}
