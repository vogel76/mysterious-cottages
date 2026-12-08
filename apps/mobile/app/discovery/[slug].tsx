import { useEffect, useRef } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { DiscoveryReveal } from '../../src/features/discovery/DiscoveryReveal'
import { useContent, useProgress } from '../../src/providers'

/* The discovery route: a transparent modal the code gate (the sheet or the
   scanner) puts in its own place the moment a cottage is found for the
   first time; the moment itself lives in DiscoveryReveal, and the tale
   replaces it from there. It only ever shows this session's latest find.
   Anything else that lands here (a link, a restored screen) is sent on:
   to the tale as a plain revisit when the cottage was found before, to
   the cottage's clue in the Atlas when it has not been found, to the
   Atlas when there is no such cottage. A development build replays the
   moment of any found cottage with `?replay=1`, for working on it. */
export default function DiscoveryScreen() {
  const router = useRouter()
  const { slug, replay } = useLocalSearchParams<{ slug: string; replay?: string }>()
  const { cottageBySlug } = useContent()
  const { foundSlugs, lastFound } = useProgress()
  const cottage = cottageBySlug(slug)
  const found = foundSlugs.has(slug)
  /* Decided once: a find made while this screen is up cannot happen, and
     nothing else may send the seeker away in the middle of the moment. */
  const fresh = useRef(lastFound?.slug === slug || (__DEV__ && replay === '1')).current

  useEffect(() => {
    if (!cottage) router.dismissTo('/')
    else if (!found) router.dismissTo({ pathname: '/', params: { focus: slug } })
    else if (!fresh) router.replace({ pathname: '/story/[slug]', params: { slug, unlocked: '0' } })
  }, [cottage, found, fresh, slug, router])

  if (!cottage || !found || !fresh) return null
  return <DiscoveryReveal cottage={cottage} />
}
