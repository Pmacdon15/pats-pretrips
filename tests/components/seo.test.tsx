import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HOME_FAQS, HomeFaq } from '@/components/home/faq'
import { JsonLd } from '@/components/seo/json-ld'

describe('JsonLd', () => {
	it('renders escaped JSON-LD in a script tag', () => {
		const { container } = render(<JsonLd data={{ name: 'a</script>b' }} />)
		const script = container.querySelector(
			'script[type="application/ld+json"]',
		)
		expect(script?.innerHTML).toBe('{"name":"a\\u003c/script>b"}')
		expect(JSON.parse(script?.textContent ?? '')).toEqual({
			name: 'a</script>b',
		})
	})
})

describe('HomeFaq', () => {
	it('shows every FAQ question and answer', () => {
		render(<HomeFaq />)
		const section = screen.getByRole('region', {
			name: 'Frequently asked questions',
		})
		for (const faq of HOME_FAQS) {
			expect(within(section).getByText(faq.question)).toBeInTheDocument()
			expect(within(section).getByText(faq.answer)).toBeInTheDocument()
		}
	})
})
