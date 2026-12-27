import { GithubLogo } from '@phosphor-icons/react'

import { useFigureText } from '@/lib/figureText'

export default function GitHubRepoCard({
  repo,
  title,
  description,
  showReleases = true,
}: {
  repo: string
  title?: string
  description?: string
  showReleases?: boolean
}) {
  const t = useFigureText()
  const repoUrl = `https://github.com/${repo}`
  return (
    <aside className="repo-card" aria-label={t('GitHub repository')}>
      <GithubLogo size={22} aria-hidden />
      <div>
        <span className="eyebrow">{t('Open source')}</span>
        <div className="repo-card__title">{title ?? repo}</div>
        {description ? <p>{description}</p> : null}
        <div className="repo-actions">
          <a href={repoUrl} target="_blank" rel="noreferrer">
            {t('View repository')}
          </a>
          {showReleases ? (
            <a href={`${repoUrl}/releases`} target="_blank" rel="noreferrer">
              {t('Releases')}
            </a>
          ) : null}
        </div>
      </div>
    </aside>
  )
}
