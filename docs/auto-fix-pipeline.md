# Auto-fix pipeline: Sentry → Linear → Claude Code (issue #100)

1. **Sentry** catches an error (`src/instrumentation.ts`, `src/instrumentation-client.ts`,
   `src/app/global-error.tsx`). An alert rule creates a **Linear** issue.
2. **Linear** syncs the issue to GitHub with the `claude` label.
3. **`.github/workflows/claude.yml`** runs Claude Code on the issue. It pushes
   `claude/issue-<n>` and opens a **draft** PR that says `Closes #<n>`.
4. A human reviews and merges it. Comment `@claude …` on the PR to ask for changes.

## Sentry in the app

- Errors only: no tracing, replays or logs, and `sendDefaultPii: false`.
- Off unless `NEXT_PUBLIC_SENTRY_DSN` is set, so local dev and CI send nothing.
- Browser events go to the same-origin `/monitoring` tunnel, so the CSP needs no
  change and ad blockers don't drop them. `src/proxy.ts` keeps that route public.
- Source maps are uploaded only when `SENTRY_AUTH_TOKEN` is set at build time.

## One-time setup

- [ ] Sentry: create project `pats-pretrips` (platform Next.js) in org `landscapefriend`.
- [ ] Vercel env vars: `NEXT_PUBLIC_SENTRY_DSN` (the project's DSN) and
      `SENTRY_AUTH_TOKEN` (Sentry org auth token, for source maps).
- [ ] Linear: create the workspace and team, and a `claude` label.
- [ ] Sentry → Settings → Integrations → Linear; add an alert rule on
      `pats-pretrips`: "A new issue is created" → "Create a Linear issue" with the
      `claude` label.
- [ ] Linear → Settings → Integrations → GitHub: link this repo, two-way issue sync.
- [ ] GitHub: create the `claude` label; install the Claude GitHub App.
- [ ] Run `claude setup-token` and save it as the `CLAUDE_CODE_OAUTH_TOKEN` repo secret.
- [ ] GitHub → Settings → Actions → General → allow GitHub Actions to create pull requests.
- [ ] Test: throw an error in a preview deploy and follow it through.
