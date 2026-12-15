import type { MetadataRoute } from 'next'
import { PRIVATE_PATHS, SITE_URL } from '@/lib/site'

/** /robots.txt: crawl the public pages, skip the signed-in app and APIs. */
export default function robots(): MetadataRoute.Robots {
	return {
		rules: [{ userAgent: '*', allow: '/', disallow: [...PRIVATE_PATHS] }],
		sitemap: `${SITE_URL}/sitemap.xml`,
	}
}
