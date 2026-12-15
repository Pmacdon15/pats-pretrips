'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Shows a long list a page at a time: the next page appears when the end of
 * the list scrolls into view, or when `more` is called (a "Show more"
 * button, for browsers with no IntersectionObserver).
 */
export function useInfiniteList<T>(items: T[], pageSize: number) {
	const [count, setCount] = useState(pageSize)
	const sentinel = useRef<HTMLDivElement | null>(null)
	const hasMore = count < items.length
	const more = useCallback(() => setCount((c) => c + pageSize), [pageSize])

	useEffect(() => {
		const el = sentinel.current
		if (!el || !hasMore || typeof IntersectionObserver === 'undefined')
			return
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) more()
			},
			{ rootMargin: '200px' },
		)
		observer.observe(el)
		return () => observer.disconnect()
	}, [hasMore, more])

	return {
		visible: items.slice(0, count),
		hasMore,
		remaining: Math.max(0, items.length - count),
		more,
		sentinel,
	}
}
