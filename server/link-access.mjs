import {
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

const LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const INVALID_LINK_MESSAGE = '邀请链接无效或已过期';

function accessError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function identifier(value, label) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > 160 ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    throw accessError(`${label}格式不正确`);
  }
  return value.trim();
}

function digest(value) {
  return createHash('sha256').update(value, 'utf8').digest();
}

function digestKey(value) {
  return digest(value).toString('hex');
}

function sameDigest(left, right) {
  const a = Buffer.from(left, 'hex');
  const b = Buffer.from(right, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

function clock(now) {
  const value = Number(now());
  if (!Number.isFinite(value)) throw accessError('系统时间无效', 500);
  return Math.trunc(value);
}

function invalidLink() {
  throw accessError(INVALID_LINK_MESSAGE, 401);
}

/**
 * Keep short-lived author links in memory on the submitting author's machine.
 * The raw link is returned exactly once to the caller. Only its SHA-256 digest
 * is retained by this module, so a memory inspection of the index cannot be
 * used as a ready-to-click invitation. Reissuing a link invalidates the prior
 * link for the same project and author.
 */
export function createLinkAccess({ now = Date.now } = {}) {
  if (typeof now !== 'function') throw accessError('需要提供有效的时间函数', 500);

  const links = new Map();
  const byAuthor = new Map();

  function authorKey(projectId, authorId) {
    return `${projectId.length}:${projectId}\u0000${authorId}`;
  }

  function issue(projectId, authorId) {
    const project = identifier(projectId, '项目编号');
    const author = identifier(authorId, '作者编号');
    const key = authorKey(project, author);
    const previous = byAuthor.get(key);
    if (previous) links.delete(previous);

    const token = randomBytes(32).toString('base64url');
    const hash = digestKey(token);
    const issuedAt = clock(now);
    links.set(hash, {
      projectId: project,
      authorId: author,
      issuedAt,
      expiresAt: issuedAt + LINK_TTL_MS,
    });
    byAuthor.set(key, hash);
    return token;
  }

  function session(token) {
    if (typeof token !== 'string' || !token || token.length > 512) invalidLink();
    const supplied = digestKey(token);
    const record = links.get(supplied);
    if (!record || !sameDigest(supplied, digestKey(token))) invalidLink();
    if (record.expiresAt <= clock(now)) {
      links.delete(supplied);
      byAuthor.delete(authorKey(record.projectId, record.authorId));
      invalidLink();
    }
    return { projectId: record.projectId, authorId: record.authorId };
  }

  function revoke(projectId, authorId) {
    const project = identifier(projectId, '项目编号');
    const author = identifier(authorId, '作者编号');
    const key = authorKey(project, author);
    const hash = byAuthor.get(key);
    if (!hash) return false;
    byAuthor.delete(key);
    return links.delete(hash);
  }

  function purge(projectId) {
    const project = identifier(projectId, '项目编号');
    let removed = 0;
    for (const [key, hash] of byAuthor) {
      if (!key.startsWith(`${project.length}:${project}\u0000`)) continue;
      byAuthor.delete(key);
      if (links.delete(hash)) removed += 1;
    }
    return removed;
  }

  function clear() {
    const count = links.size;
    links.clear();
    byAuthor.clear();
    return count;
  }

  return Object.freeze({ issue, session, revoke, purge, clear });
}
