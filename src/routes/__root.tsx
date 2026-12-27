import {
  HeadContent,
  Scripts,
  createRootRoute,
  useRouterState,
} from '@tanstack/react-router'

import { NotFoundPage } from '@/components/NotFoundPage'
import { SiteShell } from '@/components/SiteShell'
import { LOCALE_META, localeFromPathname } from '@/lib/i18n'
import { NOT_FOUND_META, SITE } from '@/lib/site'
import sansFont from '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2?url'
import serifFont from '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2?url'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
    ],
    links: [
      {
        rel: 'preload',
        href: sansFont,
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'preload',
        href: serifFont,
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.ico', sizes: 'any' },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      {
        rel: 'icon',
        type: 'image/png',
        sizes: '96x96',
        href: '/favicon-96x96.png',
      },
      {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/apple-touch-icon.png',
      },
      { rel: 'manifest', href: '/site.webmanifest' },
    ],
    scripts: [
      {
        children: `(()=>{try{const saved=localStorage.getItem("saybackend-theme")||localStorage.getItem("theme");const followsSystem=!saved||saved==="auto";const dark=saved==="dark"||(followsSystem&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",dark)}catch{}})();`,
      },
      {
        children: `(()=>{window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag("js",new Date());gtag("config","G-5XS7E70997");let loaded=false;const events=["pointerdown","keydown","touchstart","scroll"];const cleanup=()=>events.forEach(event=>removeEventListener(event,load));const load=()=>{if(loaded)return;loaded=true;cleanup();const script=document.createElement("script");script.async=true;script.src="https://www.googletagmanager.com/gtag/js?id=G-5XS7E70997";document.head.append(script)};events.forEach(event=>addEventListener(event,load,{once:true,passive:true}));const schedule=()=>setTimeout(load,15000);if(document.readyState==="complete")schedule();else addEventListener("load",schedule,{once:true})})();`,
      },
    ],
  }),
  notFoundComponent: NotFound,
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const lang = LOCALE_META[localeFromPathname(pathname)].htmlLang
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <SiteShell>{children}</SiteShell>
        <Scripts />
      </body>
    </html>
  )
}

function NotFound() {
  return (
    <>
      <title>{`${NOT_FOUND_META.title} | ${SITE.title}`}</title>
      <meta name="description" content={NOT_FOUND_META.description} />
      <meta name="robots" content="noindex,follow" />
      <NotFoundPage />
    </>
  )
}
