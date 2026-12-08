import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import { ContentImage, CottageIcon, FoundIcon, colors, iconSize, withAlpha } from '../../ui'

/* The found cottage as a medallion: its first photo in a round gold frame
   that bursts out of the light (it overshoots and settles), under a veil of
   that light which clears to show the picture, with one highlight crossing
   it afterwards and the picture easing back from a slight zoom. The seal of
   the find, the same gold badge the story wears, comes down on its lower
   edge a beat later. A cottage without a photo, or one the device cannot
   fetch in the field, keeps the house glyph on the frame's own surface:
   the picture is not shown at all until its bytes are in, so neither the
   placeholder nor the mark of a failed load ever covers the glyph. The
   screen owns the values and their timing; this only draws them. */

export type MedallionMotion = {
  /* 0 to 1 past an overshoot: the frame's burst. */
  pop: SharedValue<number>
  /* The veil of light over the picture, 1 to 0. */
  veil: SharedValue<number>
  /* 0 to 1 as the highlight crosses. */
  shine: SharedValue<number>
  /* 0 to 1 as the picture eases back from its zoom. */
  settle: SharedValue<number>
  /* 0 to 1 past an overshoot: the seal coming down. */
  seal: SharedValue<number>
}

export type DiscoveryMedallionProps = {
  size: number
  uri: string | null
  /* The picture's name for assistive tech. */
  label: string
  motion: MedallionMotion
}

/* The gold of the frame around the picture, and the hairline inside it. */
const FRAME = 5
export const MEDALLION_SEAL = 60
/* How far the seal hangs below the frame. */
export const SEAL_OVERHANG = MEDALLION_SEAL / 2 - FRAME
const POP_FROM = 0.5
const SEAL_FROM = 2.6
const SEAL_TILT = -0.42
const ZOOM = 1.14
/* The warm white of the light the cottage comes out of. */
const LIGHT = '#fff3cf'
const SHINE = [withAlpha(LIGHT, 0), withAlpha(LIGHT, 0.42), withAlpha(LIGHT, 0)] as const

export function DiscoveryMedallion({ size, uri, label, motion }: DiscoveryMedallionProps) {
  const { pop, veil, shine, settle, seal } = motion
  const inner = size - 2 * FRAME
  const [loaded, setLoaded] = useState(false)

  const frameMotion = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.value * 5),
    transform: [{ scale: interpolate(pop.value, [0, 1], [POP_FROM, 1]) }],
  }))
  const pictureMotion = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(settle.value, [0, 1], [ZOOM, 1]) }] }))
  const veilMotion = useAnimatedStyle(() => ({ opacity: veil.value }))
  const shineMotion = useAnimatedStyle(() => ({
    opacity: shine.value <= 0 || shine.value >= 1 ? 0 : 1,
    transform: [{ translateX: interpolate(shine.value, [0, 1], [-size, size]) }, { rotate: '18deg' }],
  }))
  const sealMotion = useAnimatedStyle(() => ({
    opacity: Math.min(1, seal.value * 4),
    transform: [{ scale: interpolate(seal.value, [0, 1], [SEAL_FROM, 1]) }, { rotate: `${interpolate(seal.value, [0, 1], [SEAL_TILT, 0])}rad` }],
  }))

  return (
    <View style={{ width: size, height: size + SEAL_OVERHANG }}>
      <Animated.View style={[styles.frame, { width: size, height: size, borderRadius: size / 2 }, frameMotion]}>
        <View style={[styles.picture, { width: inner, height: inner, borderRadius: inner / 2 }]} accessible accessibilityRole="image" accessibilityLabel={label}>
          <CottageIcon size={iconSize.emblem} weight="duotone" color={colors.accentStrong} />
          {uri ? (
            <Animated.View style={[StyleSheet.absoluteFill, pictureMotion, loaded ? null : styles.unseen]}>
              <ContentImage uri={uri} style={styles.photo} onLoad={() => setLoaded(true)} />
            </Animated.View>
          ) : null}
          <Animated.View pointerEvents="none" style={[styles.shine, { width: size * 0.5, height: size * 1.6, top: -size * 0.3, left: size * 0.25 - FRAME }, shineMotion]}>
            <LinearGradient colors={SHINE} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.veil, veilMotion]} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.hairline, { borderRadius: inner / 2 }]} />
        </View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.seal, { left: (size - MEDALLION_SEAL) / 2 }, sealMotion]}>
        <FoundIcon size={iconSize.hero} weight="fill" color={colors.accentInk} />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.accentBorder,
    backgroundColor: colors.accent,
  },
  picture: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.surfaceSoft,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  unseen: {
    opacity: 0,
  },
  shine: {
    position: 'absolute',
  },
  veil: {
    backgroundColor: LIGHT,
  },
  hairline: {
    borderWidth: 1,
    borderColor: withAlpha(colors.accentInk, 0.45),
  },
  seal: {
    position: 'absolute',
    bottom: 0,
    width: MEDALLION_SEAL,
    height: MEDALLION_SEAL,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: MEDALLION_SEAL / 2,
    borderWidth: 2,
    borderColor: colors.accentBorder,
    backgroundColor: colors.accent,
  },
})
