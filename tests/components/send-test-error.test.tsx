import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sentry = vi.hoisted(() => ({ captureException: vi.fn() }))
vi.mock('@sentry/nextjs', () => sentry)

import SendTestError, {
	PIPELINE_TEST_MESSAGE,
} from '@/components/pipeline-test/send-test-error'

describe('SendTestError', () => {
	beforeEach(() => {
		sentry.captureException.mockClear()
		vi.spyOn(console, 'error').mockImplementation(() => {})
	})

	it('sends nothing until the button is pressed', () => {
		render(<SendTestError />)
		expect(screen.getByText('Nothing sent yet.')).toBeInTheDocument()
		expect(sentry.captureException).not.toHaveBeenCalled()
	})

	it('sends one test error to Sentry per click, each as its own issue', () => {
		render(<SendTestError />)
		const button = screen.getByRole('button', { name: 'Send test error' })

		fireEvent.click(button)
		expect(sentry.captureException).toHaveBeenCalledOnce()
		const [error, context] = sentry.captureException.mock.calls[0]
		expect(error.message).toMatch(
			new RegExp(
				`^${PIPELINE_TEST_MESSAGE.replace(/[()]/g, '\\$&')}: sent at `,
			),
		)
		expect(context.fingerprint[0]).toBe('pipeline-test')
		expect(context.tags).toEqual({ pipeline_test: 'true' })
		expect(console.error).toHaveBeenCalledWith(error)
		expect(
			screen.getByText(/^Test error sent to Sentry at/),
		).toBeInTheDocument()

		fireEvent.click(button)
		expect(sentry.captureException).toHaveBeenCalledTimes(2)
	})
})
