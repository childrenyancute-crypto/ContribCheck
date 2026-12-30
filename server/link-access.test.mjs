import test from 'node:test';
import assert from 'node:assert/strict';
import {createLinkAccess} from './link-access.mjs';

function invalidLink(action) {
  assert.throws(action, error => (
    error?.status === 401 && error.message === '邀请链接无效或已过期'
  ));
}

test('issues a cryptographically random link, isolates authors and expires it after seven days', () => {
  let time = 1_700_000_000_000;
  const access = createLinkAccess({now: () => time});
  const first = access.issue('paper-a', 'author-a');
  const second = access.issue('paper-a', 'author-b');
  const otherProject = access.issue('paper-b', 'author-a');
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.match(second, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
  assert.deepEqual(access.session(first), {projectId: 'paper-a', authorId: 'author-a'});
  assert.deepEqual(access.session(second), {projectId: 'paper-a', authorId: 'author-b'});
  assert.deepEqual(access.session(otherProject), {projectId: 'paper-b', authorId: 'author-a'});
  time += 7 * 24 * 60 * 60 * 1000;
  invalidLink(() => access.session(first));
  invalidLink(() => access.session(second));
});

test('reissuing a link revokes only the prior link for that author', () => {
  const access = createLinkAccess({now: () => 10});
  const oldLink = access.issue('paper', 'author');
  const peerLink = access.issue('paper', 'peer');
  const newLink = access.issue('paper', 'author');
  assert.notEqual(oldLink, newLink);
  invalidLink(() => access.session(oldLink));
  assert.deepEqual(access.session(newLink), {projectId: 'paper', authorId: 'author'});
  assert.deepEqual(access.session(peerLink), {projectId: 'paper', authorId: 'peer'});
});

test('revoke, purge and clear invalidate links without leaking token values', () => {
  const access = createLinkAccess({now: () => 10});
  const one = access.issue('p1', 'a1');
  const two = access.issue('p1', 'a2');
  const three = access.issue('p2', 'a1');
  assert.equal(access.revoke('p1', 'a1'), true);
  assert.equal(access.revoke('p1', 'a1'), false);
  invalidLink(() => access.session(one));
  assert.deepEqual(access.session(two), {projectId: 'p1', authorId: 'a2'});
  assert.equal(access.purge('p1'), 1);
  invalidLink(() => access.session(two));
  assert.deepEqual(access.session(three), {projectId: 'p2', authorId: 'a1'});
  assert.equal(access.clear(), 1);
  invalidLink(() => access.session(three));
  assert.equal(access.clear(), 0);
});

test('rejects malformed identifiers and never turns an invalid token into a session', () => {
  const access = createLinkAccess({now: () => 10});
  assert.throws(() => access.issue('', 'author'), /项目编号格式不正确/);
  assert.throws(() => access.issue('project', '\u0000'), /作者编号格式不正确/);
  invalidLink(() => access.session(''));
  invalidLink(() => access.session('this-is-not-a-link'));
  assert.throws(() => access.revoke('', 'author'), /项目编号格式不正确/);
  assert.throws(() => access.purge(''), /项目编号格式不正确/);
});
