/* Chatynkowo domain types — shared by the web site, the mobile app and scripts. */

import type { Language } from './languages'

export type CottageLocation = {
  slug: string
  lat: number
  lng: number
  /* File names inside assets/img/cottages/<slug>/, written by the admin editor.
     The site is a static bundle with no directory listing, so the manifest in
     data/cottages.json is the only way to know which photos exist. */
  photos?: string[]
  /* Optional per-cottage custom map pin (e.g. a skull for "mrok"). When set,
     the map marker shows this image instead of the default house icon. Path is
     relative to the site root, e.g. "assets/img/skull.png". */
  pin_custom_img?: string
  /* ISO 3166-1 alpha-2 country code ("PL", "CZ"). Optional in the JSON —
     entries without it are the original Polish cottages (DEFAULT_COUNTRY).
     Drives the map's per-country framing. */
  country?: string
}

export type Cottage = CottageLocation & {
  /* Always present on a loaded cottage — normalized in the content client. */
  country: string
  title: string
  occupant: string
  virtue: string
  /* The two letters the elves of this cottage write to a player's elf
     (the mobile app): one after the cottage is found, signed by its
     occupant, and an invitation before it is found, signed by its title.
     Written in the admin editor into the story file's frontmatter; empty
     when not written, and the app then uses its own templates. `{{elf}}`
     stands for the elf's name. */
  letterFound: string
  letterInvite: string
  storyMarkdown: string
  arrivalMarkdown: string
  /* The language the texts above are written in: the one asked for, or
     Polish where the cottage has no translation yet. A page in another
     language marks such a text with it (`lang`), so a screen reader reads
     it in the right voice. Absent on a cottage cached before the field
     existed. */
  language?: Language
}

/* One collectible reward card in the Kronika, authored in /admin/ -> Nagrody and
   published as data/rewards.json. `threshold` is the number of discovered
   cottages that unlocks it; `final: true` means the full set instead (the
   cottage total is dynamic) and unlocks the ranking invite. */
export type RewardLevel = {
  id: string
  name: string
  threshold: number | null
  final: boolean
  image: string
  body: string
}

export type TreasuryConfig = {
  title: string
  intro: string
  image: string
}

export type RewardsConfig = {
  treasury: TreasuryConfig
  levels: RewardLevel[]
  /* The language of the words above, as for a cottage; absent on a config
     cached before the field existed. */
  language?: Language
}

/* Public, salted lookup of plaque codes (data/code_hashes.json):
   sha256(`${salt}:${code}`) hex -> cottage slug. */
export type CodeLookup = {
  salt: string
  entries: Record<string, string>
}

/* Where a story recording lives; `fallbackSrc` is the Polish original for a
   language whose own recording may not exist yet. */
export type StoryAudio = {
  src: string
  fallbackSrc?: string
}

export type StoredFind = {
  foundAt: string
  code?: string
}

/* A seeker's progress: discovered cottages and earned reward levels. The web
   keeps it in localStorage, the mobile app in its own storage, the backend in
   the `finds` table — the shape is the same everywhere. */
export type StoredState = {
  version: 1
  found: Record<string, StoredFind>
  badges: Record<string, { earnedAt: string; name?: string }>
}
