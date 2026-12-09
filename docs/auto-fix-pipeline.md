# Auto-fix pipeline: setup guide (issue #100)

**What it does:** an error happens on patspretrips.ca → **Sentry** catches it →
Sentry creates a **Linear** issue → Linear copies it to a **GitHub issue** with
the `claude` label → a **GitHub Action** runs Claude Code → Claude opens a
**draft pull request** with the fix → **you** review and merge.

**Already done in code (this branch):**

| File | What it does |
| --- | --- |
| `.github/workflows/claude.yml` | The GitHub Action. Starts when an issue gets the `claude` label, or when you comment `@claude` on an issue or PR. |
| `src/instrumentation.ts`, `src/instrumentation-client.ts`, `src/app/global-error.tsx`, `src/lib/sentry.ts` | Sends errors to Sentry, from the server and the browser. Errors only, no personal data. |
| `next.config.ts` | Uploads source maps to Sentry during the Vercel build, so stack traces show real code. |
| `src/proxy.ts` | Keeps `/monitoring` public. Browser errors go through that route, so ad blockers and your CSP don't block them. |

**What's left is all clicking in websites.** Do the steps **in order**: each
one needs something from the step before. It takes about 30–45 minutes.

> Names to get exactly right (the code expects them):
> - Sentry organization: **`pat-mac`** (its URL is pat-mac.sentry.io)
> - Sentry project slug: **`pats-pretrips`**
> - Label (in Linear *and* GitHub): **`claude`** (all lowercase)
> - GitHub secrets: **`CLAUDE_CODE_OAUTH_TOKEN`**, **`SENTRY_READ_TOKEN`**, **`SENTRY_WRITE_TOKEN`**
> - Vercel variables: **`NEXT_PUBLIC_SENTRY_DSN`**, **`SENTRY_AUTH_TOKEN`**

---

## Step 0: Merge this branch

Merge the PR for branch `ccr-994d03eb-i5wh4y` into `main`.

The workflow only runs from the version on `main`, and the Sentry code only
ships once it's deployed. Nothing reports to Sentry until Step 2 is done, so
merging first is safe.

---

## Step 1: Sentry project and auth token

✅ **Done by Claude:** project `pats-pretrips` created in your Sentry org (PatMac).

**You only need the auth token (for readable stack traces):**

1. Go to **https://pat-mac.sentry.io**.
2. **Settings** → **Developer Settings** → **Organization Tokens** (some
   accounts show it as *Auth Tokens* under your organization).
3. Click **Create New Token**, name it `vercel-pats-pretrips`, click **Create**.
4. **Copy the token now**: Sentry shows it only once. It starts with `sntrys_`.
   Keep it for Step 2. Don't paste it into GitHub, chat or code.

---

## Step 2: Add the Sentry variables to Vercel

1. Go to **https://vercel.com** → open the **pats-pretrips** project.
2. Click **Settings** (top tab bar) → **Environment Variables** (left menu).
3. ✅ `NEXT_PUBLIC_SENTRY_DSN` is **already added** by Claude (Production and
   Preview). You'll see it in the list; leave it as it is.
4. Add the auth token variable:
   - Key: **`SENTRY_AUTH_TOKEN`**
   - Value: the `sntrys_…` token from Step 1.4
   - Environments: **Production** and **Preview**
   - Turn on **Sensitive** if the toggle is shown
   - Click **Save**.
5. Still in **Settings**, open **Environment Variables** (or **General**) and
   check that **"Automatically expose System Environment Variables"** is on.
   That's how Sentry tags each error with *production* or *preview*.
6. **Redeploy:** go to the **Deployments** tab → the latest Production
   deployment → **⋯** menu → **Redeploy**. New variables only take effect in
   a new build.

**Check it worked:** after the redeploy finishes, open the Sentry project.
In the left sidebar under **Issues**, you shouldn't see an error about
"missing source maps". If you do, `SENTRY_AUTH_TOKEN` is wrong.

