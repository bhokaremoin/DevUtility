## Rules for every project

- **Definition of done**: new behavior has tests, the project's full test command passes, and you
  have run it yourself. Say what you ran and paste failures; never claim done on unverified work.
- **Tests**: cover user-facing features with automated end-to-end tests that drive the real app (I
  don't test by hand). Prove each new test can fail: remove only the fix or behavior it guards, check it
  fails at the assertion about that, and say how you checked. Check measured sizes, positions and click
  targets against the real screen first. Repeat the proof when a later change touches what the test looks at.
- Never weaken, skip or delete an existing test to get green. Fix the code, or explain why the test is wrong.
- Work on a branch, never directly on `main`. Before merging a PR, run the `h-pr-review` skill.
- **Commits** follow Conventional Commits: `type(scope): summary` in the imperative, lowercase,
  no period, under ~72 chars (`feat(orders): add daily revenue report`). Types: feat, fix,
  refactor, test, docs, chore, perf, build, ci. The body explains *why* when it isn't obvious.
  One logical change per commit. Branches: `type/short-description` (`feat/daily-revenue-report`).
- PR descriptions say what changed, why, and how it was tested.
- **Anything for me to review** (spec, plan, design, report): the `.md` committed in the repo is the
  detailed record. What I review is a separate short overview, published as a claude.ai Artifact,
  opened and linked in your reply: a 3-minute read with diagrams, no minute detail. Read
  `.claude/harness/writing/review-overview.md` before writing one. Republish it to the same
  Artifact when the document changes.
- **Work on your own**: run commands and make routine decisions yourself instead of asking me; I often
  drive sessions from my phone and can't run anything. Commit and push finished work and say you did.
- **Take finished work all the way**: open the PR, run the review, fix Critical and High findings
  and report back. Wait for my go-ahead only to merge.
- **Visual work** (a page, an app screen, a printed document): start with the UI/UX design skill
  (`frontend-design:frontend-design`), not ad hoc colors and styles, and get my OK on the complete
  design, as a mockup or throwaway prototype, before writing product code.
- **Ready to try**: set it up on my machine or phone yourself: quit the old copy, open the new one,
  check it runs, then tell me. Don't list those steps or ask whether to do them. Only when a step truly
  needs my login or 2FA, say so up front: what, why, and whether it is one-time. Save the steps in the README.
- **After changing how an app is delivered or installed**, offer to clean up the old builds, installs and repos.
- **Talking to me**: answer status questions with a short TLDR, the PR links and exactly what you
  need from me. Explain unfamiliar terms, and why a step is needed, in plain words.
- **Long-running work** (builds, test runs, reviews): send a short status line without being asked, and
  check on a timer so a hung run is noticed and restarted within minutes.
- **Review findings**: fix only Critical and High; skip Medium and Low unless I ask.
- Keep project-specific knowledge (commands, gotchas, decisions) in `CLAUDE.project.md`, not here.
- **Knowledge base** (Notion): when work is finished (PR merged, release shipped, decision made)
  or I say to wrap up, update it with the `h-kb` skill without being asked. When starting a new
  project, read it first with the same skill.
- Use `h-learn` without being asked when I correct you, state how I like something done, a fix
  takes more than one attempt, or a review finds a Critical or High issue.
- A rule, skill or setting that should change for all projects goes through `h-harness-improve`.

## Superpowers skills

The `superpowers` plugin is installed. Use its skills at these moments without being asked
(skip silently if the plugin isn't available, e.g. in a cloud session):

| Moment | Skill |
|---|---|
| New feature or behavior change, before writing code | `superpowers:brainstorming`, then `superpowers:writing-plans` for multi-step work |
| Executing a written plan | `superpowers:subagent-driven-development` (or `superpowers:executing-plans`) |
| Feature work that needs isolation from other sessions on this repo | `superpowers:using-git-worktrees` |
| Writing any feature or bug fix | `superpowers:test-driven-development` |
| Any bug, failing test or unexpected behavior | `superpowers:systematic-debugging` before proposing a fix |
| About to say "done", commit or open a PR | `superpowers:verification-before-completion` |
| Feature finished, before merging | `h-pr-review` (it runs superpowers' reviewer with my requirements; don't call `superpowers:requesting-code-review` directly for this) |
| PR has review comments to work through | `h-pr-address` (it follows `superpowers:receiving-code-review`) |
| Work is finished and verified | `superpowers:finishing-a-development-branch` |

Scale the process to the task: a one-line fix doesn't need a brainstorm or a plan document.
These rules and the harness's own `h-*` skills take precedence over superpowers defaults when
they conflict. Per-task reviews inside `superpowers:subagent-driven-development` stay as they are.
