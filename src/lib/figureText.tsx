import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

import type { Locale } from './i18n'

/**
 * Text inside figures. The components keep their text in English and look it
 * up here, with the English text as the key. The translations of one post are
 * in `figures.<locale>.json` next to its `index.<locale>.mdx`; the words that
 * many posts share are in `figureText/<locale>.json`. A text without a
 * translation stays in English.
 */
type FigureText = Record<string, string>
type Values = Record<string, string | number>
type TextModule = { default: FigureText }

const sharedText: Record<Locale, () => Promise<TextModule>> = {
  es: () => import('./figureText/es.json'),
  'pt-br': () => import('./figureText/pt-br.json'),
  fr: () => import('./figureText/fr.json'),
  ja: () => import('./figureText/ja.json'),
}

const postText: Partial<Record<string, () => Promise<TextModule>>> =
  import.meta.glob<TextModule>('../content/blog/*/figures.*.json')

export async function loadFigureText(
  postId: string,
  locale: Locale,
): Promise<FigureText> {
  const [shared, post] = await Promise.all([
    sharedText[locale](),
    postText[`../content/blog/${postId}/figures.${locale}.json`]?.(),
  ])
  return { ...shared.default, ...post?.default }
}

const FigureTextContext = createContext<FigureText>({})

export function FigureTextProvider({
  text,
  children,
}: {
  text: FigureText
  children: ReactNode
}) {
  return <FigureTextContext value={text}>{children}</FigureTextContext>
}

/**
 * The lookup for the current post: `t('running now')`. A `{name}` in the text
 * is replaced from `values`. Content that is not a string comes back as it is.
 */
export function useFigureText() {
  const text = useContext(FigureTextContext)
  function t(english: string, values?: Values): string
  function t(content: ReactNode): ReactNode
  function t(content: ReactNode, values: Values = {}): ReactNode {
    if (typeof content !== 'string') return content
    return (text[content] ?? content).replace(/\{(\w+)\}/g, (match, name) =>
      name in values ? String(values[name]) : match,
    )
  }
  return t
}

/** Shows `code` and **bold** in a text. */
export function richText(text: string): Array<ReactNode> {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((part, index) => {
    if (part.startsWith('`'))
      return <code key={index}>{part.slice(1, -1)}</code>
    if (part.startsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    return part
  })
}

/** The width of a text in Latin characters. A Japanese character is wider. */
export function textUnits(text: string) {
  return Array.from(text).reduce(
    (sum, character) => sum + (character > '\u2e7f' ? 1.75 : 1),
    0,
  )
}
