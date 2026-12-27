import { Link } from '@tanstack/react-router'
import type { CSSProperties, ReactNode } from 'react'

import type { UiLocale } from '@/lib/i18n'

/**
 * A link to a blog post that stays inside the current locale
 * (`/blog/x/` or `/es/blog/x/`).
 */
export function LocalizedPostLink({
  locale,
  slug,
  children,
  className,
  style,
  reloadDocument = false,
}: {
  locale: UiLocale
  slug: string
  children: ReactNode
  className?: string
  style?: CSSProperties
  reloadDocument?: boolean
}) {
  if (locale === 'en') {
    return (
      <Link
        to="/blog/$slug/"
        params={{ slug }}
        className={className}
        style={style}
        reloadDocument={reloadDocument}
      >
        {children}
      </Link>
    )
  }
  return (
    <Link
      to="/$locale/blog/$slug/"
      params={{ locale, slug }}
      className={className}
      style={style}
      reloadDocument={reloadDocument}
    >
      {children}
    </Link>
  )
}
