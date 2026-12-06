import type { Metadata } from 'next'
import { Suspense } from 'react'
import SendTestError from '@/components/pipeline-test/send-test-error'
import { canDriverSendPipelineTest } from '@/lib/pipeline-test'

/*
 * Tester page for the auto-fix pipeline (issue #100): signed-in users can
 * send a fake error to Sentry from here, if their email is in
 * PIPELINE_TEST_EMAILS (src/lib/pipeline-test.ts). Behind Clerk
 * (src/proxy.ts) and out of search and the sitemap.
 */

export const metadata: Metadata = {
	title: 'Pipeline test',
	robots: { index: false, follow: false },
}

export default function PipelineTestPage() {
	const allowedPromise = canDriverSendPipelineTest()
	return (
		<div className="mx-auto w-full max-w-3xl px-4 py-8">
			<h1 className="font-bold text-2xl">Pipeline test</h1>
			<p className="mt-2 text-muted-foreground">
				Sends a fake error to Sentry, so you can follow it to Linear, a
				GitHub issue and a Claude pull request.
			</p>
			<Suspense
				fallback={
					<p className="mt-6 text-muted-foreground text-sm">
						Checking your account…
					</p>
				}
			>
				<SendTestError allowedPromise={allowedPromise} />
			</Suspense>
		</div>
	)
}
