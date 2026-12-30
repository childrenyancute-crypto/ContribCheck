# Online author confirmation

This directory contains the small online confirmation layer used by the 0.3
prototype. The existing browser page remains offline-first. The HTTP adapter in `start.mjs` delegates to `service.mjs` when the owner enables online confirmation. Only the local preview shows the simulated mailbox in the browser.

## Flow

1. The project owner calls `auth.issue(projectId, authorId, email)` and sends
   the returned invite token in an email or a private team message.
2. The author opens the invite and calls `await auth.challenge(token)`. The
   six-digit code is sent to the email bound when the invitation was created.
   The code is never returned by the method or written to SQLite.
3. The author submits the code to `auth.verify(token, code)`. A successful
   result is a session token. `auth.session(sessionToken)` gives only the
   project and author IDs to the HTTP layer.
4. The owner can call `auth.revoke(projectId, authorId)` to invalidate one
   author, or `auth.purge(projectId)` to physically remove every invitation
   and session for a project.

`issue` immediately invalidates earlier invitations and sessions for the same
project and author. Invite and session tokens are random values held by the
caller. SQLite stores only SHA-256 digests, so a database dump does not contain
usable links. Invitations and sessions expire after seven days. Verification
codes expire after ten minutes, allow five attempts, and can be sent at most
once per minute. A code is single-use.

The database connection is owned by the caller. It must be a Node
`node:sqlite` `DatabaseSync` instance. The module creates tables named
`cc_auth_invites` and `cc_auth_sessions` with prepared statements and never
interpolates IDs or email addresses into SQL. Callers should use a dedicated
database file, restrict its file permissions, and avoid putting tokens in
logs, URLs that are retained by analytics, or chat history.

## API

```js
import { DatabaseSync } from 'node:sqlite';
import { createAuth } from './auth.mjs';
import { createMailer } from './mail.mjs';

const db = new DatabaseSync('contribcheck.sqlite');
const send = createMailer();
const auth = createAuth(db, { send });
const invite = auth.issue('paper-2026-01', 'author-2', 'author@example.org');
await auth.challenge(invite);
const session = auth.verify(invite, codeFromTheForm);
console.log(auth.session(session));
```

`createAuth` requires a mail `send({to, subject, text})` function. For tests
and a local preview, pass your own in-memory function or use
`createMemoryMailer()` from `mail.mjs`. The production module does not send
anything until `challenge` is called.

Errors are `Error` instances with a numeric `status` property suitable for an
HTTP response. Invalid links and sessions use 401 without revealing the
project, author, or bound email. Rate limits use 429. Mail delivery failures
use 503 and do not expose SMTP details.

## SMTP configuration

Install the official `nodemailer` package in the online service deployment.
It is loaded dynamically only when the returned sender is first used. Set:

```text
SMTP_HOST=smtp.example.org
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=contribcheck@example.org
SMTP_PASSWORD=stored-in-the-deployment-secret-store
SMTP_FROM=contribcheck@example.org
```

`CONTRIB_SMTP_*` names are accepted as an alternative prefix. Port 465 uses
implicit TLS by default. Other ports set `requireTLS`, and certificate
verification is always enabled with `rejectUnauthorized: true`. Never put the
password in the repository or a client-side page. The sender validates header
characters to prevent address or subject injection.

## Privacy boundary

The service needs an invitation email to deliver a code. It does not need the
manuscript body, the other authors' private contact details, or a Slack/Teams
credential. Keep the public author list and contribution statement in the
project layer, and let this module hold only the short-lived authorization
state. Online confirmation is a convenience for the team. It is not a legal
signature or proof that an author agreed to a journal's authorship policy.
