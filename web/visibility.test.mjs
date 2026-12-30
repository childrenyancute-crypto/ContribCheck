import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {makeModel} from './model.mjs';
import {createService} from '../server/service.mjs';
import * as engine from '../_build/js/debug/build/cli/cli.js';

const model = makeModel(engine);

function codeFrom(example) {
  const match = String(example).match(/\b\d{6}\b/);
  assert.ok(match, 'the preview mailbox should contain a six-digit code');
  return match[0];
}

function fixture() {
  const db = new DatabaseSync(':memory:');
  const project = model.sample();
  project.authors[0].sortKey = 'Lin, Mei';
  project.authors[0].orcid = '0000-0002-1825-0097';
  return {
    db,
    project,
    service: createService({
      db,
      origin: 'http://127.0.0.1:4179',
      preview: true,
    }),
  };
}

async function createAndLogIn(service, project, created, index) {
  const authorId = project.authors[index].id;
  const invitation = await service({
    op: 'invite',
    id: created.project.id,
    owner: created.owner,
    rev: created.rev,
    authorId,
  });
  const token = decodeURIComponent(invitation.link.split('#invite=')[1]);
  const challenge = await service({op: 'challenge', token});
  const verified = await service({
    op: 'verify',
    token,
    code: codeFrom(challenge.example),
  });
  return {authorId, session: verified.session};
}

function publicAuthorKeys(author) {
  return Object.keys(author).sort();
}

test('负责人看到完整项目，合作者只看到公共作者信息和自己的私密资料', async (t) => {
  const {db, project, service} = fixture();
  t.after(() => db.close());
  const created = await service({op: 'create', project});
  const participants = [];
  for (let index = 0; index < project.authors.length; index += 1) {
    participants.push(await createAndLogIn(service, project, created, index));
  }

  const mei = participants[0];
  const meiRequest = (await service({op: 'view', session: mei.session})).request;
  const pendingProfile = {
    ...meiRequest.profile,
    affiliations: ['Updated Private Lab'],
  };
  await service({
    op: 'reply',
    session: mei.session,
    receipt: {
      type: 'cc.receipt',
      project: created.project.id,
      id: mei.authorId,
      rid: 'pending-profile-change',
      previous: '',
      orderVersion: meiRequest.orderVersion,
      creditVersion: meiRequest.creditVersion,
      order: 'yes',
      credit: 'yes',
      note: 'Please use the updated affiliation.',
      profile: pendingProfile,
      at: new Date().toISOString(),
    },
  });

  const ownerView = await service({
    op: 'get',
    id: created.project.id,
    owner: created.owner,
  });
  assert.deepEqual(
    ownerView.project.authors.map((author) => author.contact),
    project.authors.map((author) => author.contact),
  );
  const pending = ownerView.project.responses.find((response) => response.id === mei.authorId);
  assert.equal(pending.note, 'Please use the updated affiliation.');
  assert.deepEqual(pending.change.affiliations, ['Updated Private Lab']);
  assert.equal(pending.via, 'online');

  for (const participant of participants) {
    const request = (await service({op: 'view', session: participant.session})).request;
    const own = project.authors.find((author) => author.id === participant.authorId);
    assert.equal(request.id, own.id);
    assert.equal(request.profile.contact, own.contact);
    assert.equal(request.profile.sortKey, own.sortKey);
    assert.equal(request.profile.orcid, own.orcid);
    assert.equal(Object.hasOwn(request, 'responses'), false);
    assert.equal(Object.hasOwn(request, 'proposals'), false);
    for (const author of request.authors) {
      assert.deepEqual(
        publicAuthorKeys(author),
        ['affiliations', 'corresponding', 'email', 'equal', 'family', 'given', 'id', 'roles'],
      );
      assert.equal(Object.hasOwn(author, 'contact'), false);
      assert.equal(Object.hasOwn(author, 'orcid'), false);
      assert.equal(Object.hasOwn(author, 'sortKey'), false);
      const source = project.authors.find((item) => item.id === author.id);
      assert.deepEqual(author.affiliations, source.affiliations);
      assert.deepEqual(author.roles, source.roles);
      assert.equal(author.email, source.corresponding ? source.email : '');
    }
  }
});

test('匿名排序页只有可公开的作者信息，没有联系人或历史回执', () => {
  const project = model.update(model.sample(), {op: 'collect'});
  const request = model.invite(project, project.authors[0].id, true);
  assert.equal(Object.hasOwn(request, 'id'), false);
  assert.equal(Object.hasOwn(request, 'profile'), false);
  assert.equal(Object.hasOwn(request, 'prior'), false);
  assert.equal(Object.hasOwn(request, 'responses'), false);
  assert.equal(Object.hasOwn(request, 'proposals'), false);
  const serialized = JSON.stringify(request);
  assert.doesNotMatch(serialized, /(?:mei|rui|alex)@example\.org/);
  assert.match(serialized, /alex\.wu@example\.org/);
  assert.doesNotMatch(serialized, /0000-0002-1825-0097/);
  for (const author of request.authors) {
    assert.deepEqual(
      publicAuthorKeys(author),
      ['affiliations', 'corresponding', 'email', 'equal', 'family', 'given', 'id', 'roles'],
    );
    assert.equal(Object.hasOwn(author, 'contact'), false);
    assert.equal(Object.hasOwn(author, 'orcid'), false);
    assert.equal(Object.hasOwn(author, 'sortKey'), false);
  }
});
