import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ForwardIcon, IconButton, iconSize } from '../ui'
import { HeaderAccount } from './HeaderAccount'
import { LanguageMenu } from './LanguageMenu'
import type { SitePageId } from './SitePage'
import './SiteChrome.css'

export type NavigationItem = {
  label: string
  href?: string
  onClick?: () => void
}

type SiteHeaderProps = {
  /* The page this header is on: the account control marks it as current. */
  page: SitePageId
  items: NavigationItem[]
}

export function SiteHeader({ page, items }: SiteHeaderProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const navRef = useRef<HTMLElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)

  /* The folded menu. Its button stands after the navigation in the document
     (on the wide layout the navigation comes first in the row), so Tab from
     the button would walk past the items into the page: opening sends the
     focus to the first item instead. The menu closes the way the language
     list does: on Escape, which returns the focus to the button, and when
     the focus or a press lands outside it, so an open menu never covers what
     is being used underneath. */
  useEffect(() => {
    if (!open) return
    const outside = (target: EventTarget | null) =>
      !(target instanceof Node && (navRef.current?.contains(target) || toggleRef.current?.contains(target)))
    const closeOnOutside = (event: Event) => {
      if (outside(event.target)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      toggleRef.current?.focus()
    }
    document.addEventListener('pointerdown', closeOnOutside)
    document.addEventListener('focusin', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    navRef.current?.querySelector<HTMLElement>('a, button')?.focus()
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside)
      document.removeEventListener('focusin', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  /* The folded menu shows a forward arrow on every item (SiteChrome.css). */
  const forward = <ForwardIcon className="nav-arrow" size={iconSize.sm} aria-hidden />

  return (
    <header className="site-header">
      <a className="brand" href="index.html" aria-label={t('header.brandAria')}>
        <img src="assets/img/logo.webp" alt="" />
        <span>Chatynkowo</span>
      </a>
      <nav ref={navRef} id="site-nav" className={`main-nav${open ? ' is-open' : ''}`} aria-label={t('header.navAria')} data-title={t('header.mobileNavTitle')}>
        {items.map((item) => item.href ? (
          <a key={item.label} href={item.href} onClick={() => setOpen(false)}>{item.label}{forward}</a>
        ) : (
          <button key={item.label} type="button" onClick={() => { setOpen(false); item.onClick?.() }}>{item.label}{forward}</button>
        ))}
      </nav>
      <HeaderAccount page={page} />
      <LanguageMenu />
      <IconButton
        ref={toggleRef}
        className="nav-toggle"
        label={open ? t('header.closeMenu') : t('header.openMenu')}
        aria-expanded={open}
        aria-controls="site-nav"
        onClick={() => setOpen((value) => !value)}
      >
        <span className={`burger-icon${open ? ' is-open' : ''}`} aria-hidden="true"><i /><i /><i /></span>
      </IconButton>
    </header>
  )
}
