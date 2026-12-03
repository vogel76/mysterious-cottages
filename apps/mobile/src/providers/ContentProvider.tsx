import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ATTEMPT_TIMEOUT_MS, CACHE_MAX_AGE_MS, fallbackRewards, isFresh, withTimeout, type CodeLookup, type Cottage, type RewardsConfig } from '@chatynkowo/core'
import { toLanguage, type Language } from '../i18n'
import type { BootResult } from '../lib/bootstrap'
import { content, contentUrl, loadCodeLookupCached, loadCottagesCached, loadRewardsCached, type CachedEntries } from '../lib/content'
import { prefetchContent } from '../ui'
import { useForeground, useOnline, useReconnect } from './NetworkProvider'

/* The published content in the current language: cottages with their
   stories, the reward config and the code lookup, served from the offline
   cache first and refreshed in the background. The first render already
   holds what bootstrap() read from the cache, so a later launch never
   flashes an empty Atlas. Screens read from here and never fetch on their
   own; connectivity is read through useOnline() so a network flap does not
   re-render every consumer. The age of what is held is read at the cold
   start and again on every return to the app, which a phone keeps alive
   for days. */

export type ContentStatus = 'loading' | 'ready' | 'error'

export type ContentValue = {
  language: Language
  cottages: Cottage[]
  rewards: RewardsConfig
  lookup: CodeLookup | null
  /* The code lookup on its own: the code sheet holds a typed code while it
     is loading and offers a retry when it failed. */
  lookupStatus: ContentStatus
  /* Number of published cottages: the ranking's denominator and the final
     reward's threshold. */
  total: number
  status: ContentStatus
  /* The cottages on screen came from the cache and are older than their max
     age; a refresh is under way if the network allows it. */
  stale: boolean
  /* `force` skips the freshness check (pull to refresh). */
  refresh: (options?: { force?: boolean }) => Promise<void>
  refreshLookup: () => Promise<void>
  /* The site asked again for the code lookup or the cottages, whatever the
     cached copy's age: the code gate's second look before it turns a code
     away. True when what the app holds now left the site in this call or
     within the last minute (such a copy is taken at its word, so a run of
     wrong codes costs one request); false offline, and when the site did
     not answer in time. Resolves once the app has rendered with the
     answer, so a caller can act on it at once. */
  reload: (kind: 'cottages' | 'lookup') => Promise<boolean>
  cottageBySlug: (slug: string) => Cottage | undefined
  /* Warms the image cache with the photos of the given cottages; the
     progress provider passes the found ones. */
  prefetchStoryPhotos: (slugs: Iterable<string>) => void
}

type Kind = 'cottages' | 'rewards' | 'lookup'

const ALL_KINDS: Kind[] = ['cottages', 'rewards', 'lookup']
const MAX_AGE_MS: Record<Kind, number> = {
  cottages: CACHE_MAX_AGE_MS.stories,
  rewards: CACHE_MAX_AGE_MS.rewards,
  lookup: CACHE_MAX_AGE_MS.codeLookup,
}
/* `reload` does not ask the site again for a copy this young. */
const RELOAD_MIN_AGE_MS = 60_000
/* How long `reload` waits for the site. Someone is looking at the code
   boxes meanwhile: the lookup is one small file, the cottages are a file
   per story. */
const RELOAD_TIMEOUT_MS = { lookup: 5_000, cottages: ATTEMPT_TIMEOUT_MS } as const
const NO_ENTRIES: CachedEntries = { cottages: null, rewards: null, lookup: null }
const FOREGROUND_MIN_INTERVAL_MS = 60_000

const ContentContext = createContext<ContentValue | null>(null)

/* Image warming is a convenience; it must never surface an error. */
function warmImages(uris: string[]) {
  if (uris.length) void prefetchContent(uris)
}

