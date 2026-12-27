/**
 * Site locales and UI strings. Post content translations live next to the
 * English source as `index.<locale>.mdx` (see src/lib/content.tsx); this file
 * only knows the locale list, their display metadata, and the small set of
 * interface strings used on localized pages.
 */
export const CONTENT_LOCALES = ['es', 'pt-br', 'fr', 'ja'] as const

export type Locale = (typeof CONTENT_LOCALES)[number]

/** English plus every content locale. */
export type UiLocale = 'en' | Locale

export const UI_LOCALES = [
  'en',
  ...CONTENT_LOCALES,
] as const satisfies Array<UiLocale>

export const LOCALE_META: Record<
  UiLocale,
  { htmlLang: string; intl: string; ogLocale: string; name: string }
> = {
  en: { htmlLang: 'en', intl: 'en-US', ogLocale: 'en_US', name: 'English' },
  es: { htmlLang: 'es', intl: 'es', ogLocale: 'es_ES', name: 'Español' },
  'pt-br': {
    htmlLang: 'pt-BR',
    intl: 'pt-BR',
    ogLocale: 'pt_BR',
    name: 'Português (Brasil)',
  },
  fr: { htmlLang: 'fr', intl: 'fr', ogLocale: 'fr_FR', name: 'Français' },
  ja: { htmlLang: 'ja', intl: 'ja', ogLocale: 'ja_JP', name: '日本語' },
}

export function isLocale(value: string | undefined | null): value is Locale {
  return (CONTENT_LOCALES as readonly string[]).includes(value ?? '')
}

/** Locale from a pathname like `/es/blog/x/`; English when unprefixed. */
export function localeFromPathname(pathname: string): UiLocale {
  const first = pathname.split('/')[1]
  return isLocale(first) ? first : 'en'
}

export function localeHrefPrefix(locale: UiLocale): string {
  return locale === 'en' ? '' : `/${locale}`
}

/** Post URL for a locale: `/blog/x/` or `/es/blog/x/`. */
export function localizedBlogHref(locale: UiLocale, slug: string): string {
  return `${localeHrefPrefix(locale)}/blog/${slug}/`
}

export function localizedBlogIndexHref(locale: UiLocale): string {
  return `${localeHrefPrefix(locale)}/blog/`
}

const en = {
  newer: 'Newer',
  older: 'Older',
  moreArticles: 'More articles',
  discussion: 'Discussion',
  keepReading: 'Keep reading',
  articleLabel: 'Article',
  min: 'min',
  markdown: 'Markdown',
  markdownTitle: 'View this article as Markdown',
  wip: 'This article is a work in progress and may change.',
  untranslated:
    'This post is not translated yet — you are reading the English original.',
  allWriting: 'All writing',
  postsNewestFirst: (n: number) => `${n} posts, newest first.`,
  blogTitle: 'Backend Engineering Blog - SayBackend',
  blogDescription:
    'Technical articles on backend development, DevOps, PostgreSQL, Docker, and system architecture from a senior engineer.',
  language: 'Language',
  home: 'Home',
  blogCrumb: 'Blog',
  collectionName: 'Backend Engineering Blog',
  by: 'by',
}

export type Strings = typeof en

export const STRINGS: Record<UiLocale, Strings> = {
  en,
  es: {
    newer: 'Más reciente',
    older: 'Anterior',
    moreArticles: 'Más artículos',
    discussion: 'Comentarios',
    keepReading: 'Sigue leyendo',
    articleLabel: 'Artículo',
    min: 'min',
    markdown: 'Markdown',
    markdownTitle: 'Ver este artículo como Markdown',
    wip: 'Este artículo está en desarrollo y puede cambiar.',
    untranslated:
      'Esta publicación aún no está traducida — lees el original en inglés.',
    allWriting: 'Todo lo escrito',
    postsNewestFirst: (n) =>
      `${n} publicaciones, de la más reciente a la más antigua.`,
    blogTitle: 'Blog de Ingeniería de Backend - SayBackend',
    blogDescription:
      'Artículos técnicos sobre desarrollo backend, DevOps, PostgreSQL, Docker y arquitectura de sistemas, escritos por un ingeniero senior.',
    language: 'Idioma',
    home: 'Inicio',
    blogCrumb: 'Blog',
    collectionName: 'Blog de Ingeniería de Backend',
    by: 'por',
  },
  'pt-br': {
    newer: 'Mais recente',
    older: 'Anterior',
    moreArticles: 'Mais artigos',
    discussion: 'Comentários',
    keepReading: 'Continue lendo',
    articleLabel: 'Artigo',
    min: 'min',
    markdown: 'Markdown',
    markdownTitle: 'Ver este artigo como Markdown',
    wip: 'Este artigo está em desenvolvimento e pode mudar.',
    untranslated:
      'Este post ainda não foi traduzido — você está lendo o original em inglês.',
    allWriting: 'Todos os textos',
    postsNewestFirst: (n) =>
      `${n} publicações, das mais recentes às mais antigas.`,
    blogTitle: 'Blog de Engenharia de Backend - SayBackend',
    blogDescription:
      'Artigos técnicos sobre desenvolvimento backend, DevOps, PostgreSQL, Docker e arquitetura de sistemas, escritos por um engenheiro sênior.',
    language: 'Idioma',
    home: 'Início',
    blogCrumb: 'Blog',
    collectionName: 'Blog de Engenharia de Backend',
    by: 'por',
  },
  fr: {
    newer: 'Plus récent',
    older: 'Plus ancien',
    moreArticles: 'Plus d’articles',
    discussion: 'Discussion',
    keepReading: 'Poursuivre la lecture',
    articleLabel: 'Article',
    min: 'min',
    markdown: 'Markdown',
    markdownTitle: 'Voir cet article en Markdown',
    wip: 'Cet article est en cours de rédaction et peut changer.',
    untranslated:
      'Cet article n’est pas encore traduit — vous lisez l’original en anglais.',
    allWriting: 'Tous les articles',
    postsNewestFirst: (n) => `${n} articles, du plus récent au plus ancien.`,
    blogTitle: 'Blog d’Ingénierie Backend - SayBackend',
    blogDescription:
      'Articles techniques sur le développement backend, DevOps, PostgreSQL, Docker et l’architecture système, par un ingénieur senior.',
    language: 'Langue',
    home: 'Accueil',
    blogCrumb: 'Blog',
    collectionName: 'Blog d’Ingénierie Backend',
    by: 'par',
  },
  ja: {
    newer: '新しい記事',
    older: '前の記事',
    moreArticles: '他の記事',
    discussion: 'ディスカッション',
    keepReading: '続きを読む',
    articleLabel: '記事',
    min: '分',
    markdown: 'Markdown',
    markdownTitle: 'この記事を Markdown で見る',
    wip: 'この記事は執筆中であり、内容が変わる可能性があります。',
    untranslated:
      'この記事はまだ翻訳されていません。英語の原文を表示しています。',
    allWriting: 'すべての記事',
    postsNewestFirst: (n) => `${n} 件の記事（新しい順）`,
    blogTitle: 'SayBackend バックエンドエンジニアリングブログ',
    blogDescription:
      'バックエンド開発、DevOps、PostgreSQL、Docker、システムアーキテクチャに関する技術記事。シニアエンジニアが執筆しています。',
    language: '言語',
    home: 'ホーム',
    blogCrumb: 'ブログ',
    collectionName: 'バックエンドエンジニアリングブログ',
    by: '著者',
  },
}
