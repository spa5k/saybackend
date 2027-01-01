import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { PageHero } from '@/components/paper/PageHero'

import { formatDate } from '@/lib/content'
import { guides } from '@/lib/guides'
import { SITE, breadcrumb, seo } from '@/lib/site'

const META = {
  title: 'Backend Engineering & DevOps Guides',
  description:
    'Practical guides on backend engineering, DevOps, and building software: API comparisons, data tooling, and hands-on advice for backend teams.',
}

export const Route = createFileRoute('/guides/')({
  beforeLoad: () => {
    if (!guides.length) throw notFound()
  },
  head: () =>
    seo({
      ...META,
      path: '/guides',
      schema: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Guides',
        description: META.description,
        url: `${SITE.origin}/guides/`,
        isPartOf: { '@type': 'WebSite', '@id': `${SITE.origin}/#website` },
        breadcrumb: breadcrumb([
          { name: 'Home', path: '/' },
          { name: 'Guides', path: '/guides/' },
        ]),
      },
    }),
  component: GuidesIndex,
})

function GuidesIndex() {
  // Guides are sorted newest first, so years come out in descending order.
  const byYear = new Map<string, typeof guides>()
  for (const guide of guides) {
    const year = guide.created_at.slice(0, 4)
    byYear.set(year, [...(byYear.get(year) ?? []), guide])
  }
  return (
    <>
      <PageHero
        motif={{ name: 'squares' }}
        eyebrow="Guides"
        title="Guides"
        meta={META.description}
      />
      <section className="page-frame archive-page">
        {[...byYear].map(([year, yearGuides]) => (
          <section className="archive-year" key={year}>
            <h2>{year}</h2>
            <div>
              {yearGuides.map((guide) => (
                <article className="archive-row" key={guide.slug}>
                  <time dateTime={guide.created_at}>
                    {formatDate(guide.created_at)}
                  </time>
                  <div>
                    <h3>
                      <Link
                        to="/guides/$slug/"
                        params={{ slug: guide.slug }}
                        reloadDocument
                      >
                        {guide.title}
                      </Link>
                    </h3>
                    <p>{guide.meta_description}</p>
                  </div>
                  <span>{guide.reading_time_minutes} min</span>
                </article>
              ))}
            </div>
          </section>
        ))}
      </section>
    </>
  )
}
