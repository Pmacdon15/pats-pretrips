import { PDFDocument } from 'pdf-lib'
import sharp from 'sharp'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { trip } from '../helpers/fixtures'

const mocks = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock('@aws-sdk/client-sesv2', () => ({
	SESv2Client: class {
		send = mocks.send
	},
	SendEmailCommand: class {
		constructor(public input: unknown) {}
	},
}))

import { buildTripPdf, photoCaption } from '@/lib/email/pdf'
import {
	photoCid,
	sendTripEmail,
	tripEmailContent,
} from '@/lib/email/trip-email'

const driver = { name: 'Pat Mac', email: 'pat@x.com' }

let jpeg: Buffer
const photo = (id: number, defect: string | null = 'Tires') => ({
	id,
	defect,
	bytes: jpeg,
})

const imageCount = (pdf: Uint8Array) =>
	Buffer.from(pdf)
		.toString('latin1')
		.match(/\/Subtype\s*\/Image/g)?.length ?? 0

beforeEach(async () => {
	jpeg ??= await sharp({
		create: { width: 64, height: 48, channels: 3, background: '#c33' },
	})
		.jpeg()
		.toBuffer()
	mocks.send.mockResolvedValue({ MessageId: 'msg-1' })
	vi.stubEnv('SES_FROM_EMAIL', 'PreTrips <t@x.com>')
})

describe('defect photos in the PDF', () => {
	it('shows each readable photo, two to a row', async () => {
		const without = await buildTripPdf(trip(), driver, 'UTC')
		expect(imageCount(without)).toBe(0)
		const bytes = await buildTripPdf(trip(), driver, 'UTC', [], null, [
			photo(1),
			photo(2, null),
			{ id: 3, defect: 'Horn', bytes: Buffer.from('not a jpeg') },
		])
		expect(imageCount(bytes)).toBe(2)
		await expect(PDFDocument.load(bytes)).resolves.toBeTruthy()
	})

	it('flows onto more pages when there are many', async () => {
		const bytes = await buildTripPdf(
			trip(),
			driver,
			'UTC',
			[],
			null,
			Array.from({ length: 8 }, (_, i) => photo(i + 1)),
		)
		const doc = await PDFDocument.load(bytes)
		expect(doc.getPageCount()).toBeGreaterThan(1)
	})

	it('captions photos with their defect', () => {
		expect(photoCaption({ defect: 'Tires' }, 1)).toBe('Photo 1 - Tires')
		expect(photoCaption({ defect: null }, 2)).toBe('Photo 2')
	})
})

describe('defect photos in the email', () => {
	it('shows inline photos, escaped, and says where they are', () => {
		const content = tripEmailContent(
			trip(),
			driver,
			'UTC',
			[],
			false,
			[photo(5, '<b>Tires</b>')],
			1,
		)
		expect(content.html).toContain(`src="cid:${photoCid({ id: 5 })}"`)
		expect(content.html).toContain('&lt;b&gt;Tires&lt;/b&gt;')
		expect(content.text).toContain(
			'1 defect photo, shown below and in the PDF.',
		)
	})

	it('only mentions photos that are in the PDF alone', () => {
		const content = tripEmailContent(
			trip(),
			driver,
			'UTC',
			[],
			false,
			[],
			3,
		)
		expect(content.html).not.toContain('cid:')
		expect(content.text).toContain('3 defect photos, in the PDF.')
		expect(tripEmailContent(trip(), driver, 'UTC').text).not.toContain(
			'defect photo',
		)
	})

	const raw = () => {
		const command = mocks.send.mock.lastCall?.[0] as {
			input: { Content: { Raw: { Data: Buffer } } }
		}
		return command.input.Content.Raw.Data.toString()
	}

	it.each([
		['both', true, 1],
		['pdf', false, 1],
		['email', true, 0],
		['none', false, 0],
	] as const)('with %s: inline %s, %d in the PDF', async (place, inline, inPdf) => {
		await sendTripEmail(
			trip(),
			driver,
			['a@x.com'],
			'UTC',
			[],
			null,
			[photo(5)],
			place,
		)
		const message = raw()
		expect(message.includes(`Content-ID: <${photoCid({ id: 5 })}>`)).toBe(
			inline,
		)
		const pdf = message.match(
			/filename="pretrip-[^"]+\.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/,
		)
		expect(pdf).not.toBeNull()
		const bytes = Buffer.from(pdf?.[1].replace(/\r\n/g, '') ?? '', 'base64')
		expect(imageCount(bytes)).toBe(inPdf)
	})
})
