import { createFileRoute, notFound } from '@tanstack/react-router'

import { BlogPostPage } from '@/components/pages/BlogPostPage'
import {
  getPost,
  getPostForLocale,
  postTranslationLocales,
} from '@/lib/content'
import {
  LOCALE_META,
  STRINGS,
  isLocale,
  localizedBlogIndexHref,
} from '@/lib/i18n'
import type { UiLocale } from '@/lib/i18n'
import {
  blogAlternates,
  breadcrumb,
  seo,
  SITE,
  toIsoDateTime,
} from '@/lib/site'

export const Route = createFileRoute('/$locale/blog/$slug')({
  ssr: true,
  beforeLoad: ({ params }) => {
    if (!isLocale(params.locale)) throw notFound()
  },
  loader: ({ params }) => {
    if (!isLocale(params.locale)) throw notFound()
    const post = getPostForLocale(params.slug, params.locale)
    const englishPost = getPost(params.slug)
    if (!post || !englishPost) throw notFound()
    return {
      locale: params.locale,
      untranslated: post.untranslated,
      slug: post.slug,
      title: post.title,
      seoTitle: post.seoTitle,
      description: post.description,
      date: post.date,
      updated: post.updated,
      tags: englishPost.tags ?? [],
      ogImage: englishPost.ogImage,
      faqs: post.faqs,
      translations: [
        'en',
        ...postTranslationLocales(englishPost),
      ] as Array<UiLocale>,
    }
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const locale = loaderData.locale
    const t = STRINGS[locale]
    const localizedPath = `/${locale}/blog/${loaderData.slug}`
    const englishUrl = `${SITE.origin}/blog/${loaderData.slug}/`
    // Untranslated pages borrow the English body, so their canonical is the
    // English original; translated pages are canonical themselves.
    const canonical = loaderData.untranslated ? englishUrl : undefined
    const url = loaderData.untranslated
      ? englishUrl
      : `${SITE.origin}${localizedPath}/`
    const articleTags = loaderData.tags.slice(0, 12)
    return seo({
      title: loaderData.seoTitle ?? loaderData.title,
      description: loaderData.description,
      path: localizedPath,
      canonical,
      locale: loaderData.locale,
      image: loaderData.ogImage,
      type: 'article',
      publishedTime: loaderData.date,
      modifiedTime: loaderData.updated ?? loaderData.date,
      tags: articleTags,
      alternates: blogAlternates(loaderData.slug, loaderData.translations),
      schema: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BlogPosting',
            headline: loaderData.title,
            image: new URL(
              loaderData.ogImage ?? '/images/blog.png',
              SITE.origin,
            ).href,
            url,
            author: {
              '@type': 'Person',
              '@id': `${SITE.origin}/#author`,
              name: 'Kamran Tahir',
              url: `${SITE.origin}/about/`,
            },
            publisher: {
              '@type': 'Organization',
              '@id': `${SITE.origin}/#organization`,
              name: SITE.title,
              logo: {
                '@type': 'ImageObject',
                url: `${SITE.origin}/images/saybackend.png`,
              },
            },
            datePublished: toIsoDateTime(loaderData.date),
            dateModified: toIsoDateTime(loaderData.updated ?? loaderData.date),
            description: loaderData.description,
            mainEntityOfPage: { '@type': 'WebPage', '@id': url },
            // Untranslated pages serve the English body, so the schema must
            // describe the English article the canonical points at.
            inLanguage: loaderData.untranslated
              ? 'en'
              : LOCALE_META[loaderData.locale].htmlLang,
            about: articleTags,
            keywords: articleTags.join(', '),
          },
          breadcrumb([
            { name: t.home, path: '/' },
            { name: t.blogCrumb, path: localizedBlogIndexHref(locale) },
            { name: loaderData.title },
          ]),
          ...(loaderData.faqs?.length
            ? [
                {
                  '@type': 'FAQPage',
                  mainEntity: loaderData.faqs.map((faq) => ({
                    '@type': 'Question',
                    name: faq.question,
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: faq.answer,
                    },
                  })),
                },
              ]
            : []),
        ],
      },
    })
  },
  component: PostPage,
})

function PostPage() {
  const { locale, slug } = Route.useParams()
  if (!isLocale(locale)) throw notFound()
  return <BlogPostPage locale={locale} slug={slug} />
}
