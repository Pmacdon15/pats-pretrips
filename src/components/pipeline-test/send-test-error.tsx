'use client'
import * as Sentry from '@sentry/nextjs'
import { use, useState } from 'react'
import { Button } from '@/components/ui/button'

/**
 * Sends a fake error to Sentry on demand, to check the Sentry → Linear →
 * GitHub → Claude auto-fix pipeline end to end (issue #100). Each click
 * sends one error, with the time in the message so Sentry opens a new issue
 * instead of grouping it with the last test.
 */
export const PIPELINE_TEST_MESSAGE = 'Pipeline test (issue #100)'

export default function SendTestError({
	allowedPromise,
}: {
	allowedPromise: Promise<boolean>
}) {
	const allowed = use(allowedPromise)
	const [sentAt, setSentAt] = useState<string | null>(null)

	if (!allowed) {
		return (
			<p className="mt-6 text-muted-foreground text-sm">
				Your account isn&apos;t on the list of testers for this page.
			</p>
		)
	}

	function send() {
		const now = new Date().toISOString()
		const error = new Error(`${PIPELINE_TEST_MESSAGE}: sent at ${now}`)
		console.error(error)
		Sentry.captureException(error, {
			fingerprint: ['pipeline-test', now],
			tags: { pipeline_test: 'true' },
		})
		setSentAt(now)
	}

	return (
		<div className="mt-6 flex flex-col items-start gap-3">
			<Button onClick={send} variant="destructive">
				Send test error
			</Button>
			<p aria-live="polite" className="text-muted-foreground text-sm">
				{sentAt
					? `Test error sent to Sentry at ${sentAt}.`
					: 'Nothing sent yet.'}
			</p>
		</div>
	)
}
