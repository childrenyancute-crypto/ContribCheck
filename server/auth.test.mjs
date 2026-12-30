import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createAuth, authTiming } from './auth.mjs';
import { createMailer } from './mail.mjs';

function setup() {
  const db = new DatabaseSync(':memory:');
  const inbox = createMemoryInbox();
  let at = 1_800_000_000_000;
  const auth = createAuth(db, {
    send: inbox.send,
    now: () => at,
  });
  return {
    db,
    inbox,
    auth,
    advance(milliseconds) {
      at += milliseconds;
    },
  };
}

function createMemoryInbox() {
  const messages = [];
  return {
    messages,
    async send(message) {
      messages.push({ ...message });
    },
  };
}

function codeFrom(inbox) {
  const message = inbox.messages.at(-1);
  assert.ok(message, 'a verification message should have been sent');
  const match = message.text.match(/\b\d{6}\b/);
  assert.ok(match, 'the test inbox should contain a six-digit code');
  return match[0];
}

function status(error, value) {
  assert.equal(error.status, value);
  return true;
}

test('issue stores only a digest and challenge/verification create a session', async () => {
  const { db, auth, inbox } = setup();
  const invite = auth.issue('paper-1', 'author-1', 'mei@example.org');
  assert.equal(typeof invite, 'string');
  assert.ok(invite.length >= 40);
  const storedInvite = db.prepare('SELECT * FROM cc_auth_invites').get();
  assert.notEqual(storedInvite.invite_hash, invite);
  assert.equal(storedInvite.email, 'mei@example.org');

  const result = await auth.challenge(invite);
  assert.equal(result.sent, true);
  assert.equal(Object.hasOwn(result, 'code'), false);
  assert.equal(inbox.messages.at(-1).to, 'mei@example.org');
  const code = codeFrom(inbox);
  const sessionToken = auth.verify(invite, code);
  assert.equal(typeof sessionToken, 'string');
  assert.notEqual(db.prepare('SELECT session_hash FROM cc_auth_sessions').get().session_hash, sessionToken);
  assert.deepEqual(auth.session(sessionToken), {
    projectId: 'paper-1',
    authorId: 'author-1',
  });
  assert.throws(() => auth.verify(invite, code), (error) => status(error, 400));
});

test('a second challenge is rate limited and a sent code is single-use', async () => {
  const { auth, inbox, advance } = setup();
  const invite = auth.issue('paper-2', 'author-2', 'rui@example.org');
  await auth.challenge(invite);
  assert.rejects(auth.challenge(invite), (error) => status(error, 429));
  const code = codeFrom(inbox);
  const session = auth.verify(invite, code);
  assert.deepEqual(auth.session(session), { projectId: 'paper-2', authorId: 'author-2' });
  assert.throws(() => auth.verify(invite, code), (error) => status(error, 400));

  advance(authTiming.resendWaitMs);
  await auth.challenge(invite);
  assert.equal(inbox.messages.length, 2);
});

test('wrong codes count toward five attempts and cannot be replayed after expiry', async () => {
  const { auth, inbox, advance } = setup();
  const invite = auth.issue('paper-3', 'author-3', 'alex@example.org');
  await auth.challenge(invite);
  for (let attempt = 1; attempt <= authTiming.maxCodeAttempts; attempt += 1) {
    assert.throws(
      () => auth.verify(invite, '000000'),
      (error) => status(error, attempt === authTiming.maxCodeAttempts ? 429 : 401),
    );
  }
  assert.throws(() => auth.verify(invite, codeFrom(inbox)), (error) => status(error, 429));

  advance(authTiming.resendWaitMs);
  await auth.challenge(invite);
  advance(authTiming.codeTtlMs);
  assert.throws(() => auth.verify(invite, codeFrom(inbox)), (error) => status(error, 401));
});

test('expired and invalid invite tokens reveal no bound email or project details', async () => {
  const { auth, inbox, advance } = setup();
  const invite = auth.issue('private-paper', 'private-author', 'secret@example.org');
  await assert.rejects(auth.challenge(`${invite}x`), (error) => {
    assert.equal(error.message, '邀请链接无效或已过期');
    return status(error, 401);
  });
  advance(authTiming.inviteTtlMs);
  await assert.rejects(auth.challenge(invite), (error) => {
    assert.equal(error.message, '邀请链接无效或已过期');
    assert.equal(error.message.includes('secret@example.org'), false);
    assert.equal(error.message.includes('private-paper'), false);
    return status(error, 401);
  });
  assert.equal(inbox.messages.length, 0);
});

test('reissuing an invitation revokes its previous invite and session', async () => {
  const { auth, inbox } = setup();
  const oldInvite = auth.issue('paper-4', 'author-4', 'old@example.org');
  await auth.challenge(oldInvite);
  const oldSession = auth.verify(oldInvite, codeFrom(inbox));
  const newInvite = auth.issue('paper-4', 'author-4', 'new@example.org');
  assert.notEqual(newInvite, oldInvite);
  assert.throws(() => auth.session(oldSession), (error) => status(error, 401));
  await assert.rejects(auth.challenge(oldInvite), (error) => status(error, 401));
  await auth.challenge(newInvite);
  assert.equal(inbox.messages.at(-1).to, 'new@example.org');
});

test('revoke removes one author and purge removes every author in a project', async () => {
  const { db, auth, inbox } = setup();
  const a = auth.issue('paper-5', 'a', 'a@example.org');
  const b = auth.issue('paper-5', 'b', 'b@example.org');
  const c = auth.issue('other-paper', 'c', 'c@example.org');
  await auth.challenge(a);
  const aSession = auth.verify(a, codeFrom(inbox));
  auth.revoke('paper-5', 'a');
  assert.throws(() => auth.session(aSession), (error) => status(error, 401));
  await assert.rejects(auth.challenge(a), (error) => status(error, 401));
  await auth.challenge(b);
  const bSession = auth.verify(b, codeFrom(inbox));
  await auth.challenge(c);
  const cSession = auth.verify(c, codeFrom(inbox));
  auth.purge('paper-5');
  assert.throws(() => auth.session(bSession), (error) => status(error, 401));
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM cc_auth_invites WHERE project_id = ?').get('paper-5').count, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM cc_auth_sessions WHERE project_id = ?').get('paper-5').count, 0);
  assert.deepEqual(auth.session(cSession), { projectId: 'other-paper', authorId: 'c' });
});

test('injected mailer validates data without importing SMTP dependencies', async () => {
  const sent = [];
  const send = createMailer({
    send(message) {
      sent.push(message);
      return Promise.resolve();
    },
  });
  await send({ to: 'a@example.org', subject: 'Review', text: 'Please confirm.' });
  assert.deepEqual(sent, [{ to: 'a@example.org', subject: 'Review', text: 'Please confirm.' }]);
  await assert.rejects(send({ to: 'bad\n@example.org', subject: 'x', text: 'y' }), (error) => status(error, 400));
});
