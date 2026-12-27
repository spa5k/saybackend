import { UI_LOCALES, LOCALE_META, STRINGS } from '@/lib/i18n'
import type { UiLocale } from '@/lib/i18n'

/**
 * Plain-anchor language switcher. Full page loads on purpose: localized pages
 * are static, and the prerender crawler discovers them from these hrefs.
 */
export function LocaleSwitcher({
  current,
  hrefFor,
}: {
  current: UiLocale
  hrefFor: (locale: UiLocale) => string
}) {
  return (
    <nav
      className="locale-links page-narrow"
      aria-label={STRINGS[current].language}
    >
      <span className="locale-links-label">{STRINGS[current].language}</span>
      {UI_LOCALES.map((locale) =>
        locale === current ? (
          <b key={locale} aria-current="page">
            {LOCALE_META[locale].name}
          </b>
        ) : (
          <a
            key={locale}
            href={hrefFor(locale)}
            hrefLang={LOCALE_META[locale].htmlLang}
          >
            {LOCALE_META[locale].name}
          </a>
        ),
      )}
    </nav>
  )
}
