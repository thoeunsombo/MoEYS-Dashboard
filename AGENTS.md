# MoEYS Dashboard

គ្រប់ការកែប្រែកូដ ទោះតែមួយបន្ទាត់ក៏ដោយ ត្រូវគោរពរចនាសម្ព័ន្ធ ច្បាប់អាជីវកម្ម សិទ្ធិអ្នកប្រើប្រាស់ និងសុវត្ថិភាពរបស់ប្រព័ន្ធជានិច្ច។

Apply this rule throughout the repository, including scripts, migrations and tests.

- Before editing, check the relevant system rules in `docs/reporting-architecture.md`, the database constraints and the existing permission and workflow policies in `lib/`. Preserve them across the UI, API and database.
- For protected operations, authenticate on the server and check permissions for the requested action, organization, program, subprogram, component and record. Deny access when authorization is missing. Derive identity and permissions from the session and database. Apply the same checks to exports and downloads.
- Validate input on the server, parameterize SQL and render untrusted content safely. Keep secrets, session tokens and private reports out of source control, logs, public assets and error messages.
- Preserve reporting periods, separate entry, review and approval, and retain revision history. Keep official figures distinct from sample data and missing values distinct from zero. Use isolated test data.
- Review the diff and run checks appropriate to the change. For changes to access or reporting, test permitted and denied cases, including attempts outside the user's scope. Report any checks that could not be run and any remaining risks.

## Continuing on another computer

- Start with [PROJECT_STATUS.md](PROJECT_STATUS.md) and [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md). Compare them with `git status -sb`, the current branch and recent commits. Preserve local edits. Use [SETUP.md](SETUP.md) for Windows setup and isolated practice.
- Consult [DECISIONS.md](DECISIONS.md) for the reasons behind constraints and [ROADMAP.md](ROADMAP.md) for pending work. Flag discrepancies with code or tests. Do not assume a new chat has the previous conversation or local database.
- When handing off work, update the relevant status, next action and checks actually run. Record meaningful changes in [CHANGELOG.md](CHANGELOG.md). Update decisions, roadmap or setup when they change. Keep handoffs free of private data, credentials, invitation links and transcripts.
