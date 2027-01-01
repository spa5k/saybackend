import { lazy } from 'react'
import type { ComponentType, ElementType } from 'react'

import { FigureTextProvider, loadFigureText } from '@/lib/figureText'
import { CONTENT_LOCALES, LOCALE_META } from '@/lib/i18n'
import type { Locale, UiLocale } from '@/lib/i18n'

type MdxContentProps = {
  components?: Record<string, ElementType>
}

type Frontmatter = {
  title: string
  /** Shorter title for search results; the on-page headline keeps `title`. */
  seoTitle?: string
  description: string
  date: string
  updated?: string
  draft?: boolean
  wip?: boolean
  slug?: string
  oldPath?: string
  ogImage?: string
  tags?: Array<string>
  faqs?: Array<{ question: string; answer: string }>
  demoURL?: string
  repoURL?: string
  /** schema.org category; marks a project as a SoftwareApplication. */
  applicationCategory?: string
  /** Price in USD, for SoftwareApplication offers. */
  price?: string
}

type ContentModule = {
  default: ComponentType<MdxContentProps>
  frontmatter: Frontmatter
}

export type Post = Frontmatter & {
  id: string
  slug: string
  href: string
  readingMinutes: number
  Content: ComponentType<MdxContentProps>
}

export type Project = Frontmatter & {
  id: string
  slug: string
  href: string
  Content: ComponentType<MdxContentProps>
}

const blogFrontmatter = {
  ...import.meta.glob<Frontmatter>('../content/blog/07-*/index.mdx', {
    eager: true,
    import: 'default',
    query: '?frontmatter-only',
  }),
  ...import.meta.glob<Frontmatter>('../content/blog/10-*/index.mdx', {
    eager: true,
    import: 'default',
    query: '?frontmatter-only',
  }),
  ...import.meta.glob<Frontmatter>('../content/blog/20*/index.mdx', {
    eager: true,
    import: 'default',
    query: '?frontmatter-only',
  }),
}
const blogModules = {
  ...import.meta.glob<ContentModule>('../content/blog/07-*/index.mdx'),
  ...import.meta.glob<ContentModule>('../content/blog/10-*/index.mdx'),
  ...import.meta.glob<ContentModule>('../content/blog/20*/index.mdx'),
}
const projectFrontmatter = import.meta.glob<Frontmatter>(
  '../content/projects/**/index.md',
  {
    eager: true,
    import: 'default',
    query: '?frontmatter-only',
  },
)
const projectModules = import.meta.glob<ContentModule>(
  '../content/projects/**/index.md',
)

/** Per-locale translation modules: `index.<locale>.mdx` beside `index.mdx`. */
const translationFrontmatterEs = import.meta.glob<Frontmatter>(
  '../content/blog/*/index.es.mdx',
  { eager: true, import: 'default', query: '?frontmatter-only' },
)
const translationModulesEs = import.meta.glob<ContentModule>(
  '../content/blog/*/index.es.mdx',
)
const translationFrontmatterPtBr = import.meta.glob<Frontmatter>(
  '../content/blog/*/index.pt-br.mdx',
  { eager: true, import: 'default', query: '?frontmatter-only' },
)
const translationModulesPtBr = import.meta.glob<ContentModule>(
  '../content/blog/*/index.pt-br.mdx',
)
const translationFrontmatterFr = import.meta.glob<Frontmatter>(
  '../content/blog/*/index.fr.mdx',
  { eager: true, import: 'default', query: '?frontmatter-only' },
)
const translationModulesFr = import.meta.glob<ContentModule>(
  '../content/blog/*/index.fr.mdx',
)
const translationFrontmatterJa = import.meta.glob<Frontmatter>(
  '../content/blog/*/index.ja.mdx',
  { eager: true, import: 'default', query: '?frontmatter-only' },
)
const translationModulesJa = import.meta.glob<ContentModule>(
  '../content/blog/*/index.ja.mdx',
)

type TranslationEntry = {
  frontmatter: Frontmatter
  loadModule: () => Promise<ContentModule>
}

function collectTranslations(
  frontmatterByPath: Record<string, Frontmatter>,
  modulesByPath: Record<string, () => Promise<ContentModule>>,
) {
  const byFolderId = new Map<string, TranslationEntry>()
  for (const [path, frontmatter] of Object.entries(frontmatterByPath)) {
    byFolderId.set(directoryId(path), {
      frontmatter,
      loadModule: modulesByPath[path],
    })
  }
  return byFolderId
}

