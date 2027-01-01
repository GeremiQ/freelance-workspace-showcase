# Freelance Workspace

**Can a client approve the wrong revision?** This runnable slice of my freelance management app shows how I keep feedback, project documents and delivery tied to the version a client actually sees.

[Read the full project case study](https://geremiquashie.com/projects/freelance-workspace)

![Client reviewing the fictional Moss Fieldnotes homepage cover](review.png)

## Run locally

Use Node.js 22.14 or newer. No packages, accounts, build steps or environment variables required.

```sh
node --test
node server.mjs
```

Open http://127.0.0.1:4179 in a modern browser. Stop with Ctrl+C and restart to restore both fictional projects. State is shared across browser sessions on the same process, not saved to disk.

## Try both sides of a review

1. As **Client · Moss**, open **Project scope**, then request a shorter headline under **Request changes**. Approval is now blocked.
2. Switch to **Studio owner** in the top bar. Edit the cover headline and share the new version. The previous wording and feedback remain under **Activity**.
3. Return to **Client · Moss** and approve the revised preview. As the owner, write handoff notes and complete delivery. The client can now read those notes in **Documents**.
4. Switch to **Client · Vale**. Only the second project is available. The owner can switch between both projects.

## Engineering notes

- [Workflow](workflow.mjs): the project access rule requires both membership and enabled access for clients. The server checks the actor and project on every command. Only the assigned client can approve; only the owner can deliver.
- **Two counters solve different problems.** Preview version groups feedback by design. Project revision advances on every successful command, including feedback. An old tab cannot approve a cover after someone else requests a change, even when the headline itself hasn't changed.
- [HTTP layer](server.mjs): Node serves three allowlisted assets and a small JSON API on loopback. Validation and updates run synchronously in one process. A multi-instance deployment would need transactional writes with a revision check in shared storage.
- [Interface](app.js): the browser renders the server's decision and escapes free-form text. The milestone rail and action panel reflect the same project state. Reload to pick up changes made in another browser.
- [Tests](workflow.test.mjs): exercise role checks, project isolation, immutable delivery, stale writes and simultaneous approvals through the HTTP server.

## Scope of this edition

I adapted the full workspace's project membership, milestone and revision-feedback rules for an isolated demo. The interactive cover stands in for an external preview. The role selector creates a simulated session and is deliberately open to anyone running the demo. **It is not authentication.** Use only fictional data and keep this server local.

The full product also handles workflows outside this example. This edition excludes real accounts, private project data, integrations, billing, email and deployment. No action contacts a client.