---

## Step 3: Set up Linear

✅ **Done.** The workspace and the team **Patrick MacDonald** (key `PAT`) exist,
and Claude created the workspace label **`claude`**. In the steps below,
"the PAT team" means that team.

---

## Step 4: Connect Linear to GitHub (two-way issue sync)

1. In Linear, go to **Settings** → **Integrations** (left menu, under
   *Workspace* or *Features*) → **GitHub** → **Connect** (or **Enable**).
2. GitHub opens and asks you to install the **Linear** GitHub App. Choose
   **Only select repositories** → **Pmacdon15/pats-pretrips** → **Install**.
   This also gives Linear PR links ("PR opened → In Review", "merged → Done").
3. Back in Linear's GitHub settings, find **GitHub Issues** (the section is
   called *"Sync GitHub issues"* or *"Linear ↔ GitHub Issues"*). Click **Add
   repository** / **Connect repository**:
   - Repository: **Pmacdon15/pats-pretrips**
   - Team: **Patrick MacDonald (PAT)**
   - Sync direction: **Bidirectional** (two-way)
   - Save.
4. Under the same GitHub integration page, find **Workflow** / **Pull request
   automations** for the PAT team and set:
   - On **PR open** (draft and ready) → **In Review**
   - On **PR merge** → **Done**

**Check it worked:** in Linear, create a test issue in the PAT team with the
`claude` label. Within a minute it should appear at
**github.com/Pmacdon15/pats-pretrips/issues**, **with the `claude` label**.

- If it appears **without** the label, check the Linear label is spelled
  exactly `claude`: labels sync by matching names.
- If it doesn't appear at all, the sync direction isn't bidirectional. Go back to 4.3.
- **Close that test issue** in GitHub **before** doing Step 5. Otherwise, once
  the Action is set up, adding the label again would start a real run.

---

## Step 5: Set up GitHub

Do all of this on **https://github.com/Pmacdon15/pats-pretrips**.

### 5.1 The `claude` label

✅ **Done by Claude.** It's under **Issues** → **Labels**.

### 5.2 Install the Claude GitHub App

1. Open **https://github.com/apps/claude** → **Install** (or **Configure** if
   it's already installed).
2. Choose **Only select repositories** → **pats-pretrips** → **Install / Save**.

This lets Claude's commits and PRs trigger your normal CI checks (tests,
typecheck, Biome, audit).

### 5.3 Create the Claude subscription token