const translations: Record<Locale, Map<string, TranslationEntry>> = {
  es: collectTranslations(translationFrontmatterEs, translationModulesEs),
  'pt-br': collectTranslations(
    translationFrontmatterPtBr,
    translationModulesPtBr,
  ),
  fr: collectTranslations(translationFrontmatterFr, translationModulesFr),
  ja: collectTranslations(translationFrontmatterJa, translationModulesJa),
}

/**
 * Posts that show their translations: the three newest. The other
 * `index.<locale>.mdx` files stay in the repo but are hidden, and their URLs
 * redirect to the English post. Add a folder id here to show a translation.
 */
const TRANSLATED_POST_IDS = new Set([
  '2026-nov-code-mode-explained',
  '2026-nov-solid-2-async-reactive-graph',
  '2026-nov-saybackend-redesign',
])

function getTranslation(locale: Locale, id: string) {
  return TRANSLATED_POST_IDS.has(id) ? translations[locale].get(id) : undefined
}

const readingTimes: Record<string, number> = {
  '2025-jun-uuidv7-postgres': 17,
  '2026-jan-recreating-planetscale-pg-strict-in-rust': 13,
  '2026-jan-zustand-url-state-sharing': 2,
  '2024-aug-nextjs-electron-server-components': 7,
  '2024-jun-golang-dockerfile-optimized': 6,
  '2024-jun-saybackend-changelog': 1,
  '2024-sep-nextjs-deploy-any-server': 14,
  '2025-feb-text-chunking-rag-systems': 6,
  '2025-jan-kafka-docker-kraft-mode': 4,
  '2026-feb-happycontext-wide-logging': 4,
  '2026-feb-happymode-macos-appearance-scheduler': 5,
  '2026-aug-happycontext-performance': 11,
  '2026-oct-faster-github-actions': 6,
  '2026-aug-lint-ai-generated-code': 20,
  '2026-oct-prompt-caching-agent-harnesses': 17,
  '2026-jan-saybackend-changelog': 1,
  '2026-jun-conductor-claude-code-cliproxyapi': 6,
  '2026-may-cliproxyapi-factory-byok': 5,
  '2026-nov-saybackend-redesign': 5,
  '2026-dec-postgresql-19-backend-engineers': 7,
  '2026-dec-self-host-nextjs-16': 8,
  '2026-dec-cliproxyapi-setup-fixes': 8,
  '2026-dec-golang-dockerfile-best-practices': 8,
  '2026-dec-uuidv7-postgres-functions-size': 7,
  '2026-nov-code-mode-explained': 9,
  '2026-nov-code-mode-pi': 10,
  '2026-nov-code-mode-claude-code': 9,
  '2026-dec-code-mode-opencode': 8,
  '2026-dec-code-mode-compared': 8,
  '2026-dec-vllm-fallback-detokenizer': 11,
  '2026-dec-nvidia-dynamo-code-audit': 14,
  '2026-nov-lint-baseline': 10,
  '2026-nov-agents-prove-changes': 10,
  '2026-nov-ai-review-agents': 9,
  '2026-dec-github-actions-minutes': 9,
  '2026-dec-rust-target-disk-space': 9,
  '2026-dec-rust-mbx-worktrees': 9,
  '2026-dec-git-twig-cow-worktrees': 9,
  '2026-dec-faster-rust-dev-builds': 9,
  '2026-dec-dockerize-rust-service': 9,
  '2026-nov-solid-2-async-reactive-graph': 9,
  '2026-dec-migrate-solidstart-solid-2': 8,
  '2026-dec-solidstart-maintenance-options': 8,
  '2026-dec-self-host-tanstack-start': 9,
  '2026-dec-tanstack-start-server-functions': 9,
  '2026-dec-solid-start-mode-vs-tanstack-start': 9,
  '2026-dec-blog-on-tanstack-start': 8,
}

function directoryId(path: string) {
  return path.split('/').at(-2) ?? path
}

/** A draft, or a post with a date after the build day, is not published. */
export function isPublished(post: Pick<Frontmatter, 'draft' | 'date'>) {
  return !post.draft && post.date.slice(0, 10) <= __BUILD_DATE__
}

export const posts: Array<Post> = Object.entries(blogFrontmatter)
  .map(([path, frontmatter]) => {
    const id = directoryId(path)
    const slug = frontmatter.slug || id
    const loadModule = blogModules[path]
    return {
      ...frontmatter,
      id,
      slug,
      href: `/blog/${slug}`,
      readingMinutes: readingTimes[id] ?? 1,
      Content: lazy(async () => {
        const module = await loadModule()
        return { default: module.default }
      }),
    }
  })
  // The local dev server shows unpublished posts too, so they can be read first.
  .filter((post) => import.meta.env.DEV || isPublished(post))
  .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))

