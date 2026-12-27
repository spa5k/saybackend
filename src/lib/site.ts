import { LOCALE_META, localizedBlogHref } from '@/lib/i18n'
import type { UiLocale } from '@/lib/i18n'

export const SITE = {
  title: 'SayBackend',
  description:
    'A blog about backend development, software engineering, and other tech topics.',
  origin: 'https://saybackend.com',
  email: 'hello@kamran.sh',
} as const

export const PAGE_META = {
  home: {
    title: 'SayBackend - Backend Engineering & DevOps Blog',
    description:
      'In-depth articles on backend development, DevOps, PostgreSQL, Kubernetes, and system architecture from a senior engineer.',
  },
  blog: {
    title: 'Backend Engineering Blog - SayBackend',
    description:
      'Technical articles on backend development, DevOps, PostgreSQL, Docker, and system architecture from a senior engineer.',
  },
  projects: {
    title: 'DevOps Projects & Portfolio - SayBackend',
    description:
      'Open-source projects, developer tools, and production deployments built with Go, Node.js, AWS, Kubernetes, PostgreSQL, Docker, and WebAssembly.',
  },
  about: {
    title: 'About Kamran Tahir - Senior Backend Engineer',
    description:
      'Senior Software Engineer for backend systems, AWS serverless architecture, PostgreSQL, and DevOps. 6+ years in production.',
  },
  hiring: {
    title: 'Work with Kamran Tahir - Senior Software Engineer',
    description:
      'Kamran Tahir is a Senior Software Engineer, currently Member of Technical Staff at Trelium and happy to discuss scalable systems and architectural challenges.',
  },
} as const

export const NOT_FOUND_META = {
  title: '404 — Not Found',
  description: 'The page you are looking for does not exist.',
  path: '/404',
} as const

type SeoInput = {
  title: string
  description: string
  path: string
  /** Overrides the canonical URL derived from `path` (used for untranslated
   * localized pages, which must point at their English original). */
  canonical?: string
  /** hreflang alternates; already-resolved absolute URLs. */
  alternates?: Array<{ hrefLang: string; href: string }>
  /** UI locale for og:locale; defaults to English. */
  locale?: UiLocale
  markdownPath?: string
  image?: string
  type?: 'website' | 'article'
  noindex?: boolean
  publishedTime?: string
  modifiedTime?: string
  tags?: Array<string>
  schema?: unknown
  /** Set to null for articles not written by Kamran (e.g. Outrank guides). */
  author?: string | null
}

export function seo({
  title,
  description,
  path,
  canonical,
  alternates,
  locale = 'en',
  markdownPath,
  image = '/images/blog.png',
  type = 'website',
  noindex = false,
  publishedTime,
  modifiedTime,
  tags = [],
  schema,
  author = 'Kamran Tahir',
}: SeoInput) {
  const canonicalPath = path === '/' || path.endsWith('/') ? path : `${path}/`
  const canonicalHref = canonical ?? new URL(canonicalPath, SITE.origin).href
  const socialImage = new URL(image, SITE.origin).href
  const suffix = ` | ${SITE.title}`
  // Keep titles within the ~60-character display limit: only add the brand
  // suffix when it fits, and never add it to titles that already carry it.
  const documentTitle = title.toLowerCase().includes(SITE.title.toLowerCase())
    ? title
    : title.length + suffix.length <= 60
      ? `${title}${suffix}`
      : title
  const robots = noindex
    ? 'noindex,follow'
    : 'index,follow,max-image-preview:large'
  const publishedDateTime = publishedTime
    ? toIsoDateTime(publishedTime)
    : undefined
  const modifiedDateTime = modifiedTime
    ? toIsoDateTime(modifiedTime)
    : undefined

  return {
    meta: [
      { title: documentTitle },
      { name: 'title', content: documentTitle },
      { name: 'description', content: description },
      { name: 'robots', content: robots },
      { property: 'og:type', content: type },
      { property: 'og:locale', content: LOCALE_META[locale].ogLocale },
      { property: 'og:url', content: canonicalHref },
      { property: 'og:title', content: documentTitle },
      { property: 'og:description', content: description },
      { property: 'og:image', content: socialImage },
      { property: 'og:image:alt', content: documentTitle },
      { property: 'og:site_name', content: SITE.title },
      ...(type === 'article'
        ? [
            ...(author ? [{ name: 'author', content: author }] : []),
            ...(publishedDateTime
              ? [
                  {
                    property: 'article:published_time',
                    content: publishedDateTime,
                  },
                ]
              : []),
            ...(modifiedDateTime
              ? [
                  {
                    property: 'article:modified_time',
                    content: modifiedDateTime,
                  },
                ]
              : []),
            ...(author
              ? [
                  {
                    property: 'article:author',
                    content: `${SITE.origin}/about/`,
                  },
                ]
              : []),
            ...tags.map((tag) => ({
              property: 'article:tag',
              content: tag,
            })),
          ]
        : []),
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:url', content: canonicalHref },
      { name: 'twitter:title', content: documentTitle },
      { name: 'twitter:description', content: description },
      { name: 'twitter:image', content: socialImage },
      { name: 'twitter:image:alt', content: documentTitle },
    ],
    links: [
      { rel: 'canonical', href: canonicalHref },
      ...(alternates ?? []).map((alternate) => ({
        rel: 'alternate',
        hreflang: alternate.hrefLang,
        href: alternate.href,
      })),
      ...(markdownPath
        ? [
            {
              rel: 'alternate',
              type: 'text/markdown',
              href: new URL(markdownPath, SITE.origin).href,
              title: `${documentTitle} — Markdown`,
            },
          ]
        : []),
    ],
    scripts: schema
      ? [
          {
            type: 'application/ld+json',
            children: JSON.stringify(schema),
          },
        ]
      : [],
  }
}

/**
 * hreflang alternates for a blog post across the given locales. `locales`
 * should include English plus every locale with a real translation;
 * `x-default` always points at the English original.
 */
export function blogAlternates(slug: string, locales: Array<UiLocale>) {
  const entries = locales.map((locale) => ({
    hrefLang: LOCALE_META[locale].htmlLang,
    href: new URL(localizedBlogHref(locale, slug), SITE.origin).href,
  }))
  return [
    ...entries,
    {
      hrefLang: 'x-default',
      href: new URL(localizedBlogHref('en', slug), SITE.origin).href,
    },
  ]
}

/** hreflang alternates for the blog index across the given locales. */
export function blogIndexAlternates(locales: Array<UiLocale>) {
  const entries = locales.map((locale) => ({
    hrefLang: LOCALE_META[locale].htmlLang,
    href: new URL(locale === 'en' ? '/blog/' : `/${locale}/blog/`, SITE.origin)
      .href,
  }))
  return [
    ...entries,
    { hrefLang: 'x-default', href: new URL('/blog/', SITE.origin).href },
  ]
}

export function toIsoDateTime(date: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return `${date}T00:00:00Z`
  }

  if (/(?:Z|[+-]\d{2}:\d{2})$/.test(date)) {
    return date
  }

  const parsed = new Date(date)
  return Number.isNaN(parsed.valueOf()) ? date : parsed.toISOString()
}

export function breadcrumb(items: Array<{ name: string; path?: string }>) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      ...(item.path ? { item: new URL(item.path, SITE.origin).href } : {}),
    })),
  }
}
