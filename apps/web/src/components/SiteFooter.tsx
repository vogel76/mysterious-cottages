import { useTranslation } from 'react-i18next'
import { SOCIAL_LINKS } from '@chatynkowo/core'
import { FacebookIcon, InstagramIcon, iconSize } from '../ui'
import './SiteChrome.css'

export function SiteFooter() {
  const { t } = useTranslation()

  return (
    <footer className="site-footer">
      <a className="footer-brand" href="#top"><img src="assets/img/logo.webp" alt="" /><span>Chatynkowo</span></a>
      {/* The legal pages exist as separate documents per language, so their
          hrefs live in the dictionaries next to the labels. */}
      <nav aria-label={t('footer.docsAria')}><a href={t('footer.termsHref')}>{t('footer.terms')}</a><a href={t('footer.privacyHref')}>{t('footer.privacy')}</a></nav>
      <nav aria-label={t('footer.socialAria')}>
        {/* Both open a new tab; the name says so, as the store links' names do. */}
        <a href={SOCIAL_LINKS.instagram} rel="noreferrer" target="_blank" aria-label={t('common.opensInNewTab', { label: 'Instagram' })}><InstagramIcon size={iconSize.md} /> Instagram</a>
        <a href={SOCIAL_LINKS.facebook} rel="noreferrer" target="_blank" aria-label={t('common.opensInNewTab', { label: 'Facebook' })}><FacebookIcon size={iconSize.md} /> Facebook</a>
      </nav>
      <span className="footer-rev" aria-hidden="true">rev: {__COMMIT_HASH__}</span>
    </footer>
  )
}
