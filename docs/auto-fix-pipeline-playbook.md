# Playbook: Sentry → Linear → GitHub → Claude auto-fix pipeline

How to add the auto-fix pipeline to another site. It was first built for
pats-pretrips (issue #100). This version includes every problem that came up
the first time, and its fix.

**What you get:** an error on the live site → **Sentry** catches it → Sentry
creates a **Linear** issue with the `claude` label → Linear copies it to a
**GitHub issue** → a **GitHub Action** runs Claude Code → Claude opens **one
draft PR** with the fix → **you** review and merge. Merging closes the GitHub
issue, and Linear moves the ticket to Done. Nothing merges by itself.

**Time:** about 45 minutes per site. Most of it is clicking through
dashboards.

> **Fastest way:** open Claude Code in the new repo, connect the Sentry,
> Linear and Vercel connectors, and say:
> *"Set up the Sentry → Linear → GitHub → Claude auto-fix pipeline from this
> playbook"*, then paste this file. Claude can create the Sentry project,
> alert, Linear label and Vercel variables itself. You do the steps marked
> **(you)**.

---

## 0. What you need once (shared by every site)

| Thing | Where | Notes |
| --- | --- | --- |
| Sentry org | sentry.io | Existing org slug: `landscapefriend` (display name "PatMac"). Renaming the org doesn't change the slug, and the code uses the slug. |
| Linear workspace | linear.app | Existing workspace: `patrick-macdonald`. |
| Sentry ↔ Linear integration | Sentry → Settings → Integrations → Linear | Install once per Sentry org. |
| Claude GitHub App | github.com/apps/claude | Install it on each new repo (Configure → add the repo). |
| Claude subscription token | `claude setup-token` on your computer | One token works for every repo. Save it as a secret in each one (step 6). |

---

## 1. Sentry project

1. Sentry → **Projects** → **Create Project** → platform **Next.js** → name it
   after the repo (e.g. `my-site`).
   - A **403** means members can't create projects. Turn on
     **Settings → Organization → "Let Members Create Projects"**.
2. Copy the **DSN** (Project → Settings → Client Keys). It's public and safe
   to put in env vars.
3. **(you)** Create an org auth token: **Settings → Developer Settings →
   Organization Tokens → Create New Token**. Name it `vercel-<site>`. It
   starts with `sntrys_` and is shown only once. Never paste it into chat or
   code.

---

## 2. Add the Sentry SDK (Next.js)

```bash
bun add @sentry/nextjs
# Only if the build runs under Bun (`bun --bun next build`): Sentry's "bun"
# export condition needs this, or the Vercel build fails with
# "Cannot find module '@sentry/bun'".
bun add @sentry/bun
```

Use the same version for both packages.

**`src/lib/sentry.ts`** (shared options; errors only, no personal data, off
unless a DSN is set):

```ts
export const SENTRY_TUNNEL = { path: '/monitoring' }

export function sentryOptions({ dsn, environment }: { dsn: string | undefined; environment: string | undefined }) {
	return {
		dsn,
		enabled: Boolean(dsn),
		environment: environment || 'development',
		tracesSampleRate: 0,
		sendDefaultPii: false,
	}
}
```

**`src/instrumentation.ts`** (server):

```ts
import * as Sentry from '@sentry/nextjs'
import { SENTRY_TUNNEL, sentryOptions } from './lib/sentry'

export function register() {
	const options = sentryOptions({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, environment: process.env.VERCEL_ENV })
	// The Node.js server answers the browser's tunnel; the edge SDK can't.
	Sentry.init(
		process.env.NEXT_RUNTIME === 'nodejs'
			? { ...options, integrations: [Sentry.serveTunnelIntegration(SENTRY_TUNNEL)] }
			: options,
	)
}

export const onRequestError = Sentry.captureRequestError
```

**`src/instrumentation-client.ts`** (browser):

```ts
import * as Sentry from '@sentry/nextjs'
import { SENTRY_TUNNEL, sentryOptions } from './lib/sentry'

Sentry.init({
	...sentryOptions({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, environment: process.env.NEXT_PUBLIC_VERCEL_ENV }),
	tunnel: SENTRY_TUNNEL,
})

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
```

**`src/app/global-error.tsx`**: a client component that calls
`Sentry.captureException(error)` in a `useEffect`, and renders a "Something
went wrong" page with a "Try again" button that calls `reset()`.

**`next.config.ts`**:

```ts
import { withSentryConfig } from '@sentry/nextjs/config' // v11+: NOT '@sentry/nextjs'

const nextConfig = {
	// ...
	experimental: {
		// Vercel restores Turbopack's disk cache between builds, and a reused
		// cache has made the build run instrumentation.ts through PostCSS
		// ("CssSyntaxError: Unknown word SENTRY_TUNNEL").
		turbopackFileSystemCacheForBuild: false,
	},
}

export default withSentryConfig(nextConfig, {
	org: '<sentry-org-slug>',
	project: '<sentry-project-slug>',
	authToken: process.env.SENTRY_AUTH_TOKEN,
	sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
	silent: !process.env.CI,
	telemetry: false,
})
```

**Middleware / auth:** make `/monitoring` a **public** route. With Clerk, add
`'/monitoring(.*)'` to the public route matcher. Otherwise browser errors
can't reach the tunnel.

**Tests:** if the repo enforces 100% coverage, mock `@sentry/nextjs` in tests
and cover the Node.js, edge and browser branches and `global-error`.

---

## 3. Vercel variables

Project → **Settings → Environment Variables**:

| Key | Value | Environments |
| --- | --- | --- |
| `NEXT_PUBLIC_SENTRY_DSN` | the DSN from step 1 | Production, Preview |
| `SENTRY_AUTH_TOKEN` **(you)** | the `sntrys_` token, marked **Sensitive** | Production, Preview |

- Check that **"Automatically expose System Environment Variables"** is on.
  Sentry gets the `production`/`preview` tag from `VERCEL_ENV`.
- **Redeploy** production afterwards. The build log should say *"Successfully
  uploaded source maps to Sentry"*.

---

## 4. Linear

1. Use (or create) a team for the site, and note its key (e.g. `PAT`).
2. Create a workspace label **`claude`**, all lowercase.
3. **(you)** **Settings → Integrations → GitHub**. Install the Linear GitHub
   App on the repo. Then, under **GitHub Issues**, connect the repo to the
   team with **bidirectional** sync.
4. **(you)** For the team, under the PR automations, set PR open → In Review
   and PR merge → Done.

Linear's sync acts on GitHub as the **`linear-code`** bot (not `linear`). The
workflow below already allows it.

---

## 5. Sentry alert (creates the Linear issue)

Sentry → **Alerts → Create Alert → Issues**:

- **Project:** the new project
- **WHEN:** *A new issue is created* (`first_seen_event`). This fires once
  per new kind of error.
- **IF:** *The event's `environment` attribute equals `production`* **and**
  *issue category is Error*.
  - Use the attribute filter, not the Environment dropdown. Sentry rejects
    `production` in the dropdown until the project has seen an event from
    that environment.
- **THEN:** *Create a Linear issue*, with Team = the site's team and Label =
  `claude`.
- **Action interval:** 1 day.
- **Name:** `New production error → Linear (Claude auto-fix)`.

To pause the pipeline, **Disable** this rule. Errors still collect in Sentry.

---

## 6. GitHub

1. **Labels:** create the label `claude`.
2. **(you)** Install the **Claude GitHub App** on the repo:
   github.com/apps/claude → Configure → add the repo. Its PRs trigger your
   normal CI.
3. **(you)** **Settings → Secrets and variables → Actions → New repository
   secret**: name it `CLAUDE_CODE_OAUTH_TOKEN`, with the `sk-ant-oat…` token
   from `claude setup-token`. This uses your Claude subscription, not an API
   key.
4. **(you)** **Settings → Actions → General → Workflow permissions**: tick
   **"Allow GitHub Actions to create and approve pull requests"**, then
   **Save**.
5. If `main` requires **signed commits**, nothing extra is needed: the
   workflow below commits through GitHub's API, which signs the commits.
6. Add **`.github/workflows/claude.yml`**. Copy it from pats-pretrips and
   change:
   - the install, lint, typecheck and test commands in the prompt
     (`bun run lint`, etc.) to the new repo's;
   - `bun-version-file` / setup steps if the repo doesn't use Bun.

   Keep these parts. Each one fixed a real failure:

   ```yaml
   - if: github.event_name == 'issues'
     uses: anthropics/claude-code-action@55f40d5a5f8e26ab89392273c9ba4aa91db07a19 # v1.0.295
     env:
       CLAUDE_BRANCH: claude/issue-${{ github.event.issue.number }}   # signed commits go here, not main
     with:
       claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
       allowed_bots: linear-code,linear                              # Linear's sync bot
       use_commit_signing: true                                      # verified commits
       claude_args: >-
         --allowedTools "Bash(bun:*),Bash(bunx:*),Bash(git:*),Bash(gh:*),Edit,Write,Read,Glob,Grep,mcp__github_file_ops__commit_files,mcp__github_file_ops__delete_files"
       prompt: |
         ...commit with mcp__github_file_ops__commit_files, never git commit/push...
         ...gh pr create --draft --head claude/issue-N --base main, body starts "Closes #N"...
   ```

   The job's `if:` only lets the `claude` label, or an `@claude` comment from
   an OWNER, MEMBER or COLLABORATOR, start a run. On a public repo,
   strangers can't spend your subscription.

---

## 7. Test it end to end

1. Add a test component to the home page. It reports one fake error per
   browser session, and its message tells Claude the fix is to delete it:

   ```tsx
   'use client'
   import * as Sentry from '@sentry/nextjs'
   import { useEffect } from 'react'

   export default function PipelineTest() {
   	useEffect(() => {
   		if (sessionStorage.getItem('pipeline-test-reported')) return
   		sessionStorage.setItem('pipeline-test-reported', '1')
   		Sentry.captureException(new Error('Pipeline test: remove PipelineTest from the home page'))
   	}, [])
   	return null
   }
   ```

   `console.error` alone does **not** reach Sentry with this setup. Use
   `Sentry.captureException`.
2. Merge it and wait for the **production** deploy. The alert only fires for
   production.
3. Open the live site once. Within a few minutes you should see:
   - a Sentry issue;
   - a Linear issue with the `claude` label;
   - a GitHub issue with the `claude` label;
   - a **Claude Code** run in GitHub → Actions;
   - a draft PR that deletes `PipelineTest`.
4. Mark Claude's PR ready, merge it, then **Resolve** the Sentry issue.

---

## Problems we hit, and fixes

| Symptom | Cause | Fix |
| --- | --- | --- |
| `withSentryConfig is not a function` | Sentry v11 moved it | `import { withSentryConfig } from '@sentry/nextjs/config'` |
| Vercel: `Cannot find module '@sentry/bun'` | Build runs under Bun, which uses Sentry's "bun" export | `bun add @sentry/bun` (same version as `@sentry/nextjs`) |
| Vercel: `CssSyntaxError … instrumentation.ts … Unknown word SENTRY_TUNNEL`, only some builds | Turbopack's build cache, restored by Vercel | `experimental.turbopackFileSystemCacheForBuild: false`. One-off: Redeploy with "Use existing Build Cache" unticked |
| Sentry project creation 403 | Members can't create projects | Org settings → "Let Members Create Projects" |
| Alert rejects environment `production` | No events from that environment yet | Use an attribute filter `environment equals production` instead |
| Action fails: `Workflow initiated by non-human actor: linear-code` | Linear's bot isn't allowed | `allowed_bots: linear-code,linear` |
| PR can't merge: "Commits must have verified signatures" | Action committed with plain git | `use_commit_signing: true` + `CLAUDE_BRANCH` (above). For an old PR: **Squash and merge** |
| Run doesn't start after a fix | The workflow runs from `main` | Merge the fix first, then remove and re-add the `claude` label |
| Linear issue in "Backlog", hard to find | The default board view hides Backlog | Search for it, or open the link |
| Claude's PR not shown on the Linear issue | The synced GitHub issue doesn't contain the Linear ID (e.g. `PAT-6`) | Closing still syncs. To link PRs, add a Linear API key secret and have the workflow look up the ID (not set up yet) |

---

## Per-site checklist

- [ ] Sentry project + DSN
- [ ] Sentry org token **(you)**
- [ ] SDK files, `next.config.ts` (org/project slugs, cache flag), public `/monitoring`
- [ ] `@sentry/bun` if building with Bun
- [ ] Vercel: `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN` **(you)**, redeploy
- [ ] Linear team + `claude` label
- [ ] Linear ↔ GitHub issue sync, bidirectional **(you)**
- [ ] Sentry alert → Linear (production, errors, label `claude`)
- [ ] GitHub `claude` label
- [ ] Claude GitHub App on the repo **(you)**
- [ ] `CLAUDE_CODE_OAUTH_TOKEN` secret **(you)**
- [ ] "Allow GitHub Actions to create and approve pull requests" **(you)**
- [ ] `.github/workflows/claude.yml` with this repo's lint, typecheck and test commands
- [ ] End-to-end test with `PipelineTest`, then merge Claude's PR
