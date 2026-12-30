import {
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_WAIT_MS = 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

function authError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function digest(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function equalDigest(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left, 'hex');
  const b = Buffer.from(right, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

function secret() {
  return randomBytes(32).toString('base64url');
}

function verificationCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

function clock(now) {
  const value = Number(now());
  if (!Number.isFinite(value)) throw authError('系统时间无效', 500);
  return Math.trunc(value);
}

function safeText(value, label, max = 240) {
  if (typeof value !== 'string') throw authError(`${label}格式不正确`);
  const text = value.trim();
  if (!text || text.length > max || /[\u0000-\u001f\u007f]/.test(text)) {
    throw authError(`${label}格式不正确`);
  }
  return text;
}

function project(value) {
  return safeText(value, '项目编号');
}

function author(value) {
  return safeText(value, '作者编号');
}

function email(value) {
  const text = safeText(value, '邮箱', 320);
  if (!/^[^\s@]+@[^\s@]+$/.test(text)) throw authError('邮箱格式不正确');
  return text;
}

function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Preserve the original failure. The database connection may already
      // have rolled the transaction back itself.
    }
    throw error;
  }
}

function schema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cc_auth_invites (
      invite_hash TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      email TEXT NOT NULL,
      issued_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked_at INTEGER,
      challenge_hash TEXT,
      challenge_sent_at INTEGER,
      challenge_expires_at INTEGER,
      challenge_attempts INTEGER NOT NULL DEFAULT 0,
      challenge_used_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS cc_auth_invites_project_author
      ON cc_auth_invites(project_id, author_id);
    CREATE TABLE IF NOT EXISTS cc_auth_sessions (
      session_hash TEXT PRIMARY KEY,
      invite_hash TEXT NOT NULL,
      project_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS cc_auth_sessions_project_author
      ON cc_auth_sessions(project_id, author_id);
  `);
}

function activeInvite(row, at) {
  if (!row || row.revoked_at !== null && row.revoked_at !== undefined) {
    throw authError('邀请链接无效或已过期', 401);
  }
  if (Number(row.expires_at) <= at) throw authError('邀请链接无效或已过期', 401);
  return row;
}

/**
 * Create the small persistence layer used by the online confirmation flow.
 * The caller owns the DatabaseSync connection and the mail transport. Raw
 * invite, session and verification-code values are never written to SQLite.
 */
export function createAuth(db, { send, now = Date.now } = {}) {
  if (!db || typeof db.exec !== 'function' || typeof db.prepare !== 'function') {
    throw authError('需要一个 SQLite DatabaseSync 连接', 500);
  }
  if (typeof send !== 'function') throw authError('需要提供邮件发送函数', 500);
  if (typeof now !== 'function') throw authError('需要提供有效的时间函数', 500);
  schema(db);

  const getInvite = db.prepare(`
    SELECT invite_hash, project_id, author_id, email, issued_at, expires_at,
      revoked_at, challenge_hash, challenge_sent_at, challenge_expires_at,
      challenge_attempts, challenge_used_at
    FROM cc_auth_invites WHERE invite_hash = ?
  `);

  function issue(projectId, authorId, recipient) {
    const pid = project(projectId);
    const aid = author(authorId);
    const to = email(recipient);
    const issuedAt = clock(now);
    const invite = secret();
    const inviteHash = digest(invite);
    transaction(db, () => {
      db.prepare(`
        UPDATE cc_auth_invites SET revoked_at = ?
        WHERE project_id = ? AND author_id = ? AND revoked_at IS NULL
      `).run(issuedAt, pid, aid);
      db.prepare(`
        UPDATE cc_auth_sessions SET revoked_at = ?
        WHERE project_id = ? AND author_id = ? AND revoked_at IS NULL
      `).run(issuedAt, pid, aid);
      db.prepare(`
        INSERT INTO cc_auth_invites
          (invite_hash, project_id, author_id, email, issued_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(inviteHash, pid, aid, to, issuedAt, issuedAt + INVITE_TTL_MS);
    });
    return invite;
  }

  async function challenge(inviteToken) {
    if (typeof inviteToken !== 'string' || !inviteToken) {
      throw authError('邀请链接无效或已过期', 401);
    }
    const inviteHash = digest(inviteToken);
    const at = clock(now);
    const row = activeInvite(getInvite.get(inviteHash), at);
    if (row.challenge_sent_at !== null && row.challenge_sent_at !== undefined) {
      if (at - Number(row.challenge_sent_at) < RESEND_WAIT_MS) {
        throw authError('验证码发送过于频繁，请稍后重试', 429);
      }
    }
    const code = verificationCode();
    const codeHash = digest(code);
    transaction(db, () => {
      db.prepare(`
        UPDATE cc_auth_invites SET challenge_hash = ?, challenge_sent_at = ?,
          challenge_expires_at = ?, challenge_attempts = 0, challenge_used_at = NULL
        WHERE invite_hash = ? AND revoked_at IS NULL
      `).run(codeHash, at, at + CODE_TTL_MS, inviteHash);
    });
    try {
      await send({
        to: row.email,
        subject: 'ContribCheck 作者确认验证码',
        text: `你的 ContribCheck 作者确认码是 ${code}。\n验证码 10 分钟内有效，最多尝试 5 次。若非本人操作，请忽略此邮件。`,
      });
    } catch {
      try {
        db.prepare(`
          UPDATE cc_auth_invites SET challenge_hash = NULL,
            challenge_sent_at = NULL, challenge_expires_at = NULL,
            challenge_attempts = 0
          WHERE invite_hash = ? AND challenge_hash = ?
        `).run(inviteHash, codeHash);
      } catch {
        // Sending failures must not expose connection details to the caller.
      }
      throw authError('验证码发送失败，请稍后重试', 503);
    }
    return { sent: true, expiresAt: at + CODE_TTL_MS };
  }

  function verify(inviteToken, providedCode) {
    if (typeof inviteToken !== 'string' || !inviteToken) {
      throw authError('邀请链接无效或已过期', 401);
    }
    const inviteHash = digest(inviteToken);
    const at = clock(now);
    const row = activeInvite(getInvite.get(inviteHash), at);
    const challengeHash = row.challenge_hash;
    const challengeExpires = Number(row.challenge_expires_at || 0);
    if (!challengeHash || !challengeExpires) throw authError('请先获取验证码', 400);
    if (challengeExpires <= at) {
      db.prepare(`
        UPDATE cc_auth_invites SET challenge_hash = NULL,
          challenge_sent_at = NULL, challenge_expires_at = NULL,
          challenge_attempts = 0 WHERE invite_hash = ?
      `).run(inviteHash);
      throw authError('验证码已过期，请重新获取', 401);
    }
    const attempts = Number(row.challenge_attempts || 0);
    if (attempts >= MAX_CODE_ATTEMPTS) {
      throw authError('验证码尝试次数过多，请重新获取', 429);
    }
    const candidate = typeof providedCode === 'string' ? providedCode : '';
    if (!equalDigest(challengeHash, digest(candidate))) {
      const nextAttempts = attempts + 1;
      db.prepare(`
        UPDATE cc_auth_invites SET challenge_attempts = ? WHERE invite_hash = ?
      `).run(nextAttempts, inviteHash);
      throw authError(
        nextAttempts >= MAX_CODE_ATTEMPTS
          ? '验证码尝试次数过多，请重新获取'
          : '验证码不正确',
        nextAttempts >= MAX_CODE_ATTEMPTS ? 429 : 401,
      );
    }
    const session = secret();
    const sessionHash = digest(session);
    transaction(db, () => {
      const changed = db.prepare(`
        UPDATE cc_auth_invites SET challenge_hash = NULL,
          challenge_expires_at = NULL, challenge_attempts = 0, challenge_used_at = ?
        WHERE invite_hash = ? AND challenge_hash = ? AND revoked_at IS NULL
      `).run(at, inviteHash, challengeHash);
      if (Number(changed.changes) !== 1) throw authError('验证码已使用，请重新获取', 401);
      db.prepare(`
        UPDATE cc_auth_sessions SET revoked_at = ?
        WHERE invite_hash = ? AND revoked_at IS NULL
      `).run(at, inviteHash);
      db.prepare(`
        INSERT INTO cc_auth_sessions
          (session_hash, invite_hash, project_id, author_id, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        sessionHash,
        inviteHash,
        row.project_id,
        row.author_id,
        at,
        Math.min(at + SESSION_TTL_MS, Number(row.expires_at)),
      );
    });
    return session;
  }

  function session(sessionToken) {
    if (typeof sessionToken !== 'string' || !sessionToken) {
      throw authError('会话无效或已过期', 401);
    }
    const at = clock(now);
    const row = db.prepare(`
      SELECT project_id, author_id, expires_at, revoked_at
      FROM cc_auth_sessions WHERE session_hash = ?
    `).get(digest(sessionToken));
    if (!row || row.revoked_at !== null && row.revoked_at !== undefined || Number(row.expires_at) <= at) {
      throw authError('会话无效或已过期', 401);
    }
    return { projectId: row.project_id, authorId: row.author_id };
  }

  function revoke(projectId, authorId) {
    const pid = project(projectId);
    const aid = author(authorId);
    const at = clock(now);
    transaction(db, () => {
      db.prepare(`
        UPDATE cc_auth_invites SET revoked_at = ?
        WHERE project_id = ? AND author_id = ? AND revoked_at IS NULL
      `).run(at, pid, aid);
      db.prepare(`
        UPDATE cc_auth_sessions SET revoked_at = ?
        WHERE project_id = ? AND author_id = ? AND revoked_at IS NULL
      `).run(at, pid, aid);
    });
  }

  function purge(projectId) {
    const pid = project(projectId);
    transaction(db, () => {
      db.prepare(`
        DELETE FROM cc_auth_sessions WHERE project_id = ?
      `).run(pid);
      db.prepare(`
        DELETE FROM cc_auth_invites WHERE project_id = ?
      `).run(pid);
    });
  }

  return Object.freeze({ issue, challenge, verify, session, revoke, purge });
}

export const authTiming = Object.freeze({
  inviteTtlMs: INVITE_TTL_MS,
  sessionTtlMs: SESSION_TTL_MS,
  codeTtlMs: CODE_TTL_MS,
  resendWaitMs: RESEND_WAIT_MS,
  maxCodeAttempts: MAX_CODE_ATTEMPTS,
});
