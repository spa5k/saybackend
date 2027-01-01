import { UI_LOCALES, LOCALE_META, STRINGS } from '@/lib/i18n'
import type { UiLocale } from '@/lib/i18n'

/**
 * Plain-anchor language switcher. Full page loads on purpose: localized pages
 * are static, and the prerender crawler discovers them from these hrefs.
 */
export function LocaleSwitcher({
  current,
  locales = UI_LOCALES,
  hrefFor,
}: {
  current: UiLocale
  /** Locales to offer; the switcher is hidden when there is only one. */
  locales?: ReadonlyArray<UiLocale>
  hrefFor: (locale: UiLocale) => string
}) {
  if (locales.length < 2) return null
  return (
    <nav
      className="locale-links page-narrow"
      aria-label={STRINGS[current].language}
    >
      <span className="locale-links-label">{STRINGS[current].language}</span>
      {locales.map((locale) =>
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
