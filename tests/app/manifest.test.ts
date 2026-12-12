import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import manifest from '@/app/manifest'

describe('manifest', () => {
	it('describes an installable standalone app', () => {
		const m = manifest()
		expect(m).toMatchObject({
			name: "Pat's PreTrips",
			short_name: 'PreTrips',
			start_url: '/pretrips',
			display: 'standalone',
		})
	})

	it('ships 192px, 512px and maskable icons', () => {
		const icons = manifest().icons ?? []
		expect(icons.map((i) => i.sizes)).toEqual(
			expect.arrayContaining(['192x192', '512x512']),
		)
		expect(icons.some((i) => i.purpose === 'maskable')).toBe(true)
	})

	it('ships /favicon.ico as a classic multi-size .ico', () => {
		// The Vercel dashboard and search engines fetch /favicon.ico directly,
		// and some favicon readers only decode classic bitmap entries, not
		// PNG-compressed ones, so every entry must be a BITMAPINFOHEADER.
		const file = readFileSync(join(process.cwd(), 'src/app/favicon.ico'))
		expect(file.readUInt16LE(0)).toBe(0)
		expect(file.readUInt16LE(2)).toBe(1)
		const entries = Array.from(
			{ length: file.readUInt16LE(4) },
			(_, i) => ({
				size: file.readUInt8(6 + 16 * i),
				offset: file.readUInt32LE(6 + 16 * i + 12),
			}),
		)
		expect(entries.map((e) => e.size)).toEqual(
			expect.arrayContaining([16, 32, 48]),
		)
		for (const { offset } of entries) {
			expect(file.readUInt32LE(offset)).toBe(40)
		}
	})
})
