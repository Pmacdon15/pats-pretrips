import { getDriverEmail } from '@/lib/auth'

/*
 * Who may send test errors from /pipeline-test (issue #100). The list is the
 * PIPELINE_TEST_EMAILS environment variable: emails separated by commas,
 * matched without regard to case. Unset or empty lets nobody in. Only the
 * yes/no answer leaves the server, never the list.
 */

export function pipelineTestEmails(
	value = process.env.PIPELINE_TEST_EMAILS,
): string[] {
	return (value ?? '')
		.split(',')
		.map((email) => email.trim().toLowerCase())
		.filter(Boolean)
}

export function canSendPipelineTest(email: string | null): boolean {
	if (!email) return false
	return pipelineTestEmails().includes(email.trim().toLowerCase())
}

export async function canDriverSendPipelineTest(): Promise<boolean> {
	return canSendPipelineTest(await getDriverEmail())
}
