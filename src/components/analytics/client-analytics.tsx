'use client'
import { Analytics } from '@vercel/analytics/next'
import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}

/**
 * Vercel Analytics, rendered only in the browser.
 *
 * Analytics reads the route's params with useParams(). On a route with
 * params (/pretrip/[tripId], the Clerk catch-alls), Next prerenders a shell
 * without them and logs "useParams() in a Client Component outside of
 * <Suspense>" at build, even inside a Suspense boundary. Analytics renders
 * nothing on the server anyway, so skipping it there changes nothing for
 * visitors.
 */
export default function ClientAnalytics() {
	const isClient = useSyncExternalStore(
		subscribe,
		() => true,
		() => false,
	)
	return isClient ? <Analytics /> : null
}
