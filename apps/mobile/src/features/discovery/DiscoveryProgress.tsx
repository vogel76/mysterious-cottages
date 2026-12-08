import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import { ChronicleIcon, CrossfadeText, EASING, ProgressRing, ReduceMotion, SPRINGS, Text, colors, iconSize, radius, space } from '../../ui'

/* What the find did to the expedition: the ring of cottages found out of
   all of them, shown first as it was a moment ago and then turning to the
   new count (the arc sweeps on, the ring bumps, a "+1" rises off it), the
   count in words, how far the next level is, and, when this very find
   earned a level, its name in gold (the reward's own card still follows
   the tale). The same lines the Atlas's quest card speaks, so the two
   never disagree. */

export type DiscoveryProgressProps = {
  found: number
  total: number
  /* False while the ring still shows the count before this find. */
  counted: boolean
  upcoming: { name: string; remaining: number } | null
  /* The level this find earned, when it earned one. */
  reward: string | null
}

const RING = 56
const BUMP = 1.14
const BUMP_MS = 140
const PLUS_RISE = 26
const PLUS_MS = 1100
/* The reward's line follows the count by a beat. */
const REWARD_DELAY_MS = 260

export function DiscoveryProgress({ found, total, counted, upcoming, reward }: DiscoveryProgressProps) {
  const { t } = useTranslation()
  const shown = counted ? found : Math.max(0, found - 1)

  const bump = useSharedValue(1)
  /* 0 at rest; 0 to 1 as the "+1" rises and fades. */
  const plus = useSharedValue(0)
  const prize = useSharedValue(0)
  useEffect(() => {
    if (!counted) return
    bump.value = withSequence(withTiming(BUMP, { duration: BUMP_MS, easing: EASING.out, reduceMotion: ReduceMotion.System }), withSpring(1, SPRINGS.gentle))
    plus.value = withTiming(1, { duration: PLUS_MS, easing: EASING.out, reduceMotion: ReduceMotion.System })
    prize.value = withDelay(REWARD_DELAY_MS, withSpring(1, SPRINGS.pop))
  }, [counted, bump, plus, prize])

  const ringMotion = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }))
  const plusMotion = useAnimatedStyle(() => ({
    opacity: plus.value <= 0 || plus.value >= 1 ? 0 : interpolate(plus.value, [0, 0.15, 0.6, 1], [0, 1, 1, 0]),
    transform: [{ translateY: -PLUS_RISE * plus.value }],
  }))
  const prizeMotion = useAnimatedStyle(() => ({
    opacity: Math.min(1, prize.value * 3),
    transform: [{ scale: interpolate(prize.value, [0, 1], [0.8, 1]) }],
  }))

  return (
    <View style={styles.card} accessible accessibilityLabel={t('mobile:kronika.progressAria', { found, total })}>
      <View style={styles.row}>
        <View>
          <Animated.View style={ringMotion}>
            <ProgressRing size={RING} value={shown} max={total} label={String(shown)} decorative />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[styles.plus, plusMotion]}>
            <Text variant="heading" tone="accent">
              +1
            </Text>
          </Animated.View>
        </View>
        <View style={styles.words}>
          <CrossfadeText value={t('mobile:atlas.progress', { found: shown, total })} weight="bold" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} />
          <Text variant="small" tone="soft" numberOfLines={2}>
            {upcoming ? t('quest.nextLevel', { name: upcoming.name, count: upcoming.remaining }) : t('quest.allFound')}
          </Text>
        </View>
      </View>
      {reward ? (
        <Animated.View style={[styles.prize, prizeMotion]}>
          <ChronicleIcon size={iconSize.md} weight="fill" color={colors.accentStrong} />
          <Text tone="accent" weight="bold" numberOfLines={2} style={styles.prizeText}>
            {t('achievement.newReward', { name: reward })}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.card,
    backgroundColor: colors.ghost,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  words: {
    flex: 1,
    gap: 2,
  },
  plus: {
    position: 'absolute',
    top: -space.sm,
    right: -space.md,
  },
  prize: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineStrong,
  },
  prizeText: {
    flexShrink: 1,
  },
})