On **your own computer**, in a terminal where Claude Code is installed
(`npm i -g @anthropic-ai/claude-code` if it isn't):

```bash
claude setup-token
```

1. A browser opens. Sign in with the **Claude account that has your
   subscription** and approve.
2. The terminal prints a long token starting with **`sk-ant-oat…`**. Copy it.
   Treat it like a password and don't share it anywhere else.

### 5.4 Save it as a repository secret

1. In the repo, click **Settings** (top tab; you must be the owner) → left
   menu **Secrets and variables** → **Actions**.
2. On the **Secrets** tab, click **New repository secret**.
3. Name: **`CLAUDE_CODE_OAUTH_TOKEN`**. Secret: paste the `sk-ant-oat…` token.
   Click **Add secret**.

### 5.5 Allow Actions to open pull requests

1. **Settings** → left menu **Actions** → **General**.
2. Scroll to **Workflow permissions**.
3. Tick **"Allow GitHub Actions to create and approve pull requests"**.
4. Click **Save** (the button under that section).

### 5.6 Test the Action by itself

1. **Issues** → **New issue**. Title: `Test: fix a typo in the privacy page`.
   Body: describe any tiny real change, e.g. a typo.
2. Create it, then add the **`claude`** label (right sidebar → **Labels**).
3. Open the **Actions** tab. A run called **Claude Code** should start within
   seconds. It takes about 5–15 minutes.
4. When it finishes, the **Pull requests** tab should have a **draft** PR from
   branch `claude/issue-<number>`, starting with `Closes #<number>`.
5. Review it. Comment `@claude please also …` on the PR to ask for changes.
   Merge it or close it as you like.

**If the run doesn't start or fails, check these:**

| What you see | What to do |
| --- | --- |
| No run in the Actions tab | The label isn't exactly `claude`, or the workflow isn't on `main` yet (Step 0). |
| Run skipped (grey) | Expected for unrelated labels and comments. Check you used the `claude` label. |
| Fails with "authentication" / "OAuth" error | The secret name or value is wrong. Redo 5.3–5.4. |
| Fails at "Workflow initiated by non-human actor: …" | The label was added by a bot with a different name (Linear's is `linear-code`, already allowed). Copy the bot name from the error and add it to `allowed_bots:` in `.github/workflows/claude.yml` (comma separated). |
| PR can't merge: "Commits must have verified signatures" | The workflow needs `use_commit_signing: true` (already set). For an older unsigned PR, use **Squash and merge**: GitHub signs the squash commit. |
| Claude pushes the branch but no PR appears | Step 5.5 isn't saved, or the Claude app (5.2) isn't installed. |

### 5.7 Let Claude read the Sentry error (recommended)

Linear copies Sentry's issues to GitHub with a title and **no body**, so
without this Claude only sees the error's title. With it, the workflow looks
up the Sentry issue and gives Claude its stack trace, breadcrumbs and tags
(`scripts/sentry-issue-context.ts`). It finds the issue from a Sentry link or
short ID (e.g. `PATS-PRETRIPS-1A`) in the issue, otherwise by matching the
title against the project's Sentry issues from the last 90 days.

1. In Sentry (**https://pat-mac.sentry.io**): your avatar →
   **User Settings** → **Personal Tokens** → **Create New Token**.
   (The `sntrys_` organization token from Step 1 can't read issues, so it
   won't work here.)
2. Name it `github-claude-read`. Scopes: **Read** for **Issue & Event**,
   **Project** and **Organization**; nothing else. Create it and copy it.
3. In GitHub: **Settings** → **Secrets and variables** → **Actions** →
   **New repository secret**. Name: **`SENTRY_READ_TOKEN`**. Paste the
   token. **Add secret**.

**Check it worked:** in the next **Claude Code** run, open the step
**Fetch the Sentry error for this issue**. It prints `# Sentry PATS-PRETRIPS-…`
when it found the error. Otherwise it says why: no secret, no matching issue,
or an HTTP error (401/403 means the token or its scopes are wrong). The run
carries on either way.


### 5.8 Let the pipeline update Sentry (recommended)

After each run, the workflow updates the Sentry issue so it matches what
Claude did. Claude never gets this token: it's used in a separate job on a
fresh runner (`sentry-status` in `claude.yml`, and `sentry-resolve.yml`).

| What Claude did | GitHub / Linear | Sentry |
| --- | --- | --- |
| Opened a draft PR | Linear → **In Review** | Note linking the PR |
| Found no code bug (e.g. a test error): commented and closed the issue as *not planned* | Comment and close sync to Linear | **Archived** until it escalates, with a note |
| Real bug, no safe fix: commented, issue left open | Comment syncs to Linear | Note linking the issue |
| You **merged** its PR | Issue closes, Linear → **Done** | **Resolved**, with a note (reopens if the error comes back) |

Linear needs no token: its GitHub sync carries the comments, open or closed
state and PRs.

1. In Sentry (**https://pat-mac.sentry.io**): avatar → **User Settings** →
   **Personal Tokens** → **Create New Token**, name `github-claude-write`.
   Permissions: **Issue & Event: Read & Write**, **Project: Read**,
   **Organization: Read**; everything else No Access. Copy it.
2. In GitHub: **Settings** → **Secrets and variables** → **Actions** →
   **New repository secret**. Name: **`SENTRY_WRITE_TOKEN`**. The same token
   works for all your repos.

**Check it worked:** after a run, open the **sentry-status** job's step
**Update the Sentry issue**. It prints e.g. `Sentry PATS-PRETRIPS-5:
not-a-bug, status ignored, note added.`, and the note shows on the Sentry
issue. Without the secret it prints that Sentry is not updated.

---

## Step 6: Connect Sentry to Linear, and add the alert

1. In Sentry: **Settings** → **Integrations** (left menu, under *Organization*).
2. Search **Linear** → click it → **Install** (or **Add Installation**) →
   approve in the Linear pop-up and pick your Linear workspace.
3. Now create the alert. Left sidebar → **Alerts** → **Create Alert**
   (top right).
4. Choose **Issues** (an alert on issue events, not metrics or uptime) →
   **Set Conditions**.
5. Fill in the form:
   - **Project:** `pats-pretrips`
   - **Environment:** `production`, so preview-deploy errors don't create tickets
   - **WHEN:** *A new issue is created*. Fires once per new kind of error,
     not on every repeat, so the board doesn't fill up.
   - **IF** (optional, recommended): *The issue's category is equal to Error*
   - **THEN:** **Create a Linear issue** (it's there once step 2 is done)
     - Team: **Patrick MacDonald (PAT)**
     - Labels: **`claude`**
   - **Action interval:** *1 day*
   - **Alert name:** `New production error → Linear (Claude auto-fix)`
6. Click **Save Rule**.

> To stop sending errors to Claude without removing anything, open
> **Alerts**, click this rule, and use **Disable**. Errors still collect
> in Sentry.

---

## Step 7: Test the whole pipeline

You need one real error from production. The easiest way:

1. Sign in to patspretrips.ca with an email listed in the
   **`PIPELINE_TEST_EMAILS`** Vercel variable (emails separated by commas;
   unset lets nobody in), open **https://patspretrips.ca/pipeline-test** and
   press **Send test error**. Each press opens a new Sentry issue
   "Error: Pipeline test (issue #100): sent at …".
2. Within a minute or two you should see:
   - **Sentry** → *Issues*: a new "Pipeline test" issue
   - **Linear**: a new PAT issue with the `claude` label (from the alert)
   - **GitHub** → *Issues*: the synced issue with the `claude` label
   - **GitHub** → *Actions*: a **Claude Code** run
   - **No PR**: it's a test error, so there's nothing to fix. Claude comments
     on the issue (naming the Sentry issue) and closes it as *not planned*;
     Linear shows the comment and closes the ticket.
   - **Sentry**: with `SENTRY_WRITE_TOKEN` set (5.8), the test issue is
     archived with a note. Without it, resolve it yourself.

If it stops partway, the table shows where:

| Stops at… | Check |
| --- | --- |
| Nothing in Sentry | Step 2: DSN variable set for Production, and you redeployed. Ad blockers don't matter (events go through `/monitoring`). |
| Sentry issue but no Linear issue | Step 6: alert environment is `production`, the action is *Create a Linear issue*, the integration is installed. Open the alert rule → its history shows if it fired. |
| Linear issue but no GitHub issue | Step 4.3: the repo is connected to the **PAT** team with **bidirectional** sync. |
| GitHub issue but no `claude` label | Step 4 / 5.1: label exists in both, spelled the same. |
| Label but no Action run | See the table in Step 5.6. |

---

## Day to day

- **You don't need to do anything** when an error happens. Wait for the draft PR.
- **Review every PR.** Nothing merges itself. Check the CI checks are green.
- **Ask for changes** by commenting `@claude …` on the PR. Only you and other
  repo collaborators can trigger it, not outsiders on this public repo.
- **Manually send any issue to Claude** by adding the `claude` label in GitHub
  or Linear.
- **Merging** the PR closes the GitHub issue, and Linear moves the ticket to **Done**, and Sentry resolves the error.
- **No PR?** Claude comments on the issue instead. If the error isn't a code
  bug it closes the issue as *not planned* and Sentry archives the error.
