import { afterEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ getDriverEmail: vi.fn() }))
vi.mock('@/lib/auth', () => auth)

import {
	canDriverSendPipelineTest,
	canSendPipelineTest,
	pipelineTestEmails,
} from '@/lib/pipeline-test'

describe('pipeline test allowlist', () => {
	afterEach(() => {
		vi.unstubAllEnvs()
	})

	it('reads comma-separated emails, trimmed and lowercased', () => {
		expect(pipelineTestEmails(' A@x.com, ,b@Y.ca ')).toEqual([
			'a@x.com',
			'b@y.ca',
		])
		expect(pipelineTestEmails('')).toEqual([])
	})

	it('lets nobody in when PIPELINE_TEST_EMAILS is unset', () => {
		vi.stubEnv('PIPELINE_TEST_EMAILS', undefined)
		expect(pipelineTestEmails()).toEqual([])
		expect(canSendPipelineTest('a@x.com')).toBe(false)
	})

	it('allows listed emails only, ignoring case', () => {
		vi.stubEnv('PIPELINE_TEST_EMAILS', 'a@x.com,b@y.ca')
		expect(canSendPipelineTest('A@X.com')).toBe(true)
		expect(canSendPipelineTest('c@z.com')).toBe(false)
		expect(canSendPipelineTest(null)).toBe(false)
	})

	it("checks the signed-in driver's email", async () => {
		vi.stubEnv('PIPELINE_TEST_EMAILS', 'a@x.com')
		auth.getDriverEmail.mockResolvedValueOnce('a@x.com')
		await expect(canDriverSendPipelineTest()).resolves.toBe(true)
		auth.getDriverEmail.mockResolvedValueOnce(null)
		await expect(canDriverSendPipelineTest()).resolves.toBe(false)
	})
})
