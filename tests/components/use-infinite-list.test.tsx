import { act, render, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useInfiniteList } from '@/components/repairs/use-infinite-list'

/** A stand-in IntersectionObserver whose entries the test fires by hand. */
function fakeObserver() {
	const observers: {
		fire: (isIntersecting: boolean) => void
		observe: ReturnType<typeof vi.fn>
		disconnect: ReturnType<typeof vi.fn>
	}[] = []
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			observe = vi.fn()
			disconnect = vi.fn()
			constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
				observers.push({
					fire: (isIntersecting) => cb([{ isIntersecting }]),
					observe: this.observe,
					disconnect: this.disconnect,
				})
			}
		},
	)
	return observers
}

function List({ items }: { items: number[] }) {
	const list = useInfiniteList(items, 2)
	return (
		<div>
			{list.visible.map((n) => (
				<p key={n}>item {n}</p>
			))}
			{list.hasMore && <div ref={list.sentinel}>end</div>}
		</div>
	)
}

afterEach(() => vi.unstubAllGlobals())

describe('useInfiniteList', () => {
	it('shows the next page when the end of the list scrolls into view', () => {
		const observers = fakeObserver()
		const { unmount } = render(<List items={[1, 2, 3, 4, 5]} />)
		expect(screen.getAllByText(/^item/)).toHaveLength(2)
		const first = observers.at(-1)
		expect(first?.observe).toHaveBeenCalled()

		act(() => first?.fire(false))
		expect(screen.getAllByText(/^item/)).toHaveLength(2)

		act(() => first?.fire(true))
		expect(screen.getAllByText(/^item/)).toHaveLength(4)
		expect(first?.disconnect).not.toHaveBeenCalled()

		act(() => first?.fire(true))
		expect(screen.getAllByText(/^item/)).toHaveLength(5)
		expect(screen.queryByText('end')).not.toBeInTheDocument()
		expect(first?.disconnect).toHaveBeenCalled()
		unmount()
	})

	it('waits for a click when the list has no end to watch', () => {
		const observers = fakeObserver()
		const { result } = renderHook(() => useInfiniteList([1, 2, 3], 2))
		expect(observers).toHaveLength(0)
		expect(result.current.remaining).toBe(1)
		act(() => result.current.more())
		expect(result.current.visible).toEqual([1, 2, 3])
		expect(result.current.remaining).toBe(0)
	})
})
