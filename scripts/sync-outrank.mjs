// Pulls published Outrank articles into a local JSON file so /guides can be
// prerendered. Runs before dev and build. The API key never leaves this script.
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { BlogClient } from 'outrank-next-js-blog'

// Local runs read .env; CI sets the variable directly.
try {
  process.loadEnvFile('.env')
} catch {
  // no .env file
}

const output = new URL('../src/data/outrank/articles.json', import.meta.url)
const apiKey = (
  process.env.OUTRANK_API_KEY ?? process.env.OUTRANK_BLOG_API_KEY
)?.trim()
const required = process.argv.includes('--required')
const committedSnapshot = existsSync(output)

async function write(articles) {
  await mkdir(new URL('./', output), { recursive: true })
  await writeFile(output, `${JSON.stringify(articles, null, 2)}\n`)
}

if (!apiKey) {
  // Cloudflare preview/PR builds do not get production env vars. Fall back
  // to the committed snapshot so they render /guides instead of failing.
  if (committedSnapshot) {
    console.log(
      '[outrank] OUTRANK_API_KEY not set; using the committed articles snapshot.',
    )
    process.exit(0)
  }
  if (required) {
    throw new Error(
      'OUTRANK_API_KEY is not set and no committed snapshot exists. Add the key to .env so the build does not ship an empty /guides.',
    )
  }
  console.warn('[outrank] OUTRANK_API_KEY not set; /guides will be empty.')
  await write([])
  process.exit(0)
}

const client = new BlogClient(apiKey)
const summaries = await client.getAllArticles()
const articles = []
for (const summary of summaries) {
  const article = await client.getArticle(summary.slug)
  if (article) articles.push(article)
}
articles.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))

await write(articles)
console.log(`[outrank] synced ${articles.length} article(s).`)
