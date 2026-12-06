import { act, fireEvent, render, screen } from '@testing-library/react'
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

	async function renderWith(allowed: boolean) {
		await act(async () => {
			render(<SendTestError allowedPromise={Promise.resolve(allowed)} />)
		})
	}

	it('tells people not on the list that they cannot send', async () => {
		await renderWith(false)
		expect(
			screen.getByText(/isn.t on the list of testers/),
		).toBeInTheDocument()
		expect(screen.queryByRole('button')).not.toBeInTheDocument()
	})

	it('sends nothing until the button is pressed', async () => {
		await renderWith(true)
		expect(screen.getByText('Nothing sent yet.')).toBeInTheDocument()
		expect(sentry.captureException).not.toHaveBeenCalled()
	})

	it('sends one test error to Sentry per click, each as its own issue', async () => {
		await renderWith(true)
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
