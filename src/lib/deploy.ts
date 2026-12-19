/**
 * Whether the app is served from a sub-path of a single origin, such as a GitHub
 * Pages project site (`user.github.io/cv-builder/`). Tool subdomains can't exist
 * there, so tools open in-page through the hash router, and the cross-origin
 * storage bridge stays off: every tool already shares one origin and its storage.
 *
 * `base` is Vite's `base` (set from `BASE_PATH` at build time); `/` means the site
 * owns its whole origin and subdomain routing applies as usual.
 */
export function servedFromSubPath(base: string = import.meta.env.BASE_URL): boolean {
  return base !== '/'
}
