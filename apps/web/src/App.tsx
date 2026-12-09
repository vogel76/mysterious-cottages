import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppIcon, AtlasIcon, Button, ChronicleIcon, CottageIcon, CreedIcon, ElfIcon, ForestIcon, ForwardIcon, FoundIcon, KeyIcon, LinkButton, LoreIcon, Modal, NavigateIcon, NotebookIcon, QrIcon, RewardIcon, SealIcon, ShieldIcon, StoryAudioIcon, TrailIcon, cx, iconSize } from './ui'
import { marked } from './lib/markdown'
import { useTranslation } from 'react-i18next'
import { toLanguage } from './i18n'
import { content, loadCottages, loadRewards, resolveCode, storyAudio, warmCodeLookup } from './lib/content'
import { backfillBadges, discoverCottage, loadStoredState, mergeAccountFinds, queueFind } from './lib/persistence'
import { fallbackRewards, finalLevelId, requiredFinds } from '@chatynkowo/core'
import { initializeAnalytics, track } from './lib/analytics'
import type { Cottage, RewardLevel, RewardsConfig, StoredState } from '@chatynkowo/core'
import { SitePage, type SectionId } from './components/SitePage'
import { useAccountExchange } from './providers/AccountProvider'
import { AudioPlayer } from './components/AudioPlayer'
import { CottageGallery } from './components/CottageGallery'
import { STORES, StoreLink, visitorStore } from './components/StoreLink'

/* Shared cottage photos: `thumb` (320x480, ~35 KB, sharp up to 3x displays)
   is all the gallery strip downloads; `full` loads only in the tapped-open
   lightbox and story dialog. */
const GALLERY_IMAGES = [
  {
    full: 'assets/img/WhatsApp-Image-2026-01-26-at-23.08.00-1.webp',
    thumb: 'assets/img/320x480/WhatsApp-Image-2026-01-26-at-23.08.00-1-320x480.webp',
  },
  {
    full: 'assets/img/683x1024/WhatsApp-Image-2026-01-26-at-23.08.04-1-683x1024.webp',
    thumb: 'assets/img/320x480/WhatsApp-Image-2026-01-26-at-23.08.04-1-320x480.webp',
  },
  {
    full: 'assets/img/WhatsApp-Image-2026-01-27-at-22.45.46.webp',
    thumb: 'assets/img/320x480/WhatsApp-Image-2026-01-27-at-22.45.46-320x480.webp',
  },
  {
    full: 'assets/img/683x1024/WhatsApp-Image-2026-01-27-at-22.51.33-683x1024.webp',
    thumb: 'assets/img/320x480/WhatsApp-Image-2026-01-27-at-22.51.33-320x480.webp',
  },
  {
    full: 'assets/img/WhatsApp-Image-2026-02-12-at-13.25.30.webp',
    thumb: 'assets/img/320x480/WhatsApp-Image-2026-02-12-at-13.25.30-320x480.webp',
  },
]

const EMPTY_PIN = ['', '', '', '']

const MapExplorer = lazy(() =>
  import('./components/MapExplorer').then((module) => ({ default: module.MapExplorer })),
)

