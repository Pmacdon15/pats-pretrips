'use client'
import * as Sentry from '@sentry/nextjs'
import { useEffect } from 'react'

/**
 * TEST ONLY (issue #100): reports a fake error once per browser session when
 * the home page opens, to check the Sentry → Linear → GitHub → Claude
 * auto-fix pipeline end to end. The fix is to delete this component and its
 * use on the home page.
 */
export const PIPELINE_TEST_MESSAGE =
	'Pipeline test (issue #100): remove PipelineTest from the home page'

const SEEN_KEY = 'pipeline-test-reported'

export default function PipelineTest() {
	useEffect(() => {
		if (sessionStorage.getItem(SEEN_KEY)) return
		sessionStorage.setItem(SEEN_KEY, '1')
		const error = new Error(PIPELINE_TEST_MESSAGE)
		console.error(error)
		Sentry.captureException(error)
	}, [])
	return null
}
