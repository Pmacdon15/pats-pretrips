import { render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import ClientAnalytics from '@/components/analytics/client-analytics'

vi.mock('@vercel/analytics/next', () => ({
	Analytics: () => <span data-testid="analytics" />,
}))

describe('ClientAnalytics', () => {
	it('renders Vercel Analytics in the browser', () => {
		render(<ClientAnalytics />)
		expect(screen.getByTestId('analytics')).toBeInTheDocument()
	})

	it('renders nothing on the server, so prerendering never reads params', () => {
		expect(renderToStaticMarkup(<ClientAnalytics />)).toBe('')
	})
})
