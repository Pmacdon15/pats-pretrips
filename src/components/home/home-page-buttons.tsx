'use client'
import { SignInButton, SignUpButton, useAuth } from '@clerk/nextjs'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const big = 'h-12 w-full px-6 text-base sm:w-auto'

/**
 * The same box in every state (two stacked h-12 buttons with a gap-3 on
 * phones, one row from sm up), so nothing below the hero moves when Clerk
 * loads: a smaller placeholder cost the page a 0.2 layout shift on mobile.
 */
const row =
	'flex min-h-[6.75rem] w-full flex-col gap-3 sm:min-h-12 sm:w-auto sm:flex-row'

const skeleton = 'h-12 w-full animate-pulse rounded-md bg-white/10'

/** Sign up or sign in, or a link to the trips, from Clerk's client session. */
export default function HomePageButtons() {
	const { isLoaded, isSignedIn } = useAuth()

	if (!isLoaded)
		return (
			<div aria-hidden className={row}>
				<div className={cn(skeleton, 'sm:w-[12.5rem]')} />
				<div className={cn(skeleton, 'sm:w-[6.25rem]')} />
			</div>
		)

	if (isSignedIn)
		return (
			<div className={row}>
				<Link className={cn(buttonVariants(), big)} href="/pretrips">
					Go to my trips
					<ArrowRight />
				</Link>
			</div>
		)

	return (
		<div className={row}>
			<SignUpButton forceRedirectUrl="/pretrips">
				<button className={cn(buttonVariants(), big)} type="button">
					Create free account
					<ArrowRight />
				</button>
			</SignUpButton>
			<SignInButton forceRedirectUrl="/pretrips">
				<button
					className={cn(
						buttonVariants({ variant: 'outline' }),
						big,
						'border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white dark:bg-white/10',
					)}
					type="button"
				>
					Sign in
				</button>
			</SignInButton>
		</div>
	)
}