function App() {
  const { t, i18n } = useTranslation()
  const language = toLanguage(i18n.resolvedLanguage)
  const [cottages, setCottages] = useState<Cottage[]>([])
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [stored, setStored] = useState<StoredState>(() => loadStoredState())
  const [codeDigits, setCodeDigits] = useState<string[]>(() => [...EMPTY_PIN])
  const [codeState, setCodeState] = useState<'idle' | 'checking' | 'error'>('idle')
  const [codeMessageKey, setCodeMessageKey] = useState('')
  const [story, setStory] = useState<Cottage | null>(null)
  const [storyPreviouslyFound, setStoryPreviouslyFound] = useState(false)
  const [treasuryOpen, setTreasuryOpen] = useState(false)
  const [rewardDetail, setRewardDetail] = useState<RewardLevel | null>(null)
  const [rewards, setRewards] = useState<RewardsConfig>(fallbackRewards)
  const [achievement, setAchievement] = useState('')
  /* The same news for the story dialog, which opens with it: the toast
     stands on the page the dialog hides from a screen reader. */
  const [storyReward, setStoryReward] = useState('')
  const codeInputRefs = useRef<Array<HTMLInputElement | null>>([])

  /* The store of the visitor's own device leads the invitation to install
     the app; a computer has none, and the two stores stand side by side. */
  const ownStore = useMemo(visitorStore, [])
  const stores = ownStore ? [ownStore, ...STORES.filter((store) => store !== ownStore)] : STORES

  const codeMessage = codeMessageKey ? t(codeMessageKey) : ''
  /* The `lang` of a text the content client had to give in another language
     than the page's (a Polish original standing in for a translation that
     is not written yet); nothing when it is in the page's own. */
  const foreign = (source: { language?: string } | null) => (source?.language && source.language !== language ? source.language : undefined)
  const foundSlugs = useMemo(() => new Set(Object.keys(stored.found)), [stored.found])
  const foundCount = foundSlugs.size
  const progressPercent = cottages.length ? Math.round((foundCount / cottages.length) * 100) : 0
  const nextLevel = rewards.levels.find((level) => !stored.badges[level.id])
  const nextLevelTarget = (nextLevel && requiredFinds(nextLevel, cottages.length)) || cottages.length
  const discoveriesToNextLevel = Math.max(0, nextLevelTarget - foundCount)

  function rewardLockedHint(level: RewardLevel, total: number) {
    const required = requiredFinds(level, total)
    if (typeof required !== 'number' || required <= 0) return t('reward.lockedNone')
    return t('reward.lockedHint', { count: required })
  }

  /* Every level the seeker has a record of: the published ones, plus any level
     earned before it was renamed or removed in the editor, so collected
     progress is never hidden. */
  const kronikaLevels = useMemo<RewardLevel[]>(() => {
    const published = new Set(rewards.levels.map((level) => level.id))
    const orphans = Object.entries(stored.badges)
      .filter(([id]) => !published.has(id))
      .map(([id, meta]) => ({ id, name: meta.name || id, threshold: null, final: false, image: '', body: '' }))
    return [...rewards.levels, ...orphans]
  }, [rewards.levels, stored.badges])

  const completed = cottages.length > 0 && Boolean(stored.badges[finalLevelId(rewards.levels)])

  /* Stories and rewards are language-specific content, so they reload on every
     language change; the previous data stays on screen until the new one lands,
     which keeps the switch flicker-free. */
  useEffect(() => {
    let current = true
    loadCottages(language)
      .then((loaded) => {
        if (!current) return
        setCottages(loaded)
        setLoadState('ready')
      })
      .catch(() => {
        if (current) setLoadState('error')
      })
    void loadRewards(language).then((config) => {
      if (current) setRewards(config)
    })
    return () => {
      current = false
    }
  }, [language])

  useEffect(() => initializeAnalytics(), [])

  /* The plaque codes are read while there is a connection, so a code
     still checks when the page is open and the signal is gone. */
  useEffect(() => warmCodeLookup(), [])

  /* A signed-in seeker gets the account's finds into this browser (and the
     browser's into the account) on every visit, merged into the progress
     as it stands when the answer arrives; after that each new find goes
     up from the queue, and what did not get through is tried again. */
  const storedRef = useRef(stored)
  useEffect(() => {
    storedRef.current = stored
  })
  useAccountExchange((remote) => {
    const merged = mergeAccountFinds(remote, storedRef.current)
    if (merged) setStored(merged)
    return merged
  })

  /* An open story dialog must follow a content reload — re-point it at the
     freshly loaded cottage with the same slug. */
  useEffect(() => {
    setStory((current) => current && (cottages.find((cottage) => cottage.slug === current.slug) ?? current))
  }, [cottages])

  /* Cottages and the reward config load independently, and both can change what
     is already earned (a new level, a lowered threshold). Reconcile once both
     are in, so a seeker never has to find one more Chatynka to see a reward
     they already qualify for. */
  useEffect(() => {
    if (!cottages.length) return
    const result = backfillBadges(stored, rewards.levels, cottages.length)
    if (result) setStored(result.next)
  }, [cottages.length, rewards.levels, stored])

  /* A link into a section (index.html#mapa). Looked up by id, never as a
     selector: a fragment the page does not know (a sign-in token a
     fallback redirect left here) must not throw. */
  useEffect(() => {
    if (loadState === 'loading' || !window.location.hash) return
    const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)))
    window.setTimeout(() => target?.scrollIntoView({ block: 'start' }), 80)
  }, [loadState])

  const openCode = useCallback(() => {
    const mobile = window.matchMedia('(max-width: 760px)').matches
    const firstEmpty = codeDigits.findIndex((digit) => !digit)
    const input = codeInputRefs.current[firstEmpty < 0 ? 0 : firstEmpty]

    // Mobile browsers only open the numeric keyboard when focus is requested
    // directly from the user's click, not from a delayed callback.
    input?.focus({ preventScroll: true })
    input?.select()
    window.requestAnimationFrame(() => {
      document.getElementById('kod')?.scrollIntoView({
        behavior: 'smooth',
        block: mobile ? 'start' : 'center',
      })
    })
  }, [codeDigits])

  function clearCodeFeedback() {
    if (codeState !== 'idle') setCodeState('idle')
    if (codeMessageKey) setCodeMessageKey('')
  }

  function fillPin(startIndex: number, rawValue: string) {
    const digits = rawValue.replace(/\D/g, '').slice(0, 4 - startIndex)
    if (!digits) return

    setCodeDigits((current) => {
      const next = [...current]
      digits.split('').forEach((digit, offset) => {
        next[startIndex + offset] = digit
      })
      return next
    })
    clearCodeFeedback()
    const nextIndex = Math.min(startIndex + digits.length, 3)
    codeInputRefs.current[nextIndex]?.focus()
  }

  function changePinDigit(index: number, rawValue: string) {
    const digits = rawValue.replace(/\D/g, '')
    if (digits.length > 1) {
      fillPin(index, digits)
      return
    }

    setCodeDigits((current) => {
      const next = [...current]
      next[index] = digits
      return next
    })
    clearCodeFeedback()
    if (digits && index < 3) codeInputRefs.current[index + 1]?.focus()
  }

  function handlePinKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      codeInputRefs.current[index - 1]?.focus()
      return
    }
    if (event.key === 'ArrowRight' && index < 3) {
      event.preventDefault()
      codeInputRefs.current[index + 1]?.focus()
      return
    }
    if (event.key !== 'Backspace') return

    event.preventDefault()
    if (codeDigits[index]) {
      setCodeDigits((current) => current.map((digit, digitIndex) => digitIndex === index ? '' : digit))
      clearCodeFeedback()
      return
    }
    if (index > 0) {
      setCodeDigits((current) => current.map((digit, digitIndex) => digitIndex === index - 1 ? '' : digit))
      clearCodeFeedback()
      codeInputRefs.current[index - 1]?.focus()
    }
  }

  function handlePinPaste(index: number, event: React.ClipboardEvent<HTMLInputElement>) {
    const digits = event.clipboardData.getData('text').replace(/\D/g, '')
    if (!digits) return
    event.preventDefault()
    fillPin(index, digits)
  }

  async function submitCode(event: React.FormEvent) {
    event.preventDefault()
    const normalized = codeDigits.join('')
    if (!/^\d{4}$/.test(normalized)) {
      setCodeState('error')
      setCodeMessageKey('code.invalid')
      const firstEmpty = codeDigits.findIndex((digit) => !digit)
      codeInputRefs.current[firstEmpty < 0 ? 0 : firstEmpty]?.focus()
      return
    }

    setCodeState('checking')
    setCodeMessageKey('code.checking')
    try {
      const slug = await resolveCode(normalized)
      const cottage = cottages.find((item) => item.slug === slug)
      if (!cottage) {
        setCodeState('error')
        setCodeMessageKey('code.unknown')
        return
      }

      const result = discoverCottage(stored, cottage.slug, normalized, cottages.length, rewards.levels)
      setStored(result.next)
      setCodeState('idle')
      setCodeMessageKey(result.isNew ? 'code.unlocked' : 'code.alreadyFound')
      setCodeDigits([...EMPTY_PIN])
      setStoryPreviouslyFound(!result.isNew)
      setStoryReward('')
      setStory(cottage)

      if (result.isNew) {
        const count = Object.keys(result.next.found).length
        // Analytics labels stay Polish so both language versions of the site
        // aggregate into a single set of events.
        track(`found-${cottage.slug}`, `Odkryto: ${cottage.title}`)
        track(`progress-${count}`, `Postęp: ${count}`)
        /* The find waits in the queue until the account has it: sent at
           once with a connection, and as soon as one returns without. */
        queueFind(cottage.slug, result.next.found[cottage.slug].foundAt)
      }
      if (result.newlyEarned.length) {
        const latest = rewards.levels.find((level) => level.id === result.newlyEarned.at(-1))
        setAchievement(latest ? t('achievement.newReward', { name: latest.name }) : '')
        setStoryReward(latest ? t('achievement.newReward', { name: latest.name }) : '')
        window.setTimeout(() => setAchievement(''), 5000)
      }
    } catch {
      setCodeState('error')
      setCodeMessageKey('code.failed')
    }
  }

  /* The view scrolls to the section and the focus goes with it, to the
     section's heading: the next Tab then walks the section, not the rest of
     the header the button stood in, and a screen reader says where the
     button led. Without the browser's own jump, which would cut the smooth
     scroll short. */
  function navigateTo(id: string) {
    const section = document.getElementById(id)
    if (!section) return
    section.scrollIntoView({ behavior: 'smooth' })
    const heading = section.querySelector<HTMLElement>('h2') ?? section
    if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }

  /* The code section opens as the dialog; the others are scrolled to. */
  const openSection = (id: SectionId) => (id === 'kod' ? openCode() : navigateTo(id))

  return (
    <SitePage page="home" onSection={openSection}>
        {/* The page's own heading: every section below starts at h2, and
            the name the eye reads in the header is a link, not a heading. */}
        <h1 className="sr-only">Chatynkowo</h1>
        {/* The first thing under the header: the app exists and where to get
            it. A phone or tablet is shown its own store: the mark, one line
            and one button. A computer is told of both stores and gets a
            button for each. The details are in the "aplikacja" section
            further down. */}
        <aside className={cx('app-ribbon', !ownStore && 'app-ribbon-both')} aria-label={t('app.ribbonAria')}>
          {ownStore && <span className="app-ribbon-store" aria-hidden="true"><ownStore.Icon size={iconSize.md} weight="fill" /></span>}
          <p><strong>{t('app.ribbonTitle')}</strong><span>{t(ownStore ? `app.${ownStore.id}.ribbonText` : 'app.ribbonText')}</span></p>
          <div className="app-ribbon-actions">
            <button type="button" className="app-ribbon-more" onClick={() => navigateTo('aplikacja')}>{t('app.ribbonMore')}</button>
            {ownStore ? (
              <StoreLink store={ownStore} className="app-ribbon-download" label={t('app.ribbonDownload')}>
                {t('app.ribbonDownload')} <ForwardIcon size={iconSize.sm} />
              </StoreLink>
            ) : stores.map((store) => (
              <StoreLink key={store.id} store={store} className="app-ribbon-download" label={store.name}>
                <store.Icon size={iconSize.sm} weight="fill" /> {store.name}
              </StoreLink>
            ))}
          </div>
        </aside>

        <section className="expedition-board" id="top" aria-label={t('atlas.boardAria')}>
          <div className="map-section" id="mapa">
            <div className="section-heading atlas-heading">
              <div>
                <p className="eyebrow"><AtlasIcon size={iconSize.sm} weight="fill" /> {t('atlas.eyebrow')}</p>
                <h2>{foundCount ? t('atlas.headingNext') : t('atlas.headingFirst')}</h2>
              </div>
              <p>{t('atlas.lead')}</p>
              <nav className="atlas-mobile-actions" aria-label={t('atlas.quickActionsAria')}>
                <button type="button" onClick={openCode}><KeyIcon size={iconSize.md} weight="fill" /> {t('nav.enterCode')}</button>
                <button type="button" onClick={() => setTreasuryOpen(true)}><ChronicleIcon size={iconSize.md} weight="fill" /> {t('quest.chronicle')}{foundCount > 0 && <strong>{foundCount}</strong>}</button>
              </nav>
            </div>
            {loadState === 'loading' && <div className="map-skeleton" role="status" aria-label={t('atlas.loadingAria')}><div /><span>{t('atlas.loading')}</span></div>}
            {loadState === 'error' && <div className="map-error" role="alert"><ShieldIcon size={iconSize.hero} /><h3>{t('atlas.errorTitle')}</h3><p>{t('atlas.errorBody')}</p><Button variant="primary" onClick={() => window.location.reload()}>{t('atlas.refresh')}</Button></div>}
            {loadState === 'ready' && cottages.length === 0 && <div className="map-error"><AtlasIcon size={iconSize.hero} /><h3>{t('atlas.emptyTitle')}</h3></div>}
            {loadState === 'ready' && cottages.length > 0 && (
              <Suspense fallback={<div className="map-skeleton"><div /><span>{t('atlas.loading')}</span></div>}>
                <MapExplorer cottages={cottages} foundSlugs={foundSlugs} onOpenCode={openCode} />
              </Suspense>
            )}
          </div>

          <section className="quest-panel" aria-label={t('quest.panelAria')}>
            <div className="quest-panel-head">
              <span>{t('quest.stage', { stage: foundCount + 1 })}</span>
              <strong>{foundCount ? t('quest.taskNext') : t('quest.taskFirst')}</strong>
              <p>{nextLevel ? t('quest.nextLevel', { name: nextLevel.name, count: discoveriesToNextLevel }) : t('quest.allFound')}</p>
              <button type="button" className="quest-progress-mini" onClick={() => setTreasuryOpen(true)}>
                <span><ChronicleIcon size={iconSize.sm} weight="fill" /> {t('quest.chronicle')}</span>
                <strong>{foundCount} / {cottages.length || 26}</strong>
                <i aria-hidden="true"><b style={{ width: `${progressPercent}%` }} /></i>
              </button>
            </div>
            <section className="discovery-gate" id="kod" aria-labelledby="gate-title">
            <div className="gate-seal" aria-hidden="true"><SealIcon size={iconSize.xl} weight="duotone" /></div>
            <p className="gate-kicker">{t('quest.gateKicker')}</p>
            <h2 id="gate-title">{t('quest.gateTitle')}</h2>
            <p className="gate-lead">{t('quest.gateLead')}</p>
            <form className="code-form code-form--gate" onSubmit={submitCode} noValidate>
              <label id="code-label" htmlFor="discovery-code-0">{t('quest.codeLabel')}</label>
              <div
                className="pin-input"
                role="group"
                aria-labelledby="code-label"
                aria-describedby={codeMessage ? 'code-hint code-result' : 'code-hint'}
              >
                {codeDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(input) => { codeInputRefs.current[index] = input }}
                    id={`discovery-code-${index}`}
                    value={digit}
                    onChange={(event) => changePinDigit(index, event.currentTarget.value)}
                    onKeyDown={(event) => handlePinKeyDown(index, event)}
                    onPaste={(event) => handlePinPaste(index, event)}
                    onFocus={(event) => event.currentTarget.select()}
                    inputMode="numeric"
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    pattern="[0-9]*"
                    maxLength={index === 0 ? 4 : 1}
                    enterKeyHint={index === 3 ? 'done' : 'next'}
                    /* The visible label points at the first field, so that
                       field's name opens with the label's words (WCAG 2.5.3). */
                    aria-label={`${index === 0 ? `${t('quest.codeLabel')}: ` : ''}${t('quest.digitAria', { index: index + 1 })}`}
                    aria-invalid={codeState === 'error'}
                    required
                  />
                ))}
              </div>
              <Button variant="primary" type="submit" disabled={codeState === 'checking'} aria-busy={codeState === 'checking'}>
                {codeState === 'checking' ? t('quest.checking') : t('quest.submit')} <ForwardIcon size={iconSize.md} />
              </Button>
              {codeMessage && <p id="code-result" className={`code-result ${codeState}`}>{codeMessage}</p>}
              {/* Said before the first digit: each field passes the focus on
                  by itself. And the result of the check, in a region that is
                  on the page before its text changes, so that every result
                  is announced. */}
              <p id="code-hint" className="sr-only">{t('quest.codeHint')}</p>
              <p className="sr-only" role="status">{codeMessage}</p>
            </form>
            </section>
            <button className="quest-kronika" type="button" onClick={() => setTreasuryOpen(true)}>
              <ChronicleIcon size={iconSize.lg} weight="duotone" /><span><strong>{t('quest.chronicleOpen')}</strong>{t('quest.chronicleOpenSub')}</span><ForwardIcon size={iconSize.md} />
            </button>
            <div className="quest-notes" role="group" aria-label={t('quest.notesAria')}>
              <p><TrailIcon size={iconSize.md} /> <span><strong>{t('quest.note1Title')}</strong>{t('quest.note1Body')}</span></p>
              <p><ShieldIcon size={iconSize.md} weight="duotone" /> <span><strong>{t('quest.note2Title')}</strong>{t('quest.note2Body')}</span></p>
            </div>
          </section>
        </section>

        {/* The invitation to install the app: what it adds to the game played
            here (the scanner, the offline map, the compass, one account) and
            the stores it is in. The visitor's own store comes first as the
            main action, the other one after it; a computer has no store of
            its own, so both are main. */}
        <section className="app-invite" id="aplikacja" aria-label={t('app.sectionAria')}>
          <div className="app-invite-board">
            <div className="app-invite-intro">
              <p className="eyebrow"><AppIcon size={iconSize.sm} weight="fill" /> {t('app.eyebrow')}</p>
              <h2>{t('app.title')}</h2>
              <p>{t('app.lead')}</p>
              <div className="app-invite-actions">
                {stores.map((store) => (
                  <StoreLink key={store.id} store={store} variant={ownStore && store !== ownStore ? 'ghost' : 'primary'} label={t(`app.${store.id}.download`)}>
                    <store.Icon size={iconSize.md} weight="fill" /> {t(`app.${store.id}.download`)}
                  </StoreLink>
                ))}
              </div>
            </div>
            <ul className="app-invite-perks">
              <li>
                <RewardIcon size={iconSize.xl} weight="duotone" />
                <h3>{t('app.perk1Title')}</h3>
                <p>{t('app.perk1Body')}</p>
              </li>
              <li>
                <AtlasIcon size={iconSize.xl} weight="duotone" />
                <h3>{t('app.perk2Title')}</h3>
                <p>{t('app.perk2Body')}</p>
              </li>
              <li>
                <NavigateIcon size={iconSize.xl} weight="duotone" />
                <h3>{t('app.perk3Title')}</h3>
                <p>{t('app.perk3Body')}</p>
              </li>
              <li>
                <ChronicleIcon size={iconSize.xl} weight="duotone" />
                <h3>{t('app.perk4Title')}</h3>
                <p>{t('app.perk4Body')}</p>
              </li>
            </ul>
          </div>
        </section>

        <section className="lore" id="o-chatynkowie" aria-label={t('lore.sectionAria')}>
          <div className="lore-board">
            <div className="lore-intro">
              <p className="eyebrow"><LoreIcon size={iconSize.sm} weight="fill" /> {t('lore.eyebrow')}</p>
              <h2>{t('lore.title')}</h2>
              <p>{t('lore.intro1')}</p>
              <p>{t('lore.intro2')}</p>
            </div>
            <div className="lore-creed">
              <CreedIcon size={iconSize.hero} weight="duotone" />
              <blockquote>{t('lore.creedQuote')}</blockquote>
              <p>{t('lore.creedBody')}</p>
              <div className="lore-actions">
                <Button variant="primary" onClick={() => navigateTo('mapa')}>
                  {t('lore.openAtlas')} <ForwardIcon size={iconSize.md} />
                </Button>
                <Button variant="ghost" onClick={() => navigateTo('magia')}>
                  {t('lore.howToStart')}
                </Button>
              </div>
              <CottageGallery images={GALLERY_IMAGES} />
            </div>
            <ul className="lore-cards">
              <li>
                <CottageIcon size={iconSize.xl} weight="duotone" />
                <h3>{t('lore.cardWhatTitle')}</h3>
                <p>{t('lore.cardWhatBody')}</p>
              </li>
              <li>
                <ElfIcon size={iconSize.xl} weight="duotone" />
                <h3>{t('lore.cardWhoTitle')}</h3>
                <p>{t('lore.cardWhoBody')}</p>
              </li>
              <li>
                <ForestIcon size={iconSize.xl} weight="duotone" />
                <h3>{t('lore.cardFindTitle')}</h3>
                <p>{t('lore.cardFindBody')}</p>
              </li>
              <li>
                <QrIcon size={iconSize.xl} weight="duotone" />
                <h3>{t('lore.cardArriveTitle')}</h3>
                <p>{t('lore.cardArriveBody')}</p>
              </li>
            </ul>
          </div>
        </section>

        <section className="field-guide" id="magia">
          <div className="field-guide-intro">
            <p className="eyebrow"><NotebookIcon size={iconSize.sm} weight="fill" /> {t('guide.eyebrow')}</p>
            <h2>{t('guide.title')}</h2>
            <p>{t('guide.lead')}</p>
          </div>
          <ol className="field-guide-steps">
            <li><span>01</span><AtlasIcon size={iconSize.xl} weight="duotone" /><strong>{t('guide.step1Title')}</strong><p>{t('guide.step1Body')}</p></li>
            <li><span>02</span><TrailIcon size={iconSize.xl} weight="duotone" /><strong>{t('guide.step2Title')}</strong><p>{t('guide.step2Body')}</p></li>
            <li><span>03</span><KeyIcon size={iconSize.xl} weight="duotone" /><strong>{t('guide.step3Title')}</strong><p>{t('guide.step3Body')}</p></li>
            <li><span>04</span><NotebookIcon size={iconSize.xl} weight="duotone" /><strong>{t('guide.step4Title')}</strong><p>{t('guide.step4Body')}</p></li>
          </ol>
          <div className="field-guide-photo">
            <img src="assets/img/chatynkowo-trail.webp" alt={t('guide.photoAlt')} loading="lazy" decoding="async" />
            <blockquote>{t('guide.quote')}</blockquote>
          </div>
        </section>

      {foundCount > 0 && (
        <button
          type="button"
          className="treasury-toggle"
          onClick={() => setTreasuryOpen(true)}
          aria-label={t('treasury.toggleAria', { count: Object.keys(stored.badges).length })}
        >
          <ChronicleIcon size={iconSize.xl} weight="fill" />
          <span>{Object.keys(stored.badges).length}</span>
        </button>
      )}


      {achievement && <div className="achievement-toast" role="status"><ChronicleIcon size={iconSize.md} weight="fill" />{achievement}</div>}

      {treasuryOpen && (
        <Modal className="treasury-modal" labelledBy="treasury-name treasury-title" closeLabel={t('treasury.closeAria')} onClose={() => setTreasuryOpen(false)}>
          {/* The buttons that open and close this dialog call it the
              Chronicle, and its heading comes from the editor: its name
              carries both, the first unseen. */}
          <span id="treasury-name" hidden>{t('quest.chronicle')}</span>
          <ChronicleIcon className="modal-emblem" size={iconSize.emblem} weight="duotone" />
          <h2 id="treasury-title" lang={foreign(rewards)}>{rewards.treasury.title}</h2>
          {rewards.treasury.intro
            ? <div className="markdown treasury-intro" lang={foreign(rewards)} dangerouslySetInnerHTML={{ __html: marked.parse(rewards.treasury.intro) as string }} />
            : <p>{foundCount ? t('treasury.fallbackProgress', { found: foundCount, total: cottages.length }) : t('treasury.fallbackEmpty')}</p>}
          <div className="badge-grid">
            {kronikaLevels.map((level) => {
              const earned = Boolean(stored.badges[level.id])
              return (
                <button
                  type="button"
                  className={`badge-item${earned ? ' is-earned' : ''}`}
                  key={level.id}
                  onClick={() => setRewardDetail(level)}
                >
                  <span className="badge-art">
                    {level.image
                      ? <img src={level.image} alt="" loading="lazy" decoding="async" />
                      : earned ? <RewardIcon size={iconSize.xl} weight="fill" /> : <ShieldIcon size={iconSize.xl} />}
                  </span>
                  <span className="badge-text">
                    <strong lang={foreign(rewards)}>{level.name}</strong>
                    <em>{earned ? t('treasury.badgeEarned') : t('treasury.badgeLocked')}</em>
                  </span>
                </button>
              )
            })}
          </div>
          {completed && <LinkButton variant="primary" href="ranking.html">{t('treasury.seeRanking')}</LinkButton>}
        </Modal>
      )}

      {rewardDetail && (
        <Modal className="reward-modal" labelledBy="reward-title" stacked closeLabel={t('reward.closeAria')} onClose={() => setRewardDetail(null)}>
          <h2 id="reward-title" lang={foreign(rewards)}>{rewardDetail.name}</h2>
          {rewardDetail.image && <div className="reward-art"><img src={rewardDetail.image} alt={rewardDetail.name} decoding="async" /></div>}
          {stored.badges[rewardDetail.id]
            ? <p className="reward-status is-earned"><RewardIcon size={iconSize.md} weight="fill" /> {t('reward.earned')}</p>
            : <p className="reward-status">{rewardLockedHint(rewardDetail, cottages.length)}</p>}
          {rewardDetail.body && <div className="markdown" lang={foreign(rewards)} dangerouslySetInnerHTML={{ __html: marked.parse(rewardDetail.body) as string }} />}
        </Modal>
      )}

      {story && (
        <Modal className="story-modal" labelledBy="story-title" describedBy="story-status story-reward" closeLabel={t('story.closeAria')} onClose={() => setStory(null)}>
          <div className={`story-photo${content.storyPhotos(story).length > 1 ? ' is-gallery' : ''}`}>
            {content.storyPhotos(story).map((src) => (
              <img key={src} src={src} alt={t('story.photoAlt', { title: story.title })} loading="lazy" decoding="async" />
            ))}
          </div>
          <div className="story-body">
            <p id="story-status" className={`story-unlocked${storyPreviouslyFound ? ' is-returning' : ''}`} data-note={t('story.revisitNote')}>
              <FoundIcon size={iconSize.md} weight="fill" />
              {storyPreviouslyFound ? t('story.foundBefore') : t('story.unlocked')}
            </p>
            <p id="story-reward" className="sr-only">{storyReward}</p>
            <h2 id="story-title" lang={foreign(story)}>{story.title}</h2>
            {story.virtue && <p className="story-virtue">{t('story.virtuePrefix')} <strong lang={foreign(story)}>{story.virtue}</strong></p>}
            <div className="audio-card">
              <StoryAudioIcon size={iconSize.xl} weight="duotone" />
              <div><strong>{t('story.listen')}</strong><AudioPlayer {...storyAudio(story.slug, language)} fallbackNote={t('player.fallbackLanguage')} title={story.title} /></div>
            </div>
            <div className="markdown" lang={foreign(story)} dangerouslySetInnerHTML={{ __html: marked.parse(story.storyMarkdown) as string }} />
          </div>
        </Modal>
      )}
    </SitePage>
  )
}

export default App
