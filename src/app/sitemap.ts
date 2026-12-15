import type { MetadataRoute } from 'next'
import { PUBLIC_ROUTES, SITE_URL } from '@/lib/site'

/**
 * /sitemap.xml: the public pages from PUBLIC_ROUTES. No lastModified: these
 * pages don't track when they last changed, and a build date on every URL
 * would only tell crawlers that everything changed on each deploy.
 */
export default function sitemap(): MetadataRoute.Sitemap {
	return PUBLIC_ROUTES.map(({ path, priority, changeFrequency }) => ({
		url: path === '/' ? SITE_URL : `${SITE_URL}${path}`,
		changeFrequency,
		priority,
	}))
}
