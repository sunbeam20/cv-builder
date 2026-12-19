import { servedFromSubPath } from '../lib/deploy'
import { isDevHost, parseHost, toolUrl, hubUrl } from '../lib/host'
import { navigate, navigateToRoute } from './routes'
import { TOOL_BY_SLUG } from './tools'
import { useHubStore } from './hubStore'

const current = () => parseHost(window.location.hostname)

/**
 * Navigate to the hub landing page: in-page on the hub, dev hosts and sub-path
 * deploys; an absolute URL from a tool subdomain.
 */
export function goHome(): void {
  const { rootHost, isDev, tool } = current()
  if (isDev || !tool || servedFromSubPath()) {
    navigate('home')
    return
  }
  window.location.assign(hubUrl(rootHost))
}

/**
 * Open a tool by its slug: in-page on dev hosts and sub-path deploys (e.g. GitHub
 * Pages), where tool subdomains don't exist; its subdomain URL everywhere else.
 */
export function openTool(slug: string): void {
  const { rootHost, isDev } = current()
  const tool = TOOL_BY_SLUG.get(slug)
  if (tool) useHubStore.getState().recordRecent(slug)

  if (isDev || servedFromSubPath()) {
    if (tool?.route) navigateToRoute(tool.route)
    else navigate('app')
    return
  }
  window.location.assign(toolUrl(slug, rootHost))
}

export { isDevHost }