/** Slugs of posts that exist but are not published in this build. */
export const unpublishedSlugs = new Set(
  Object.entries(blogFrontmatter)
    .map(([path, frontmatter]) => frontmatter.slug || directoryId(path))
    .filter((slug) => !posts.some((post) => post.slug === slug)),
)

export const projects: Array<Project> = Object.entries(projectFrontmatter)
  .map(([path, frontmatter]) => {
    const id = directoryId(path)
    const slug = frontmatter.slug || id
    const loadModule = projectModules[path]
    return {
      ...frontmatter,
      id,
      slug,
      href: `/projects/${slug}`,
      Content: lazy(async () => {
        const module = await loadModule()
        return { default: module.default }
      }),
    }
  })
  .filter((project) => !project.draft)
  .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))

export const legacyPostRedirects = Object.fromEntries(
  posts
    .filter((post) => post.oldPath)
    .map((post) => [post.oldPath as string, post.slug]),
)

export function getPost(slug: string) {
  return posts.find((post) => post.slug === slug)
}

/** A post resolved for one locale: translated when possible, English otherwise. */
export type LocalizedPost = Post & {
  locale: UiLocale
  /** True for a non-English locale whose `index.<locale>.mdx` does not exist yet. */
  untranslated: boolean
}

/** Locales in which the post has a real translation. */
export function postTranslationLocales(post: Post): Array<Locale> {
  return CONTENT_LOCALES.filter((locale) => getTranslation(locale, post.id))
}

const TRANSLATED_FIELDS = ['title', 'seoTitle', 'description', 'faqs'] as const

function localizePost(locale: UiLocale, base: Post): LocalizedPost {
  if (locale === 'en') return { ...base, locale: 'en', untranslated: false }
  const translation = getTranslation(locale, base.id)
  if (!translation) {
    return {
      ...base,
      locale,
      untranslated: true,
      href: `/${locale}/blog/${base.slug}`,
    }
  }
  const overrides: Partial<Post> = {}
  for (const field of TRANSLATED_FIELDS) {
    if (translation.frontmatter[field] !== undefined) {
      // The cast is safe: the fields above come straight from a Frontmatter.
      ;(overrides as Record<string, unknown>)[field] =
        translation.frontmatter[field]
    }
  }
  return {
    ...base,
    ...overrides,
    locale,
    untranslated: false,
    href: `/${locale}/blog/${base.slug}`,
    Content: lazy(async () => {
      const [module, figureText] = await Promise.all([
        translation.loadModule(),
        loadFigureText(base.id, locale),
      ])
      const Body = module.default
      return {
        default: (props: MdxContentProps) => (
          <FigureTextProvider text={figureText}>
            <Body {...props} />
          </FigureTextProvider>
        ),
      }
    }),
  }
}

/** Every published post in English; for other locales, only translated posts. */
export function localizedPosts(locale: UiLocale): Array<LocalizedPost> {
  return posts
    .map((post) => localizePost(locale, post))
    .filter((post) => !post.untranslated)
}

/** One post for a locale; falls back to the English body when untranslated. */
export function getPostForLocale(slug: string, locale: UiLocale) {
  const base = posts.find((post) => post.slug === slug)
  return base ? localizePost(locale, base) : undefined
}

export function getProject(slug: string) {
  return projects.find((project) => project.slug === slug)
}

export function getRelatedPosts(post: Post, limit = 3) {
  const tags = new Set(post.tags ?? [])
  return posts
    .filter((candidate) => candidate.slug !== post.slug)
    .map((candidate) => ({
      post: candidate,
      relevance: (candidate.tags ?? []).filter((tag) => tags.has(tag)).length,
    }))
    .filter(({ relevance }) => relevance > 0)
    .sort(
      (a, b) =>
        b.relevance - a.relevance ||
        Date.parse(b.post.date) - Date.parse(a.post.date),
    )
    .slice(0, limit)
    .map(({ post: candidate }) => candidate)
}

export function formatDate(date: string, locale: UiLocale = 'en') {
  const normalized = /^\d{4}-\d{2}-\d{2}/.test(date)
    ? `${date.slice(0, 10)}T00:00:00Z`
    : date
  return new Intl.DateTimeFormat(LOCALE_META[locale].intl, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(normalized))
}
