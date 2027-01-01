import type { Article } from 'outrank-next-js-blog'

// Written by scripts/sync-outrank.mjs. The glob returns nothing when the file
// has not been synced yet, so a fresh clone still builds.
const synced = import.meta.glob<Array<Article>>(
  '../data/outrank/articles.json',
  {
    eager: true,
    import: 'default',
  },
)

/**
 * Outrank is paused (January 2027): no article is synced, and the synced ones
 * are hidden. /guides and every guide return 404 and leave the sitemap. To
 * bring them back, build with VITE_GUIDES_ENABLED=true, remove the /guides
 * filter in vite.config.ts, add the sync script to `build` in package.json,
 * and restore the footer link in SiteShell.tsx.
 */
const guidesEnabled = import.meta.env.VITE_GUIDES_ENABLED === 'true'

export type Guide = Article & { href: string }

export const guides: Array<Guide> = guidesEnabled
  ? (Object.values(synced)[0] ?? []).map((article) => ({
      ...article,
      href: `/guides/${article.slug}`,
    }))
  : []

export function getGuide(slug: string) {
  return guides.find((guide) => guide.slug === slug)
}
