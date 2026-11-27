# Working in this project

Read [the handoff](HANDOFF.md) for the current state, startup commands, and next work. Consult [the local project profile](engineering/project-profile.md) when available. Read the nearest scoped `AGENTS.md` before editing an area. Treat `TO_CONFIGURE` entries as unknown facts and inspect repository evidence before relying on them. Ask only when missing information materially changes the requested result or prevents safe execution.

## Working rules

- Identify observable acceptance behavior before implementing. Use existing owners and conventions rather than adding a parallel implementation.
- Keep changes within the request. Preserve unrelated edits and format only touched files. Do not introduce infrastructure or abstractions without a concrete need.
- Change contract sources and regenerate outputs with the documented command. Verify affected consumers. Determine compatibility from the actual release model.
- Read the local [invariants](engineering/invariants.md) when available and when touching data access, permissions, migrations, async work, integrations, caches, or error handling.
- Keep credentials and customer data out of source, logs, screenshots, traces, and reports. Use the project's secret mechanism and sanitized test fixtures.
- Choose checks from the local [validation guide](engineering/validation.md) or the commands in [the handoff](HANDOFF.md). Report only checks actually executed and distinguish local verification from deployed behavior.
- Follow the user's authorized scope for commits, pushes, PRs/MRs, releases, and external actions. Local implementation does not itself authorize production changes or messages to third parties.

## Longer work

For work spanning sessions or several interacting layers, write `.dev/plans/<slug>.md` and keep it current. Before stopping unfinished work, write `.dev/handoff.md`. Use the local [plan template](templates/plan.md) and [handoff template](templates/handoff.md) when available. Confirm `.dev/` is ignored before storing local artifacts. Keep durable architecture decisions in `engineering/`.

## Workflows

Reusable skills live in `.agents/skills/`: `agency-implement-feature`, `agency-fix-bug`, `agency-review-change`, `agency-validate-ui`, and `agency-finish-task`. They reference the local engineering kit. In a fresh clone, use [the handoff](HANDOFF.md) for project and verification context. Tool discovery must be configured for the AI client in use.

Put shared technical context in `engineering/`; put area-specific owners and exceptions in that area's `AGENTS.md`. Update guidance when the underlying behavior changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
