import { useEffect, useRef, useState } from 'react'
import { CheckIcon, ExpandIcon, iconSize } from '../ui'
import { useTranslation } from 'react-i18next'
import { LANGUAGES, toLanguage } from '../i18n'
import './SiteChrome.css'

/* The site's own dropdown for picking the interface language. A native
   <select> pops the OS-styled list, which breaks the storybook look — so the
   list is rendered by the site itself, in the same style as the header. */
export function LanguageMenu() {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const activeCode = toLanguage(i18n.resolvedLanguage)
  const active = LANGUAGES.find((language) => language.code === activeCode) ?? LANGUAGES[0]

  useEffect(() => {
    if (!open) return
    const outside = (target: EventTarget | null) => !(target instanceof Node && rootRef.current?.contains(target))
    /* A press outside closes the list once it is let go, not as it lands
       (WCAG 2.5.2): the press and its release must both be outside, so one
       dragged out of the list does not close it. A press the browser takes
       over for a scroll ends the same way. */
    let pressed: 'inside' | 'outside' | null = null
    const notePress = (event: PointerEvent) => { pressed = outside(event.target) ? 'outside' : 'inside' }
    const closeOnOutsideRelease = (event: PointerEvent) => {
      const closes = pressed === 'outside' && outside(event.target)
      pressed = null
      if (closes) setOpen(false)
    }
    /* Tab-out closes via focusin on the document — never via blur with
       relatedTarget: Safari does not focus buttons on click, so there a
       blur-based close fires mid-click with relatedTarget=null and unmounts
       the option before its click event, swallowing the selection. The
       focus that a press moves belongs to that press: its release decides. */
    const closeOnFocusOutside = (event: FocusEvent) => {
      if (!pressed && outside(event.target)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      pressed = null
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', notePress)
    document.addEventListener('pointerup', closeOnOutsideRelease)
    document.addEventListener('pointercancel', closeOnOutsideRelease)
    document.addEventListener('focusin', closeOnFocusOutside)
    document.addEventListener('keydown', closeOnEscape)
    // Focus lands on the current language, so arrows/Enter work right away.
    listRef.current?.querySelector<HTMLButtonElement>('[aria-current]')?.focus()
    return () => {
      document.removeEventListener('pointerdown', notePress)
      document.removeEventListener('pointerup', closeOnOutsideRelease)
      document.removeEventListener('pointercancel', closeOnOutsideRelease)
      document.removeEventListener('focusin', closeOnFocusOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  function moveFocus(offset: number) {
    const options = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    const index = options.indexOf(document.activeElement as HTMLButtonElement)
    options[(index + offset + options.length) % options.length]?.focus()
  }

  function choose(code: string) {
    void i18n.changeLanguage(code)
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div ref={rootRef} className="language-menu">
      <button
        ref={triggerRef}
        type="button"
        className="language-menu-trigger"
        aria-expanded={open}
        aria-label={t('header.languageButton', { name: active.nativeName, code: active.code.toUpperCase() })}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault()
            setOpen(true)
          }
        }}
      >
        {/* The name on a desktop, the code where the header is folded; the
            control's own name is the aria-label above, which holds both. */}
        <span className="language-menu-trigger__name" lang={active.code}>{active.nativeName}</span>
        <span className="language-menu-trigger__code" aria-hidden="true">{active.code.toUpperCase()}</span>
        <ExpandIcon size={iconSize.xs} weight="bold" aria-hidden />
      </button>
      {open && (
        <ul
          ref={listRef}
          className="language-menu-list"
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') { event.preventDefault(); moveFocus(1) }
            if (event.key === 'ArrowUp') { event.preventDefault(); moveFocus(-1) }
          }}
        >
          {LANGUAGES.map(({ code, nativeName }) => (
            <li key={code}>
              <button
                type="button"
                lang={code}
                aria-current={code === active.code ? 'true' : undefined}
                onClick={() => choose(code)}
              >
                {nativeName}
                {code === active.code && <CheckIcon size={iconSize.sm} weight="bold" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
