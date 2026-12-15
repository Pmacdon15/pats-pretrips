import { ClerkProvider } from '@clerk/nextjs'
import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import { Toaster } from 'sonner'
import ClientAnalytics from '@/components/analytics/client-analytics'
import Footer from '@/components/footer/footer'
import Header from '@/components/header/header'
import Providers from '@/components/providers/Providers'
import ServiceWorkerRegister from '@/components/pwa/service-worker-register'
import { clerkAppearance } from '@/lib/clerk-appearance'
import {
	SITE_DESCRIPTION,
	SITE_KEYWORDS,
	SITE_NAME,
	SITE_URL,
} from '@/lib/site'

const geistSans = Geist({
	variable: '--font-geist-sans',
	subsets: ['latin'],
})

const geistMono = Geist_Mono({
	variable: '--font-geist-mono',
	subsets: ['latin'],
})

const HOME_TITLE = `${SITE_NAME} — Pre-Trip Inspection App for Truck Drivers`
const HOME_DESCRIPTION = `${SITE_DESCRIPTION} Free to start, built for truck drivers and fleets.`

/*
 * Site-wide defaults. No `alternates.canonical` here: every page inherits
 * what the root sets, so a root canonical would point every page at the
 * homepage. Each public page sets its own (src/lib/metadata.ts), and
 * signed-in pages are noindex instead.
 */
export const metadata: Metadata = {
	metadataBase: new URL(SITE_URL),
	title: {
		default: HOME_TITLE,
		template: `%s · ${SITE_NAME}`,
	},
	description: HOME_DESCRIPTION,
	applicationName: SITE_NAME,
	keywords: SITE_KEYWORDS,
	authors: [{ name: SITE_NAME, url: SITE_URL }],
	creator: SITE_NAME,
	publisher: SITE_NAME,
	category: 'business',
	robots: {
		index: true,
		follow: true,
		googleBot: {
			index: true,
			follow: true,
			'max-image-preview': 'large',
			'max-snippet': -1,
		},
	},
	appleWebApp: {
		capable: true,
		title: 'PreTrips',
		statusBarStyle: 'black-translucent',
	},
	formatDetection: { telephone: false },
	openGraph: {
		type: 'website',
		siteName: SITE_NAME,
		locale: 'en_CA',
		title: HOME_TITLE,
		description: HOME_DESCRIPTION,
		url: '/',
	},
	twitter: {
		card: 'summary_large_image',
		title: HOME_TITLE,
		description: HOME_DESCRIPTION,
	},
}

export const viewport: Viewport = {
	themeColor: [
		{ media: '(prefers-color-scheme: light)', color: '#f8fafc' },
		{ media: '(prefers-color-scheme: dark)', color: '#0b1020' },
	],
}

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	return (
		<html lang="en">
			<body
				className={`${geistSans.variable} ${geistMono.variable} flex min-h-screen flex-col font-sans antialiased`}
			>
				<ClerkProvider
					appearance={clerkAppearance}
					signInFallbackRedirectUrl="/pretrips"
					signInUrl="/sign-in"
					signUpFallbackRedirectUrl="/pretrips"
					signUpUrl="/sign-up"
				>
					<Providers>
						<Header />
						<main className="flex-grow">{children}</main>
						<Footer />
						<Toaster position="top-center" richColors />
					</Providers>
				</ClerkProvider>
				<ClientAnalytics />
				<ServiceWorkerRegister />
			</body>
		</html>
	)
}
