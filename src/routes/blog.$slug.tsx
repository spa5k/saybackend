import { createFileRoute, notFound, redirect } from '@tanstack/react-router'

import { BlogPostPage } from '@/components/pages/BlogPostPage'
import {
  getPost,
  legacyPostRedirects,
  postTranslationLocales,
} from '@/lib/content'
import {
  blogAlternates,
  breadcrumb,
  seo,
  SITE,
  toIsoDateTime,
} from '@/lib/site'

export const Route = createFileRoute('/blog/$slug')({
  ssr: true,
  beforeLoad: ({ params }) => {
    const destination = legacyPostRedirects[params.slug]
    if (destination) {
      throw redirect({
        to: '/blog/$slug/',
        params: { slug: destination },
        statusCode: 301,
      })
    }
  },
  loader: ({ params }) => {
    const post = getPost(params.slug)
    if (!post) throw notFound()
    return {
      slug: post.slug,
      title: post.title,
      seoTitle: post.seoTitle,
      description: post.description,
      date: post.date,
      updated: post.updated,
      tags: post.tags ?? [],
      ogImage: post.ogImage,
      faqs: post.faqs,
      translations: postTranslationLocales(post),
    }
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const url = `${SITE.origin}/blog/${loaderData.slug}/`
    const articleTags = loaderData.tags.slice(0, 12)
    return seo({
      title: loaderData.seoTitle ?? loaderData.title,
      description: loaderData.description,
      path: `/blog/${loaderData.slug}`,
      markdownPath: `/blog/${loaderData.slug}.md`,
      image: loaderData.ogImage,
      type: 'article',
      publishedTime: loaderData.date,
      modifiedTime: loaderData.updated ?? loaderData.date,
      tags: articleTags,
      alternates: blogAlternates(loaderData.slug, [
        'en',
        ...loaderData.translations,
      ]),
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
            inLanguage: 'en',
            about: articleTags,
            keywords: articleTags.join(', '),
          },
          breadcrumb([
            { name: 'Home', path: '/' },
            { name: 'Blog', path: '/blog/' },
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
  const { slug } = Route.useParams()
  return <BlogPostPage locale="en" slug={slug} />
}