export function ContentProvider({ initial, children }: { initial: BootResult; children: ReactNode }) {
  const { i18n } = useTranslation()
  const language = toLanguage(i18n.resolvedLanguage ?? i18n.language)
  const online = useOnline()

  /* The boot entries belong to the boot language; a language restored after
     the deadline starts from nothing and loads below. Read once. */
  const boot = useRef(initial.language === language ? initial.content : NO_ENTRIES).current
  const [cottages, setCottages] = useState<Cottage[]>(() => boot.cottages?.value ?? [])
  const [rewards, setRewards] = useState<RewardsConfig>(() => boot.rewards?.value ?? fallbackRewards)
  const [lookup, setLookup] = useState<CodeLookup | null>(() => boot.lookup?.value ?? null)
  const [status, setStatus] = useState<ContentStatus>(boot.cottages ? 'ready' : 'loading')
  const [lookupStatus, setLookupStatus] = useState<ContentStatus>(boot.lookup ? 'ready' : 'loading')
  const [stale, setStale] = useState(() => Boolean(boot.cottages) && !isFresh(boot.cottages, CACHE_MAX_AGE_MS.stories))

  /* Latest values for the loaders, which are subscribed once. */
  const languageRef = useRef(language)
  const onlineRef = useRef(online)
  const mounted = useRef(true)
  useEffect(() => {
    onlineRef.current = online
  }, [online])
  useEffect(
    () => () => {
      mounted.current = false
    },
    [],
  )

  /* What the retries (reconnect, foreground) have to redo: loaders that
     rejected and entries served stale whose background refresh never came. */
  const failed = useRef(new Set<Kind>())
  const staleKinds = useRef(new Set<Kind>())
  /* When each kind in hand left the site, where its age starts: read from
     the boot entries, written by every load. */
  const heldAt = useRef<Record<Kind, { storedAt: string } | null>>({ cottages: boot.cottages, rewards: boot.rewards, lookup: boot.lookup })

  /* Resolves with the kinds the site answered for in this call. */
  const run = useCallback(async (kinds: Kind[], force = false): Promise<Kind[]> => {
    const lang = languageRef.current
    const offline = onlineRef.current === false
    /* A language switch mid-flight abandons the old language's results. */
    const alive = () => mounted.current && languageRef.current === lang
    /* What a load brought: where its age starts, and whether its refresh
       is still owed. */
    const hold = (kind: Kind, storedAt: string, isStale: boolean) => {
      heldAt.current[kind] = { storedAt }
      if (isStale) staleKinds.current.add(kind)
      else staleKinds.current.delete(kind)
    }
    const answered: Kind[] = []
    const jobs: Promise<void>[] = []

    if (kinds.includes('cottages')) {
      jobs.push(
        loadCottagesCached(lang, {
          offline,
          force,
          revalidate: (fresh, storedAt) => {
            if (!alive()) return
            setCottages(fresh)
            setStale(false)
            hold('cottages', storedAt, false)
          },
        })
          .then((result) => {
            if (!alive()) return
            failed.current.delete('cottages')
            hold('cottages', result.storedAt, result.stale)
            if (result.fetched) answered.push('cottages')
            setCottages(result.value)
            setStale(result.stale)
            setStatus('ready')
          })
          .catch(() => {
            if (!alive()) return
            failed.current.add('cottages')
            /* Nothing to show for this language: an error state. Content
               already on screen (previous language, earlier load) stays. */
            setStatus((current) => (current === 'ready' ? current : 'error'))
          }),
      )
    }

    if (kinds.includes('rewards')) {
      jobs.push(
        loadRewardsCached(lang, {
          offline,
          force,
          revalidate: (fresh, storedAt) => {
            if (!alive()) return
            setRewards(fresh)
            hold('rewards', storedAt, false)
          },
        })
          .then((result) => {
            if (!alive()) return
            failed.current.delete('rewards')
            hold('rewards', result.storedAt, result.stale)
            if (result.fetched) answered.push('rewards')
            setRewards(result.value)
          })
          .catch(() => {
            if (alive()) failed.current.add('rewards')
          }),
      )
    }

    if (kinds.includes('lookup')) {
      /* The lookup is the same for every language, so it outlives a switch. */
      jobs.push(
        loadCodeLookupCached({
          offline,
          force,
          revalidate: (fresh, storedAt) => {
            if (!mounted.current) return
            setLookup(fresh)
            hold('lookup', storedAt, false)
          },
        })
          .then((result) => {
            if (!mounted.current) return
            failed.current.delete('lookup')
            hold('lookup', result.storedAt, result.stale)
            if (result.fetched) answered.push('lookup')
            setLookup(result.value)
            setLookupStatus('ready')
          })
          .catch(() => {
            if (!mounted.current) return
            failed.current.add('lookup')
            setLookupStatus((current) => (current === 'ready' ? current : 'error'))
          }),
      )
    }

    await Promise.all(jobs)
    return answered
  }, [])

  /* Stories and rewards are language-specific, so they reload on every
     language change; the previous data stays on screen until the new one
     lands, which keeps the switch flicker-free. On the boot language the
     entries the splash already read are only revalidated when stale. */
  const firstRun = useRef(true)
  useEffect(() => {
    languageRef.current = language
    failed.current.clear()
    staleKinds.current.clear()
    const fromBoot = firstRun.current && initial.language === language
    firstRun.current = false
    /* Another language's stories and rewards are not this one's to age. */
    if (!fromBoot) {
      heldAt.current.cottages = null
      heldAt.current.rewards = null
    }
    const kinds = fromBoot ? ALL_KINDS.filter((kind) => !isFresh(heldAt.current[kind], MAX_AGE_MS[kind])) : ALL_KINDS
    if (kinds.length) void run(kinds)
  }, [language, initial.language, run])

  /* Back online or back in the foreground: retry what failed, revalidate
     what is stale, and ask again for what has grown past its age while the
     app stayed open; nothing else moves. */
  const retry = useCallback(() => {
    const kinds = ALL_KINDS.filter(
      (kind) => failed.current.has(kind) || staleKinds.current.has(kind) || !isFresh(heldAt.current[kind], MAX_AGE_MS[kind]),
    )
    if (kinds.length) void run(kinds)
  }, [run])
  useReconnect(retry)
  useForeground(retry, { minIntervalMs: FOREGROUND_MIN_INTERVAL_MS })

  const refresh = useCallback(
    async (options?: { force?: boolean }) => {
      setStatus((current) => (current === 'error' ? 'loading' : current))
      setLookupStatus((current) => (current === 'error' ? 'loading' : current))
      await run(ALL_KINDS, Boolean(options?.force))
    },
    [run],
  )

  const refreshLookup = useCallback(async () => {
    setLookupStatus((current) => (current === 'error' ? 'loading' : current))
    await run(['lookup'], true)
  }, [run])

  /* A wait for the app to have rendered with what a load brought, every
     provider below included (the progress rules count a discovery against
     the number of cottages). Each wait takes a number and is let go by the
     render that carries it, which also carries everything set before. */
  const [renderedWait, setRenderedWait] = useState(0)
  const lastWait = useRef(0)
  const waits = useRef<Array<{ wait: number; done: () => void }>>([])
  useEffect(() => {
    const carried = waits.current.filter(({ wait }) => wait <= renderedWait)
    waits.current = waits.current.filter(({ wait }) => wait > renderedWait)
    carried.forEach(({ done }) => done())
  }, [renderedWait])
  const rendered = useCallback(
    () =>
      new Promise<void>((done) => {
        const wait = ++lastWait.current
        waits.current.push({ wait, done })
        setRenderedWait(wait)
      }),
    [],
  )

  const reload = useCallback(
    async (kind: 'cottages' | 'lookup') => {
      if (onlineRef.current === false) return false
      if (isFresh(heldAt.current[kind], RELOAD_MIN_AGE_MS)) return true
      const answered = await withTimeout(run([kind], true), RELOAD_TIMEOUT_MS[kind]).then(
        (kinds) => kinds.includes(kind),
        () => false,
      )
      await rendered()
      return answered
    },
    [run, rendered],
  )

  /* Reward art is small and shown on the Kronika, the celebration and the
     reward sheet; warm it as soon as the config lands. */
  useEffect(() => {
    warmImages(rewards.levels.map((level) => level.image).filter(Boolean).map((path) => contentUrl(path)))
  }, [rewards.levels])

  const bySlug = useMemo(() => new Map(cottages.map((cottage) => [cottage.slug, cottage])), [cottages])
  const cottageBySlug = useCallback((slug: string) => bySlug.get(slug), [bySlug])

  const warmedPhotos = useRef(new Set<string>())
  const prefetchStoryPhotos = useCallback(
    (slugs: Iterable<string>) => {
      const uris: string[] = []
      for (const slug of slugs) {
        const cottage = bySlug.get(slug)
        if (!cottage || warmedPhotos.current.has(slug)) continue
        warmedPhotos.current.add(slug)
        uris.push(...content.storyPhotos(cottage))
      }
      warmImages(uris)
    },
    [bySlug],
  )

  const value = useMemo<ContentValue>(
    () => ({
      language,
      cottages,
      rewards,
      lookup,
      lookupStatus,
      total: cottages.length,
      status,
      stale,
      refresh,
      refreshLookup,
      reload,
      cottageBySlug,
      prefetchStoryPhotos,
    }),
    [language, cottages, rewards, lookup, lookupStatus, status, stale, refresh, refreshLookup, reload, cottageBySlug, prefetchStoryPhotos],
  )

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>
}

export function useContent() {
  const value = useContext(ContentContext)
  if (!value) throw new Error('useContent must be used inside ContentProvider.')
  return value
}
