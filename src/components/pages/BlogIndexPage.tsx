import { Link } from '@tanstack/react-router'

import { PageHero } from '@/components/paper/PageHero'
import { PostList } from '@/components/paper/PostList'
import { LocaleSwitcher } from '@/components/LocaleSwitcher'
import { localizedPosts } from '@/lib/content'
import { STRINGS } from '@/lib/i18n'
import type { UiLocale } from '@/lib/i18n'
import { topicCards } from '@/lib/topics'

/** The blog archive page for any locale. */
export function BlogIndexPage({ locale }: { locale: UiLocale }) {
  const t = STRINGS[locale]
  const localized = localizedPosts(locale)
  const byYear = localized.reduce<Record<string, typeof localized>>(
    (years, post) => {
      const year = post.date.slice(0, 4)
      years[year] ??= []
      years[year].push(post)
      return years
    },
    {},
  )
  return (
    <>
      <PageHero
        motif={{ name: 'squares' }}
        title={t.allWriting}
        meta={t.postsNewestFirst(localized.length)}
      />
      <LocaleSwitcher
        current={locale}
        hrefFor={(forLocale) =>
          forLocale === 'en' ? '/blog/' : `/${forLocale}/blog/`
        }
      />
      <section className="page-narrow archive-page">
        <div className="topic-pills">
          {topicCards().map((topic) => (
            <Link
              key={topic.slug}
              to="/topics/$topic/"
              params={{ topic: topic.slug }}
            >
              {topic.name} <span>{topic.count}</span>
            </Link>
          ))}
        </div>
        {Object.entries(byYear)
          .sort(([a], [b]) => Number(b) - Number(a))
          .map(([year, yearPosts]) => (
            <section className="archive-year" key={year}>
              <h2>{year}</h2>
              <PostList posts={yearPosts} motifs locale={locale} />
            </section>
          ))}
      </section>
    </>
  )
}
