import { createFileRoute, notFound } from '@tanstack/react-router'

import { BlogIndexPage } from '@/components/pages/BlogIndexPage'
import { CONTENT_LOCALES, LOCALE_META, STRINGS, isLocale } from '@/lib/i18n'
import { blogIndexAlternates, breadcrumb, seo, SITE } from '@/lib/site'

export const Route = createFileRoute('/$locale/blog/')({
  ssr: true,
  beforeLoad: ({ params }) => {
    if (!isLocale(params.locale)) throw notFound()
  },
  loader: ({ params }) => ({ locale: params.locale }),
  head: ({ loaderData }) => {
    const locale = isLocale(loaderData?.locale) ? loaderData.locale : 'en'
    const t = STRINGS[locale]
    const path = `/${locale}/blog`
    return seo({
      title: t.blogTitle,
      description: t.blogDescription,
      path,
      locale,
      alternates: blogIndexAlternates(['en', ...CONTENT_LOCALES]),
      schema: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: t.collectionName,
        description: t.blogDescription,
        url: `${SITE.origin}/${locale}/blog/`,
        inLanguage: LOCALE_META[locale].htmlLang,
        isPartOf: { '@type': 'WebSite', '@id': `${SITE.origin}/#website` },
        breadcrumb: breadcrumb([
          { name: t.home, path: '/' },
          { name: t.blogCrumb, path: `/${locale}/blog/` },
        ]),
      },
    })
  },
  component: () => <BlogIndexPageLocale />,
})

function BlogIndexPageLocale() {
  const { locale } = Route.useParams()
  if (!isLocale(locale)) throw notFound()
  return <BlogIndexPage locale={locale} />
}
