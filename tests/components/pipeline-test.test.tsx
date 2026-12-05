import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sentry = vi.hoisted(() => ({ captureException: vi.fn() }))
vi.mock('@sentry/nextjs', () => sentry)

import PipelineTest, {
	PIPELINE_TEST_MESSAGE,
} from '@/components/home/pipeline-test'

describe('PipelineTest', () => {
	beforeEach(() => {
		sessionStorage.clear()
		sentry.captureException.mockClear()
		vi.spyOn(console, 'error').mockImplementation(() => {})
	})

	it('reports the test error to Sentry once per browser session', () => {
		const { container, unmount } = render(<PipelineTest />)
		expect(container).toBeEmptyDOMElement()
		expect(sentry.captureException).toHaveBeenCalledOnce()
		expect(sentry.captureException.mock.calls[0][0].message).toBe(
			PIPELINE_TEST_MESSAGE,
		)
		expect(console.error).toHaveBeenCalledOnce()
		unmount()

		render(<PipelineTest />)
		expect(sentry.captureException).toHaveBeenCalledOnce()
	})
})
