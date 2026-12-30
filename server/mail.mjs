const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

function messageError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function validateMessage(message) {
  if (!message || typeof message !== 'object') throw messageError('邮件参数不正确');
  const { to, subject, text } = message;
  if (typeof to !== 'string' || !to.trim() || CONTROL_CHARACTERS.test(to)) {
    throw messageError('收件人地址不正确');
  }
  if (typeof subject !== 'string' || !subject.trim() || CONTROL_CHARACTERS.test(subject)) {
    throw messageError('邮件主题不正确');
  }
  if (typeof text !== 'string' || !text || CONTROL_CHARACTERS.test(text.replaceAll('\n', '').replaceAll('\r', ''))) {
    throw messageError('邮件正文不正确');
  }
  if (to.length > 320 || subject.length > 240 || text.length > 20_000) {
    throw messageError('邮件内容过长');
  }
  return { to: to.trim(), subject: subject.trim(), text };
}

/**
 * Build a mail sender. SMTP is loaded only when send() is called, so importing
 * the online server does not force an SMTP dependency on offline users.
 *
 * The environment accepts SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER,
 * SMTP_PASSWORD and SMTP_FROM. CONTRIB_SMTP_* aliases are accepted too.
 * SMTP_PASSWORD is read from the environment and is never returned or logged.
 * TLS certificate verification is always enabled. For plain SMTP the
 * requireTLS flag upgrades the connection before credentials are sent.
 *
 * Tests and local adapters may pass an object with a `send` function as env.
 * It is returned after message validation and does not import nodemailer.
 */
export function createMailer(env = process.env) {
  if (env && typeof env.send === 'function') {
    return async (message) => {
      const safe = validateMessage(message);
      return env.send(safe);
    };
  }

  const value = (name) => env?.[`CONTRIB_${name}`] ?? env?.[name];
  const host = value('SMTP_HOST');
  const from = value('SMTP_FROM') || value('SMTP_USER');
  let transporterPromise;
  const transport = async () => {
    if (!host || !from) throw messageError('SMTP 尚未配置', 503);
    if (!transporterPromise) {
      transporterPromise = import('nodemailer').then((module) => {
        const nodemailer = module.default ?? module;
        const parsedPort = Number(value('SMTP_PORT') || 587);
        const secure = String(value('SMTP_SECURE') || '').toLowerCase() === 'true' || parsedPort === 465;
        return nodemailer.createTransport({
          host,
          port: Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 587,
          secure,
          requireTLS: !secure,
          auth: value('SMTP_USER') && value('SMTP_PASSWORD')
            ? { user: value('SMTP_USER'), pass: value('SMTP_PASSWORD') }
            : undefined,
          tls: { rejectUnauthorized: true },
        });
      }).catch((error) => {
        transporterPromise = undefined;
        if (error?.code === 'ERR_MODULE_NOT_FOUND') {
          throw messageError('未安装 nodemailer，无法发送邮件', 503);
        }
        throw messageError('邮件服务暂不可用', 503);
      });
    }
    return transporterPromise;
  };

  return async (message) => {
    const safe = validateMessage(message);
    try {
      const smtp = await transport();
      return smtp.sendMail({ ...safe, from });
    } catch (error) {
      if (error?.status) throw error;
      throw messageError('邮件发送失败，请稍后重试', 503);
    }
  };
}

/**
 * A deterministic in-memory adapter for tests and a local preview inbox.
 * Messages are kept only in the returned object and never written to disk.
 */
export function createMemoryMailer() {
  const messages = [];
  return Object.freeze({
    messages,
    send: async (message) => {
      messages.push(Object.freeze({ ...validateMessage(message) }));
      return { accepted: [message.to] };
    },
  });
}
