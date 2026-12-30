import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createService } from './service.mjs';
import { makeModel } from '../web/model.mjs';
import * as engine from '../_build/js/debug/build/cli/cli.js';

const model = makeModel(engine);
const ADMIN = 'integration-test-admin-key-2026-long-enough';

function status(error, value) {
  assert.equal(error.status, value);
  return true;
}

function codeFrom(messages) {
  const text = messages.at(-1)?.text || '';
  const match = text.match(/\b\d{6}\b/);
  assert.ok(match, 'the latest mail should contain a six-digit code');
  return match[0];
}

function createFixture() {
  const db = new DatabaseSync(':memory:');
  const messages = [];
  const service = createService({
    db,
    origin: 'https://example.org',
    adminKey: ADMIN,
    send: async (message) => {
      messages.push({ ...message });
    },
  });
  return { db, service, messages };
}

async function inviteParticipant({ service, messages, project, owner, ownerRev, index }) {
  const authorId = project.authors[index].id;
  const invitation = await service({
    op: 'invite',
    id: project.id,
    owner,
    rev: ownerRev,
    authorId,
    mail: true,
  });
  const token = decodeURIComponent(invitation.link.split('#invite=')[1]);
  await service({ op: 'challenge', token });
  const result = await service({ op: 'verify', token, code: codeFrom(messages) });
  return { authorId, token, session: result.session };
}

test('the real service flow keeps author confirmation and owner state separate', async () => {
  const { service, messages } = createFixture();
  const project = model.sample();

  await assert.rejects(
    service({ op: 'create', admin: 'wrong-admin-key', project }),
    (error) => status(error, 403),
  );
  const created = await service({ op: 'create', admin: ADMIN, project });
  const projectId = created.project.id;
  const owner = created.owner;
  let ownerState = created;
  let current = ownerState.project;
  assert.equal(current.phase, 'review');
  assert.equal(ownerState.rev, 1);
  assert.ok(owner);

  await assert.rejects(
    service({ op: 'get', id: projectId, owner: `${owner}x` }),
    (error) => status(error, 403),
  );
  await assert.rejects(
    service({ op: 'view', session: 'not-a-session' }),
    (error) => status(error, 401),
  );
  await assert.rejects(
    service({ op: 'invite', id: projectId, owner, rev: ownerState.rev, authorId: 'missing-author' }),
    (error) => status(error, 400),
  );

  ownerState = await service({
    op: 'change',
    id: projectId,
    owner,
    rev: ownerState.rev,
    command: { op: 'collect' },
  });
  current = ownerState.project;
  assert.equal(current.phase, 'collect');
  assert.equal(ownerState.rev, 2);

  const participants = [];
  for (const index of [0, 1, 2]) {
    participants.push(await inviteParticipant({
      service,
      messages,
      project: current,
      owner,
      ownerRev: ownerState.rev,
      index,
    }));
  }
  assert.equal(messages.filter((message) => message.subject.includes('论文作者确认')).length, 3);
  assert.equal(messages.length, 6, 'each invite and challenge should be captured');

  const ids = current.authors.map((author) => author.id);
  const proposedOrders = [ids, [ids[1], ids[0], ids[2]], [ids[0], ids[2], ids[1]]];
  for (const [index, participant] of participants.entries()) {
    const result = await service({
      op: 'vote',
      session: participant.session,
      round: current.round,
      ids: proposedOrders[index],
    });
    assert.deepEqual(result, { ok: true });
  }

  const hidden = await service({ op: 'get', id: projectId, owner });
  assert.equal(hidden.project.phase, 'collect');
  assert.deepEqual(hidden.project.proposals, [], 'owner does not see raw anonymous ballots while collecting');
  assert.deepEqual(hidden.project.used, [], 'owner does not see ballot identifiers while collecting');
  assert.equal(Object.hasOwn(hidden.project, 'participation'), false);

  await assert.rejects(
    service({ op: 'get', id: projectId, owner: participants[0].session }),
    (error) => status(error, 403),
  );
  await assert.rejects(
    service({
      op: 'vote',
      session: participants[0].session,
      round: current.round,
      ids: proposedOrders[0],
    }),
    (error) => status(error, 409),
  );

  ownerState = await service({
    op: 'change',
    id: projectId,
    owner,
    rev: ownerState.rev,
    command: { op: 'close' },
  });
  assert.equal(ownerState.project.phase, 'choose');
  assert.equal(ownerState.project.proposals.length, 3);
  const selected = ownerState.project.proposals[0];
  ownerState = await service({
    op: 'change',
    id: projectId,
    owner,
    rev: ownerState.rev,
    command: { op: 'choose', ids: selected },
  });
  current = ownerState.project;
  assert.equal(current.phase, 'review');

  const request = await service({ op: 'view', session: participants[0].session });
  assert.equal(request.request.id, participants[0].authorId);
  assert.equal(request.request.authors.length, 3);
  assert.equal(request.request.profile.contact, 'mei@example.org');
  assert.equal(request.request.authors.find((author) => author.corresponding).email, 'alex.wu@example.org');
  assert.equal(request.request.authors.find((author) => !author.corresponding).email, '');

  await assert.rejects(
    service({
      op: 'reply',
      session: participants[0].session,
      receipt: { type: 'cc.receipt', id: participants[1].authorId },
    }),
    (error) => status(error, 403),
  );

  const receipt = {
    type: 'cc.receipt',
    project: projectId,
    id: participants[0].authorId,
    rid: 'receipt-one',
    previous: '',
    order: 'yes',
    credit: 'yes',
    orderVersion: request.request.orderVersion,
    creditVersion: request.request.creditVersion,
    profile: { ...request.request.profile },
    note: '',
    at: new Date().toISOString(),
  };
  const replied = await service({ op: 'reply', session: participants[0].session, receipt });
  assert.equal(replied.ok, true);
  ownerState = await service({ op: 'get', id: projectId, owner });
  assert.equal(ownerState.project.responses[0].via, 'online');
  assert.equal(ownerState.project.responses[0].rid, 'receipt-one');

  await assert.rejects(
    service({ op: 'reply', session: participants[0].session, receipt }),
    (error) => status(error, 400),
  );
  const refreshedRequest = await service({ op: 'view', session: participants[0].session });
  const refreshed = {
    ...receipt,
    rid: 'receipt-two',
    previous: 'receipt-one',
    orderVersion: refreshedRequest.request.orderVersion,
    creditVersion: refreshedRequest.request.creditVersion,
    profile: { ...refreshedRequest.request.profile },
  };
  await service({ op: 'reply', session: participants[0].session, receipt: refreshed });
  ownerState = await service({ op: 'get', id: projectId, owner });
  assert.equal(ownerState.project.responses[0].rid, 'receipt-two');

  await service({
    op: 'revoke',
    id: projectId,
    owner,
    rev: ownerState.rev,
    authorId: participants[0].authorId,
  });
  await assert.rejects(
    service({ op: 'view', session: participants[0].session }),
    (error) => status(error, 401),
  );

  const latest = await service({ op: 'get', id: projectId, owner });
  await service({ op: 'delete', id: projectId, owner, rev: latest.rev });
  await assert.rejects(
    service({ op: 'get', id: projectId, owner }),
    (error) => status(error, 403),
  );
});

test('a fresh online project cannot be created twice', async () => {
  const { service } = createFixture();
  const project = model.sample();
  await service({ op: 'create', admin: ADMIN, project });
  await assert.rejects(
    service({ op: 'create', admin: ADMIN, project }),
    (error) => status(error, 409),
  );
});
