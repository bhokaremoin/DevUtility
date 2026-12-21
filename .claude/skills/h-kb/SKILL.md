---
name: h-kb
description: Use when a piece of work is finished (PR merged, release shipped, decision made) or the user says to wrap up, to record it in the Notion knowledge base; and when starting a new project, to read the knowledge base first and give the project its pages.
---

# Keep the knowledge base up to date

The knowledge base is the Notion page **moinb.dev Build Knowledge Base**
(https://app.notion.com/p/43d79ab4dd6d81a8b484ff7867ebd56a). It is the long-lived record of every
app I build: what, why and how, so any future session or project can start from it.

```
moinb.dev Build Knowledge Base   start page: layout, how to use, conventions
├── Projects                      table of all apps, one child page per app
│   └── <App name>                key facts (repo, IDs, status)
│       ├── TL;DR — <App>         3-minute read
│       └── Full Documentation — <App>
├── Playbooks                     reusable how-tos, each naming its source project
├── Lessons Learned               rules from real mistakes, with the why
└── Session Log (database)        one row per session: Session, Date, Project, Type, Summary, PRs
```

Needs the Notion MCP tools (`mcp__claude_ai_Notion__*`). If they aren't available (e.g. a cloud
session), tell the user in one line what to record and stop. Find pages by searching their titles
under the root page; never create a second copy of a page that exists.

## After finished work: update

Do this without asking, at the end of the work, then say in one line what you updated with a link.

1. **Session Log:** add one row (or update this session's row): a short title, the dates, the
   project, types, a 1-2 sentence summary and PR numbers. Add a new Project option if needed.
2. **Project pages:** fetch the project's TL;DR and Full Documentation and edit them in place
   (smallest edits, keep their structure). TL;DR: what it is, why, what's in it now, key numbers;
   it must stay a 3-minute read, so move detail out rather than letting it grow. Full
   Documentation: every detail someone needs to rebuild or maintain the app, including the
   decisions with their reasons, commands, the PR table, and problems hit with their fixes.
3. **Promote what's reusable:** a how-to that would help another project becomes or extends a
   Playbook; a mistake worth never repeating becomes a Lessons Learned entry (rule, why, source).
   Keep project-only detail in the project pages.
4. Update the Projects table row (status, version).

## Starting a new project: read, then create

1. Read Lessons Learned and the Playbooks that fit the new project, and apply them while planning.
   Mention which ones you're using.
2. Once the project has a name and a repo, create its page under Projects with the TL;DR and Full
   Documentation children (same shape as the existing projects), add it to the Projects table and
   add a Session Log row.

## Never write

Passwords, API keys, tokens, one-time codes, device-registration or install links, or anything the
user said is private. IDs needed to run commands (team ID, bundle ID) are fine.
