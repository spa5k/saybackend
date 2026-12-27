import { createFileRoute } from '@tanstack/react-router'

import { BlogIndexPage } from '@/components/pages/BlogIndexPage'
import { CONTENT_LOCALES } from '@/lib/i18n'
import {
  blogIndexAlternates,
  breadcrumb,
  PAGE_META,
  seo,
  SITE,
} from '@/lib/site'

export const Route = createFileRoute('/blog/')({
  head: () =>
    seo({
      ...PAGE_META.blog,
      path: '/blog',
      alternates: blogIndexAlternates(['en', ...CONTENT_LOCALES]),
      schema: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Backend Engineering Blog',
        description:
          'In-depth technical articles on backend development, DevOps, PostgreSQL, Kubernetes, and system architecture',
        url: `${SITE.origin}/blog/`,
        isPartOf: { '@type': 'WebSite', '@id': `${SITE.origin}/#website` },
        breadcrumb: breadcrumb([
          { name: 'Home', path: '/' },
          { name: 'Blog', path: '/blog/' },
        ]),
      },
    }),
  component: () => <BlogIndexPage locale="en" />,
})
