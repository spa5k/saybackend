// A static preview of the post's live figures, without the dev server.
//
//   npx esbuild design/social/qwen4-metal-engine/preview-figures.tsx --bundle --platform=node \
//     --format=cjs --jsx=automatic --alias:@=./src --outfile=/tmp/preview-figures.cjs
//   node /tmp/preview-figures.cjs > design/social/qwen4-metal-engine/preview-figures.html
//
// Needs a build in dist/ for the stylesheet.
import { readdirSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'

import { PaperDefs } from '@/components/paper/PaperDefs'
import * as figures from '@/components/react/blog/qwen4/EngineFigures'

const root = process.cwd()
// ONLY=OneToken,SessionReload limits the page to those figures.
const only = process.env.ONLY?.split(',')
const css = readdirSync(`${root}/dist/client/assets`).find((name) =>
  /^styles-.*\.css$/.test(name),
)
const font = (family: string, pkg: string, file: string) =>
  `@font-face{font-family:'${family}';src:url('${root}/node_modules/@fontsource-variable/${pkg}/files/${file}');font-weight:200 800}`

const body = renderToStaticMarkup(
  <>
    <PaperDefs />
    <main style={{ maxWidth: 760, margin: '0 auto', padding: '32px 24px' }}>
      {Object.entries(figures)
        .filter(([name]) => !only || only.includes(name))
        .map(([name, Figure]) => (
          <section key={name}>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
              {`<${name} />`}
            </p>
            <Figure />
          </section>
        ))}
    </main>
  </>,
)

console.log(`<!doctype html><meta charset="utf-8" /><title>figures</title>
<link rel="stylesheet" href="${root}/dist/client/assets/${css}" />
<style>
${font('Instrument Sans Variable', 'instrument-sans', 'instrument-sans-latin-wght-normal.woff2')}
${font('Newsreader Variable', 'newsreader', 'newsreader-latin-wght-normal.woff2')}
${font('Caveat Variable', 'caveat', 'caveat-latin-wght-normal.woff2')}
${font('JetBrains Mono Variable', 'jetbrains-mono', 'jetbrains-mono-latin-wght-normal.woff2')}
</style>
<body>${body}</body>`)
