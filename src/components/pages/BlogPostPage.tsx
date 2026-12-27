import { Suspense } from 'react'

import { MarkdownLogo } from '@phosphor-icons/react'

import { LocaleSwitcher } from '@/components/LocaleSwitcher'
import { LocalizedPostLink } from '@/components/LocalizedPostLink'
import { Giscus } from '@/components/Giscus'
import { Circled } from '@/components/paper/Figure'
import { PageHero } from '@/components/paper/PageHero'
import { sceneOf } from '@/components/paper/scenes'
import CodeWindow from '@/components/mdx/CodeWindow'
import PostLink from '@/components/mdx/PostLink'
import ResponsiveTable from '@/components/mdx/ResponsiveTable'
import {
  formatDate,
  getPost,
  getPostForLocale,
  getRelatedPosts,
  localizedPosts,
} from '@/lib/content'
import { heroOf } from '@/lib/heroes'
import { localizedBlogHref, STRINGS } from '@/lib/i18n'
import type { UiLocale } from '@/lib/i18n'
import { markOf } from '@/lib/marks'

/**
 * The blog post page for any locale. Translated posts render their
 * translation; untranslated locales render the English body with a notice
 * and canonical back to the English original.
 */
export function BlogPostPage({
  locale,
  slug,
}: {
  locale: UiLocale
  slug: string
}) {
  const post = getPostForLocale(slug, locale)
  const englishPost = getPost(slug)
  if (!post || !englishPost) return null
  const t = STRINGS[locale]
  const localized = localizedPosts(locale)
  const postIndex = localized.findIndex((item) => item.slug === post.slug)
  const newerPost = postIndex > 0 ? localized.at(postIndex - 1) : undefined
  const olderPost = localized.at(postIndex + 1)
  const related = getRelatedPosts(englishPost)
    .filter(
      (candidate) =>
        candidate.slug !== newerPost?.slug &&
        candidate.slug !== olderPost?.slug,
    )
    .map((candidate) => localized.find((item) => item.slug === candidate.slug))
    .filter((item) => item !== undefined)
  const Content = post.Content

  return (
    <article className="post-page">
      <PageHero
        motif={heroOf(englishPost)}
        scene={sceneOf(post.slug)}
        eyebrow={markOf(englishPost).name}
        title={<PostTitle title={post.title} />}
        meta={
          <div className="post-byline">
            <a
              href="https://kamran.sh/"
              target="_blank"
              rel="noopener"
              title="Portfolio"
            >
              Kamran Tahir
            </a>
            <time dateTime={post.date}>{formatDate(post.date, locale)}</time>
            <span>
              {post.readingMinutes} {t.min}
            </span>
            <a
              href={`/blog/${post.slug}.md`}
              rel="alternate"
              type="text/markdown"
              title={t.markdownTitle}
            >
              <MarkdownLogo aria-hidden size={13} weight="bold" />
              {t.markdown}
            </a>
          </div>
        }
      />
      <LocaleSwitcher
        current={locale}
        hrefFor={(forLocale) => localizedBlogHref(forLocale, post.slug)}
      />
      {post.wip ? <div className="page-narrow wip-note">{t.wip}</div> : null}
      {post.untranslated && locale !== 'en' ? (
        <div className="page-narrow translation-note">{t.untranslated}</div>
      ) : null}
      <div className="post-body">
        <Suspense fallback={null}>
          <Content
            components={{
              a: PostLink,
              pre: CodeWindow,
              table: ResponsiveTable,
            }}
          />
        </Suspense>
        <footer className="post-end not-typography">
          <div className="post-tags">
            <span className="post-tombstone" aria-hidden="true" />
            {(post.tags ?? []).slice(0, 5).map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
          <span className="hand">— Kamran</span>
        </footer>
      </div>
      <nav className="post-navigation" aria-label={t.moreArticles}>
        {newerPost ? (
          <LocalizedPostLink
            locale={locale}
            slug={newerPost.slug}
            reloadDocument
          >
            <span>← {t.newer}</span>
            <strong>{newerPost.title}</strong>
          </LocalizedPostLink>
        ) : (
          <span />
        )}
        {olderPost ? (
          <LocalizedPostLink
            locale={locale}
            slug={olderPost.slug}
            reloadDocument
          >
            <span>{t.older} →</span>
            <strong>{olderPost.title}</strong>
          </LocalizedPostLink>
        ) : null}
      </nav>
      <section className="post-comments" aria-label={t.discussion}>
        <p className="eyebrow">{t.discussion}</p>
        <Giscus term={englishPost.oldPath} />
      </section>
      {related.length ? (
        <aside className="related-posts">
          <p className="eyebrow">{t.keepReading}</p>
          <div>
            {related.map((item) => (
              <LocalizedPostLink
                key={item.slug}
                locale={locale}
                slug={item.slug}
                reloadDocument
              >
                <span>{item.tags?.[0] ?? t.articleLabel}</span>
                <strong>{item.title}</strong>
              </LocalizedPostLink>
            ))}
          </div>
        </aside>
      ) : null}
    </article>
  )
}

/**
 * "Name: the rest" titles get the name in bold sans above the serif line.
 * The first headline number (77×, 95%) gets a pen circle.
 */
function PostTitle({ title }: { title: string }) {
  const split = title.match(/^([^:：]{3,36})[:：]\s*(.+)$/)
  const lead = split?.[1]
  const rest = split?.[2] ?? title
  const figure = rest.match(/\d[\d.,]*\s?(?:×|%)/)
  const start = figure?.index ?? -1
  return (
    <>
      {lead ? <b>{lead}:</b> : null}
      {figure && start >= 0 ? (
        <>
          {rest.slice(0, start)}
          <Circled>{figure[0]}</Circled>
          {rest.slice(start + figure[0].length)}
        </>
      ) : (
        rest
      )}
    </>
  )
}
