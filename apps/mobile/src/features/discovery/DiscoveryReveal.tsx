import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BackHandler, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { useAnimatedStyle, useFrameCallback, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useFocusEffect, useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { nextLevel, type Cottage } from '@chatynkowo/core'
import { announce } from '../../lib/announce'
import { content } from '../../lib/content'
import { haptic } from '../../lib/haptics'
import { useContent, useProgress } from '../../providers'
import { Button, EASING, SPRINGS, Text, colors, readable, space, useReadablePadding, useReducedMotion } from '../../ui'
import { DiscoveryBurst } from './DiscoveryBurst'
import { DiscoveryMedallion } from './DiscoveryMedallion'
import { DiscoveryProgress } from './DiscoveryProgress'
import { BURST_MS, DRIFT_MS, FLASH_MS, SETTLE_MS, SHINE_DELAY_MS, SHINE_MS, SPIN_MS, STAMP_MS, TICKS_MS, TIMELINE, VEIL_MS, WORDS_MS } from './timeline'
import { useDiscoverySounds } from './useDiscoverySounds'

/* The moment a cottage is found, between the accepted code and the tale:
   the whole screen goes dark, light gathers to a point while the phone
   ticks faster and faster, and the cottage bursts out of it as a gold
   medallion with its photo, in a flash, a shower of sparks and a chord,
   under the stamp of the haptic engine. The seal comes down on it, the
   cottage's name and the unlocked line rise in, the expedition's count
   turns to its new number (with the level this find earned, when it
   earned one), and one button leads on to the tale, which opens with its
   own ceremony. The light is one Skia canvas (DiscoveryBurst), the
   medallion and the count are views (DiscoveryMedallion,
   DiscoveryProgress); this screen owns the timeline (timeline.ts): the
   values those draw from, the haptics and the two sounds.

   The timeline does not start when the screen is rendered but when it is
   really there: once the medallion's place is laid out and the UI thread
   has drawn a few frames in a row without a hitch. What moves on the UI
   thread and what is timed in JavaScript (the haptics, the sounds, the
   count) leave together from that one instant, so a slow mount on an old
   phone only delays the moment and never lets its halves drift apart.

   A touch anywhere, or Android's back, jumps to the end of the moment (the
   find is still sounded and felt, once); only the button leaves it. Under
   reduced motion nothing gathers or flies: the end state is simply there,
   with the chord and one haptic. */

const MEDALLION_MAX = 260
const MEDALLION_MIN = 148
/* The medallion's share of the window's height, so the words and the count
   fit under it on a short screen. */
const MEDALLION_HEIGHT_SHARE = 0.3
/* From the seal's start to its first touch of the medallion, where the
   success haptic belongs. */
const SEAL_LAND_MS = 130
const FLASH_PEAK = 0.92
const FLASH_IN_MS = 70
const GLOW_MS = 520
/* The jump to the end of the moment. */
const SKIP_MS = 200
const SKIP_FLASH = 0.5
/* The timeline leaves after this many frames in a row no further apart
   than this; a screen that never gets them leaves anyway, this long after
   it was laid out. */
const FLOWING_FRAMES = 3
const FLOWING_GAP_MS = 40
const START_PATIENCE_MS = 700

/* A block of words rising into place as its value goes from 0 to 1. */
function Rise({ value, grow = 0, style, pointerEvents, children }: { value: SharedValue<number>; grow?: number; style?: StyleProp<ViewStyle>; pointerEvents?: 'auto' | 'none'; children: ReactNode }) {
  const motion = useAnimatedStyle(() => ({
    opacity: value.value,
    transform: [{ translateY: (1 - value.value) * space.lg }, { scale: 1 - grow * (1 - value.value) }],
  }))
  return (
    <Animated.View pointerEvents={pointerEvents} style={[style, motion]}>
      {children}
    </Animated.View>
  )
}

export function DiscoveryReveal({ cottage }: { cottage: Cottage }) {
  const { t } = useTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const sides = useReadablePadding(space.xl)
  const { width, height } = useWindowDimensions()
  const reduceMotion = useReducedMotion()
  const { state, foundCount, celebration } = useProgress()
  const { rewards, total } = useContent()
  const play = useDiscoverySounds()

  /* The count shows the number before this find until the timeline turns
     it; the button takes a touch only once it is there. */
  const [counted, setCounted] = useState(reduceMotion)
  const [settled, setSettled] = useState(reduceMotion)

  const upcoming = useMemo(() => {
    const next = nextLevel(state, rewards.levels, total)
    return next ? { name: next.level.name, remaining: next.remaining } : null
  }, [state, rewards.levels, total])
  /* The level earned last waits in the celebration queue for the tale to
     close; its name is told here already. */
  const earned = celebration.length ? celebration[celebration.length - 1] : null
  const reward = earned ? (rewards.levels.find((level) => level.id === earned)?.name ?? earned) : null

  const size = Math.round(Math.min(MEDALLION_MAX, Math.max(MEDALLION_MIN, Math.min(width - 4 * space.xl, height * MEDALLION_HEIGHT_SHARE))))

  /* Where the medallion landed in the screen: the canvas centres on it.
     The stage is laid out in the column and the medallion in the stage, so
     the two offsets add up; until both are known the light gathers where
     the medallion usually is. */
  const [stage, setStage] = useState<{ x: number; y: number } | null>(null)
  const [slot, setSlot] = useState<{ x: number; y: number } | null>(null)
  const onStageLayout = useCallback((event: LayoutChangeEvent) => {
    const { x, y } = event.nativeEvent.layout
    setStage((current) => (current && current.x === x && current.y === y ? current : { x, y }))
  }, [])
  const onSlotLayout = useCallback((event: LayoutChangeEvent) => {
    const { x, y } = event.nativeEvent.layout
    setSlot((current) => (current && current.x === x && current.y === y ? current : { x, y }))
  }, [])
  const placed = stage !== null && slot !== null
  const cx = stage && slot ? stage.x + slot.x + size / 2 : width / 2
  const cy = stage && slot ? stage.y + slot.y + size / 2 : height * 0.36

  /* The end state is where every value starts under reduced motion. */
  const still = reduceMotion ? 1 : 0
  const charge = useSharedValue(0)
  const burst = useSharedValue(still)
  const flash = useSharedValue(0)
  const glow = useSharedValue(still)
  const spin = useSharedValue(0)
  const drift = useSharedValue(0)
  const pop = useSharedValue(still)
  const veil = useSharedValue(1 - still)
  const shine = useSharedValue(still)
  const settle = useSharedValue(still)
  const seal = useSharedValue(still)
  const eyebrow = useSharedValue(still)
  const title = useSharedValue(still)
  const line = useSharedValue(still)
  const progress = useSharedValue(still)
  const action = useSharedValue(still)

  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  /* The find has been sounded and felt; the success haptic has been given;
     the moment has reached its end (by itself or by a touch). */
  const stamped = useRef(false)
  const praised = useRef(false)
  const finished = useRef(reduceMotion)

  /* Read by the timeline, which starts once: the latest sound pool. */
  const playRef = useRef(play)
  playRef.current = play

  const announced = useRef(false)
  useEffect(() => {
    if (announced.current) return
    announced.current = true
    announce(t('mobile:discovery.aria', { title: cottage.title, found: foundCount, total }))
  }, [t, cottage.title, foundCount, total])

  /* What does not wait for the timeline: the two slow loops of the end
     state, and, under reduced motion, the find itself, sounded and felt
     once over the end state. */
  useEffect(() => {
    if (reduceMotion) {
      stamped.current = true
      praised.current = true
      playRef.current('found')
      haptic('success')
      return
    }
    spin.value = withRepeat(withTiming(1, { duration: SPIN_MS, easing: EASING.linear }), -1, false)
    drift.value = withRepeat(withTiming(1, { duration: DRIFT_MS, easing: EASING.linear }), -1, false)
    /* Once, for the screen's life: the shared values are the same objects
       throughout, and whether motion is reduced does not change under an
       open screen. */
  }, [])

  /* The timeline, from its first instant: everything on the UI thread is
     handed over in one go, and the haptics, the sounds and the count are
     timed from the same instant. It leaves once, and not at all after a
     touch has already taken the moment to its end. */
  const begun = useRef(false)
  const begin = useCallback(() => {
    if (begun.current || finished.current) return
    begun.current = true
    const at = (ms: number, run: () => void) => {
      timers.current.push(setTimeout(run, ms))
    }
    const words = (value: SharedValue<number>, ms: number) => {
      value.value = withDelay(ms, withTiming(1, { duration: WORDS_MS, easing: EASING.out }))
    }

    charge.value = withTiming(1, { duration: STAMP_MS, easing: EASING.linear })
    burst.value = withDelay(STAMP_MS, withTiming(1, { duration: BURST_MS, easing: EASING.linear }))
    flash.value = withDelay(STAMP_MS, withSequence(withTiming(FLASH_PEAK, { duration: FLASH_IN_MS }), withTiming(0, { duration: FLASH_MS, easing: EASING.out })))
    glow.value = withDelay(STAMP_MS, withTiming(1, { duration: GLOW_MS, easing: EASING.out }))
    pop.value = withDelay(STAMP_MS, withSpring(1, SPRINGS.pop))
    veil.value = withDelay(STAMP_MS + FLASH_IN_MS, withTiming(0, { duration: VEIL_MS, easing: EASING.out }))
    shine.value = withDelay(STAMP_MS + SHINE_DELAY_MS, withTiming(1, { duration: SHINE_MS, easing: EASING.inOut }))
    settle.value = withDelay(STAMP_MS, withTiming(1, { duration: SETTLE_MS, easing: EASING.out }))
    seal.value = withDelay(TIMELINE.seal, withSpring(1, SPRINGS.pop))
    words(eyebrow, TIMELINE.eyebrow)
    words(title, TIMELINE.title)
    words(line, TIMELINE.line)
    words(progress, TIMELINE.progress)
    words(action, TIMELINE.action)

    playRef.current('rise')
    TICKS_MS.forEach((ms) => at(ms, () => haptic('tick')))
    at(STAMP_MS, () => {
      stamped.current = true
      haptic('stamp')
      playRef.current('found')
    })
    at(TIMELINE.seal + SEAL_LAND_MS, () => {
      praised.current = true
      haptic('success')
    })
    at(TIMELINE.count, () => setCounted(true))
    at(TIMELINE.action, () => {
      finished.current = true
      setSettled(true)
    })
  }, [charge, burst, flash, glow, pop, veil, shine, settle, seal, eyebrow, title, line, progress, action])

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout)
      timers.current = []
    },
    [],
  )

  /* The gate: on the UI thread, frames are counted from the moment the
     medallion's place is known, and the timeline leaves on the first run
     of them that flows. The patience below is for a device that never
     gives such a run. */
  const laid = useSharedValue(false)
  const flowing = useSharedValue(0)
  const gate = useFrameCallback((frame) => {
    if (!laid.value || flowing.value < 0) return
    const gap = frame.timeSincePreviousFrame
    flowing.value = gap !== null && gap <= FLOWING_GAP_MS ? flowing.value + 1 : 0
    if (flowing.value >= FLOWING_FRAMES) {
      flowing.value = -1
      scheduleOnRN(begin)
    }
  }, !reduceMotion)
  useEffect(() => {
    if (reduceMotion || !placed) return
    laid.value = true
    const patience = setTimeout(begin, START_PATIENCE_MS)
    return () => clearTimeout(patience)
  }, [reduceMotion, placed, laid, begin])
  /* The gate has nothing to count once the timeline has left or a touch
     has ended the moment. */
  useEffect(() => {
    if (settled || counted) gate.setActive(false)
  }, [settled, counted, gate])

  /* A touch during the moment: straight to its end. What had not happened
     yet is given in one go (the chord, one haptic), what was already in
     flight (the sparks, the rays coming up) is left to finish. */
  const skip = useCallback(() => {
    if (finished.current) return
    finished.current = true
    timers.current.forEach(clearTimeout)
    timers.current = []
    const quick = { duration: SKIP_MS, easing: EASING.out }
    if (!stamped.current) {
      stamped.current = true
      playRef.current('found')
      charge.value = 1
      burst.value = 1
      flash.value = withSequence(withTiming(SKIP_FLASH, { duration: FLASH_IN_MS }), withTiming(0, { duration: FLASH_MS, easing: EASING.out }))
      glow.value = withTiming(1, quick)
      pop.value = withSpring(1, SPRINGS.snappy)
      settle.value = withTiming(1, { duration: SETTLE_MS / 2, easing: EASING.out })
    }
    if (!praised.current) {
      praised.current = true
      haptic('success')
    }
    veil.value = withTiming(0, quick)
    shine.value = 1
    seal.value = withSpring(1, SPRINGS.snappy)
    for (const value of [eyebrow, title, line, progress, action]) value.value = withTiming(1, quick)
    setCounted(true)
    setSettled(true)
  }, [charge, burst, flash, glow, pop, settle, veil, shine, seal, eyebrow, title, line, progress, action])

  /* One navigation, however many touches: the tale takes this screen's
     place and opens with its ceremony. */
  const leaving = useRef(false)
  const open = useCallback(() => {
    if (leaving.current) return
    leaving.current = true
    router.replace({ pathname: '/story/[slug]', params: { slug: cottage.slug, unlocked: '1' } })
  }, [router, cottage.slug])

  /* Android back does what a touch does while the moment runs, and what
     the button does after it: a find is never backed out of. */
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (finished.current) open()
        else skip()
        return true
      })
      return () => subscription.remove()
    }, [open, skip]),
  )

  const photo = content.storyPhotos(cottage)[0] ?? null

  return (
    <View style={styles.screen} accessibilityViewIsModal>
      <DiscoveryBurst width={width} height={height} cx={cx} cy={cy} radius={size / 2} motion={{ charge, burst, flash, glow, spin, drift }} />
      <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={styles.scroll} bounces={false} showsVerticalScrollIndicator={false}>
        <Pressable accessible={false} onPress={skip} style={[styles.column, sides, { minHeight: height, paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.lg }]}>
          <View style={[styles.stage, readable]} onLayout={onStageLayout}>
            <Rise value={eyebrow}>
              <Text variant="eyebrow" align="center">
                {t('mobile:discovery.eyebrow')}
              </Text>
            </Rise>
            <View onLayout={onSlotLayout}>
              <DiscoveryMedallion size={size} uri={photo} label={t('story.photoAlt', { title: cottage.title })} motion={{ pop, veil, shine, settle, seal }} />
            </View>
            <Rise value={title} grow={0.1} style={styles.words}>
              <Text variant="display" align="center" accessibilityRole="header" numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.75}>
                {cottage.title}
              </Text>
            </Rise>
            <Rise value={line} style={styles.words}>
              <Text tone="success" weight="semibold" align="center">
                {t('story.unlocked')}
              </Text>
            </Rise>
            {total > 0 ? (
              <Rise value={progress} style={styles.words}>
                <DiscoveryProgress found={foundCount} total={total} counted={counted} upcoming={upcoming} reward={reward} />
              </Rise>
            ) : null}
          </View>
          <Rise value={action} pointerEvents={settled ? 'auto' : 'none'} style={readable}>
            <Button variant="primary" block onPress={open}>
              {t('mobile:atlas.story')}
            </Button>
          </Rise>
        </Pressable>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.backdrop,
  },
  scroll: {
    flexGrow: 1,
  },
  column: {
    flexGrow: 1,
  },
  stage: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    paddingBottom: space.xl,
  },
  words: {
    alignSelf: 'stretch',
  },
})
