import type { CodeLookup, Cottage, CottageLocation, RewardsConfig, StoryAudio } from './types'
import { DEFAULT_LANGUAGE, type Language } from './languages'
import { DEFAULT_COUNTRY } from './geo'
import { normalizeRewards, fallbackRewards } from './rewards'
import { defaultFetch, webCryptoSha256Hex, type FetchLike, type Sha256Hex } from './platform'

/* ------------------------------------------------------------------------
   Parsing — pure functions over the files the admin editor writes.
   ------------------------------------------------------------------------ */

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n?/

/* One entry per content language: the exact heading that separates the story
   from the arrival instructions in a cottage file. */
export const ARRIVAL_HEADINGS = [
  '## Co zrobić, gdy trafisz pod chatynkę?',
  '## What to do when you reach the cottage?',
]

function plainDash(value: string) {
  return value.replace(/[—–]/g, '-')
}

/* A frontmatter value: bare, or quoted the way the admin editor writes it
   (double quotes, with \" and \\ inside). */
function frontmatterValue(frontmatter: string, key: string) {
  const match = frontmatter.match(new RegExp(`^${key}:\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|'([^']*)'|(.+))$`, 'm'))
  const quoted = match?.[1] !== undefined ? match[1].replace(/\\(["\\])/g, '$1') : undefined
  return plainDash((quoted ?? match?.[2] ?? match?.[3] ?? '').trim())
}

/* The admin editor opens a new cottage with a section whose body is a prompt
   in brackets, "(uzupełnij: …)", and a translation carries it over as "(to be
   filled in: …)". Left unfilled it is not part of the tale: the prompt is
   dropped, and with it a heading that has nothing else under it. */
const UNFILLED_PROMPT = /^\((?:uzupełnij|to be filled in):[^)]*\)$/i
const SECTION_HEADING = /^##\s/

function withoutUnfilledPrompts(body: string) {
  const lines = body.split('\n')
  const dropped = new Set<number>()
  const filled = (index: number) => !dropped.has(index) && lines[index].trim() !== ''

  lines.forEach((line, index) => {
    if (!UNFILLED_PROMPT.test(line.trim())) return
    dropped.add(index)
    let before = index - 1
    while (before >= 0 && !filled(before)) before -= 1
    let after = index + 1
    while (after < lines.length && !filled(after)) after += 1
    const sectionEnds = after === lines.length || SECTION_HEADING.test(lines[after])
    if (before >= 0 && SECTION_HEADING.test(lines[before]) && sectionEnds) dropped.add(before)
  })

  if (!dropped.size) return body
  return lines.filter((_, index) => !dropped.has(index)).join('\n').replace(/\n{3,}/g, '\n\n')
}

/* The body keeps its typographic dashes: a "– " at the start of a dialogue
   line must not become "- ", which markdown parses as a bullet list. The
   title heading the editor writes under the frontmatter (after a blank
   line) is dropped: the frontmatter `title` is the one clients show. */
function splitMarkdown(raw: string) {
  const body = withoutUnfilledPrompts(raw.replace(FRONTMATTER, '')
    .replace(/^\s*#\s+.*\n+/, ''))
    .trim()
  for (const heading of ARRIVAL_HEADINGS) {
    const arrivalIndex = body.indexOf(heading)
    if (arrivalIndex >= 0) {
      return {
        storyMarkdown: body.slice(0, arrivalIndex).trim(),
        arrivalMarkdown: body.slice(arrivalIndex + heading.length).trim(),
      }
    }
  }
  return { storyMarkdown: body, arrivalMarkdown: '' }
}

export type ParsedStory = Pick<Cottage, 'title' | 'occupant' | 'virtue' | 'letterFound' | 'letterInvite' | 'storyMarkdown' | 'arrivalMarkdown'>

/* A cottage markdown file -> its frontmatter fields and the two text parts.
   `title` falls back to the slug so a half-written file still lists. */
export function parseStoryFile(raw: string, slug: string): ParsedStory {
  const frontmatter = raw.match(FRONTMATTER)?.[1] ?? ''
  return {
    title: frontmatterValue(frontmatter, 'title') || slug,
    occupant: frontmatterValue(frontmatter, 'occupant'),
    virtue: frontmatterValue(frontmatter, 'virtue'),
    letterFound: frontmatterValue(frontmatter, 'letterFound'),
    letterInvite: frontmatterValue(frontmatter, 'letterInvite'),
    ...splitMarkdown(raw),
  }
}

/* ------------------------------------------------------------------------
   Paths — the published layout of the static site, shared by every client.
   In the repository the same tree is packages/content/public.
   ------------------------------------------------------------------------ */

export const CONTENT_PATHS = {
  locations: 'data/cottages.json',
  codeLookup: 'data/code_hashes.json',
  /* Polish files are the canonical originals at cottages/<slug>.md (that is
     what the admin editor writes); translations live in cottages/<lang>/. */
  story: (slug: string, language: Language) =>
    language === DEFAULT_LANGUAGE ? `cottages/${slug}.md` : `cottages/${language}/${slug}.md`,
  /* data/rewards.json is the canonical Polish config; a translation lives
     alongside it as data/rewards.<language>.json. */
  rewards: (language: Language) =>
    language === DEFAULT_LANGUAGE ? 'data/rewards.json' : `data/rewards.${language}.json`,
  /* Recordings live in one directory per language, pl/ holding the originals. */
  storyAudio: (slug: string, language: Language) => `assets/stories/${language}/${slug}.mp3`,
  cottagePhoto: (slug: string, name: string) => `assets/img/cottages/${slug}/${name}`,
} as const

/* Shared illustrations shown for a cottage that has no photos of its own
   yet, site-relative like every other content path. */
const SHARED_ILLUSTRATIONS = [
  'assets/img/WhatsApp-Image-2026-01-26-at-23.08.00-1.webp',
  'assets/img/683x1024/WhatsApp-Image-2026-01-26-at-23.08.04-1-683x1024.webp',
  'assets/img/WhatsApp-Image-2026-01-27-at-22.45.46.webp',
  'assets/img/683x1024/WhatsApp-Image-2026-01-27-at-22.51.33-683x1024.webp',
  'assets/img/WhatsApp-Image-2026-02-12-at-13.25.30.webp',
] as const

/* Photos uploaded for a cottage in /admin/, or — while none exist — one of
   the shared illustrations, picked from the slug so a cottage always shows
   the same one. Site-relative paths; the client's storyPhotos turns them
   into URLs. */
function storyPhotoPaths(cottage: Pick<CottageLocation, 'slug' | 'photos'>): string[] {
  if (cottage.photos?.length) return cottage.photos.map((name) => CONTENT_PATHS.cottagePhoto(cottage.slug, name))
  const index = Array.from(cottage.slug).reduce((sum, character) => sum + character.charCodeAt(0), 0)
  return [SHARED_ILLUSTRATIONS[index % SHARED_ILLUSTRATIONS.length]]
}

/* ------------------------------------------------------------------------
   Plaque codes — salted SHA-256 lookup. packages/content/scripts/build-code-hashes.ts builds
   the public file with these functions; the admin editor keeps an
   in-browser copy of the same algorithm.
   ------------------------------------------------------------------------ */

export const CODE_PATTERN = /^\d{4}$/

export function isValidCode(code: string) {
  return CODE_PATTERN.test(code)
}

/* The QR on a plaque carries the same four digits as the printed code, either
   bare or inside a link to the site. A `kod`/`code` query or hash parameter
   wins; otherwise the first stand-alone four-digit group counts. Returns null
   when the scan holds no code at all, so a stray QR never enters the flow. */
export function codeFromScan(text: string): string | null {
  const trimmed = text.trim()
  if (isValidCode(trimmed)) return trimmed
  const parameter = trimmed.match(/[?&#](?:kod|code)=(\d{4})(?!\d)/i)
  if (parameter) return parameter[1]
  const standalone = trimmed.match(/(?<!\d)(\d{4})(?!\d)/)
  return standalone ? standalone[1] : null
}

export function hashCode(salt: string, code: string, sha256Hex: Sha256Hex) {
  return sha256Hex(`${salt}:${code}`)
}

/* Offline-capable half of code resolution: a client that cached the lookup
   can validate without the network and sync the find later. */
export async function lookupCode(lookup: CodeLookup, code: string, sha256Hex: Sha256Hex) {
  const hash = await hashCode(lookup.salt, code, sha256Hex)
  return lookup.entries[hash] ?? null
}

/* ------------------------------------------------------------------------
   Content client — fetches the published files from wherever they are
   hosted. The web passes an empty baseUrl (relative paths, same origin); the
   mobile app passes the site's origin, e.g. https://www.chatynkowo.pl.
   ------------------------------------------------------------------------ */

export type ContentClientOptions = {
  /* Origin (plus optional path) the published content is served from. Empty
     string = paths relative to the current page. */
  baseUrl?: string
  fetch?: FetchLike
  /* SHA-256 hex used for plaque codes; defaults to WebCrypto, which React
     Native lacks — pass expo-crypto there. */
  sha256Hex?: Sha256Hex
}

export function createContentClient(options: ContentClientOptions = {}) {
  const base = (options.baseUrl ?? '').replace(/\/+$/, '')
  const fetchFn = options.fetch ?? defaultFetch()
  const sha256Hex = options.sha256Hex ?? webCryptoSha256Hex

  /* Site-relative path -> URL for this client. Also for the image paths found
     in data files (`photos`, reward `image`, `pin_custom_img`). */
  const url = (path: string) => (base ? `${base}/${path.replace(/^\/+/, '')}` : path)

  async function fetchText(path: string) {
    const response = await fetchFn(url(path), { cache: 'no-cache' })
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${path}`)
    return response.text()
  }

  async function fetchJson<T>(path: string): Promise<T> {
    const response = await fetchFn(url(path), { cache: 'no-cache' })
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${path}`)
    return (await response.json()) as T
  }

  /* The story file and the language it turned out to be in. */
  async function fetchStory(slug: string, language: Language) {
    try {
      return { raw: await fetchText(CONTENT_PATHS.story(slug, language)), language }
    } catch (error) {
      // A story without a translation yet falls back to the Polish original.
      if (language === DEFAULT_LANGUAGE) throw error
      return { raw: await fetchText(CONTENT_PATHS.story(slug, DEFAULT_LANGUAGE)), language: DEFAULT_LANGUAGE }
    }
  }

  async function loadCottage(location: CottageLocation, language: Language): Promise<Cottage> {
    let story: Awaited<ReturnType<typeof fetchStory>>
    try {
      story = await fetchStory(location.slug, language)
    } catch {
      throw new Error(`Could not load the story: ${location.slug}`)
    }
    return {
      ...location,
      country: location.country ?? DEFAULT_COUNTRY,
      ...parseStoryFile(story.raw, location.slug),
      language: story.language,
    }
  }

  /* Pins only — enough for the map and for counting the total. */
  async function loadLocations(): Promise<CottageLocation[]> {
    try {
      const data = await fetchJson<unknown>(CONTENT_PATHS.locations)
      return Array.isArray(data) ? (data as CottageLocation[]) : []
    } catch {
      throw new Error('Could not load the Chatynkowo map (data/cottages.json).')
    }
  }

  /* Pins plus every story in the given language (Polish as the fallback). */
  async function loadCottages(language: Language = DEFAULT_LANGUAGE): Promise<Cottage[]> {
    const locations = await loadLocations()
    return Promise.all(locations.map((location) => loadCottage(location, language)))
  }

  /* The Kronika config: the language's file, then the Polish one, then the
     built-in fallback — a half-filled or missing file never throws. */
  async function loadRewards(language: Language = DEFAULT_LANGUAGE): Promise<RewardsConfig> {
    const sources = language === DEFAULT_LANGUAGE
      ? [CONTENT_PATHS.rewards(language)]
      : [CONTENT_PATHS.rewards(language), CONTENT_PATHS.rewards(DEFAULT_LANGUAGE)]
    for (const path of sources) {
      try {
        const config = normalizeRewards(await fetchJson<unknown>(path))
        /* The second source is the Polish file. */
        if (config.levels.length) return { ...config, language: path === CONTENT_PATHS.rewards(language) ? language : DEFAULT_LANGUAGE }
      } catch {
        // Try the next source; the static fallback is the last resort.
      }
    }
    return fallbackRewards
  }

  async function loadCodeLookup(): Promise<CodeLookup> {
    try {
      return await fetchJson<CodeLookup>(CONTENT_PATHS.codeLookup)
    } catch {
      throw new Error('Could not load the plaque-code lookup (data/code_hashes.json).')
    }
  }

  /* A four-digit plaque code -> the cottage slug it opens, or null. */
  async function resolveCode(code: string): Promise<string | null> {
    return lookupCode(await loadCodeLookup(), code, sha256Hex)
  }

  /* Static hosting offers no existence check, so a non-Polish language gets
     the Polish URL as a fallback for the player to drop to on load error. */
  function storyAudio(slug: string, language: Language = DEFAULT_LANGUAGE): StoryAudio {
    const src = url(CONTENT_PATHS.storyAudio(slug, language))
    return language === DEFAULT_LANGUAGE
      ? { src }
      : { src, fallbackSrc: url(CONTENT_PATHS.storyAudio(slug, DEFAULT_LANGUAGE)) }
  }

  function cottagePhotos(cottage: Pick<CottageLocation, 'slug' | 'photos'>): string[] {
    return (cottage.photos ?? []).map((name) => url(CONTENT_PATHS.cottagePhoto(cottage.slug, name)))
  }

  /* The cottage's own photos or its shared illustration, as URLs. */
  function storyPhotos(cottage: Pick<CottageLocation, 'slug' | 'photos'>): string[] {
    return storyPhotoPaths(cottage).map(url)
  }

  /* Plain functions, no `this`: safe to destructure or re-export. */
  return { url, loadLocations, loadCottages, loadRewards, loadCodeLookup, resolveCode, storyAudio, cottagePhotos, storyPhotos }
}

export type ContentClient = ReturnType<typeof createContentClient>
