// Small, dependency-free message adapter for the bilingual interface.
// Business logic continues to keep its short Chinese messages as the source
// of truth. Unknown text is returned unchanged so user-entered names, titles,
// links and diagnostic values are never accidentally rewritten.
const CONTRIBCHECK_EN_MESSAGES = {
  '本机已有此项目，请从本机项目中打开': 'This manuscript is already saved. Open it under Projects',
  '已有项目开放采集，请先关闭': 'Stop the active collection first',
  '请先确定作者名单': 'Set the author list first',
  '删除前请先关闭采集': 'Stop collection before deleting this manuscript',
  '信息采集未开放': 'Collection is closed',
  '找不到此作者': 'Author not found',
  '编号无效': 'Invalid identifier',
  '请核对邮箱格式': 'Check the email address',
  '请逐行填写单位，最多 12 个': 'Enter affiliations one per line, up to 12',
  '请填写姓氏，单名作者可填全名': 'Enter a family name, or the full name for a single-name author',
  '无效的版本号': 'Invalid version number',
  '确认选项无效': 'Invalid confirmation option',
  '如有异议，请说明希望怎样修改': 'Explain the requested change when objecting',
  '请选择 ContribCheck 项目文件': 'Choose a ContribCheck project file',
  '作者或回执数异常，单项目最多 300 人': 'Invalid author or receipt count, up to 300 authors per project',
  '请填写论文标题': 'Enter a paper title',
  '请先添加作者': 'Add an author first',
  '请先处理此作者的资料修改': 'Resolve this author\'s profile change first',
  '提案数量已达团队人数，请核对是否重复提交': 'The proposal limit is reached. Check for duplicate submissions',
  '回执不属于本项目或尚在征集': 'This receipt belongs to another project, or collection is still open',
  '已收到这份回执': 'This receipt has already been received',
  '已有较新的回执，请重新获取确认页，旧回执不会覆盖新意见': 'A newer receipt exists. Reopen the confirmation page; an older receipt cannot replace it',
  '回执版本已过期，请按当前版本重新确认': 'This receipt is outdated. Confirm the current version',
  '负责人尚未处理上次的资料变更': 'The owner has not reviewed the previous profile change',
  '请填写所属单位，独立研究者可填写 Independent researcher': 'Enter an affiliation. Independent researchers may enter “Independent researcher”',
  '没有待处理的资料': 'No profile change is pending',
  '未识别的操作': 'Unknown operation',
  '请先开始征集': 'Start a collection round first',
  '待确定排序草案': 'Order draft needs selection',
  '尚未指定通讯作者': 'No corresponding author selected',
  '有待审核的资料变更': 'A profile change is pending review',
  '尚未全员确认署名和贡献': 'Not all authors have confirmed the byline and contributions',
  '访问凭证无效': 'Invalid access credential',
  '正式服务需要 HTTPS、管理口令和邮件配置': 'Production service requires HTTPS, an admin key, and mail settings',
  '项目过大，请减少附件或人数': 'Project is too large. Reduce attachments or authors',
  '已有更新，请刷新后重试': 'The project changed. Refresh and try again',
  '操作过于频繁，请稍后再试': 'Too many requests. Try again later',
  '该项目已在线，请使用原管理凭证打开': 'This project is already online. Use its original admin credential',
  '请先选定草案': 'Select an order draft first',
  '验证邮箱须由负责人更改并重新邀请': 'The owner must change the verification email and send a new invitation',
  '请先填写作者的邀请邮箱': 'Enter the author\'s invitation email first',
  '同一个邀请邮箱不能代表多位作者': 'One invitation email cannot represent multiple authors',
  '邀请邮件发送失败，请核对发信配置并重新邀请': 'Invitation mail failed. Check mail settings and invite again',
  '访问地址不符': 'Host does not match',
  '找不到该路径': 'Path not found',
  '仅允许同站请求': 'Same-origin requests only',
  '请求超过上限': 'Request exceeds the limit',
  '无效请求': 'Invalid request',
  '服务暂时不可用，请稍后再试': 'Service unavailable. Try again later',
  '系统时间无效': 'Invalid system time',
  '邮箱格式不正确': 'Invalid email address',
  '邀请链接无效或已过期': 'Invitation link is invalid or expired',
  '需要一个 SQLite DatabaseSync 连接': 'A SQLite DatabaseSync connection is required',
  '需要提供邮件发送函数': 'A mail sender function is required',
  '需要提供有效的时间函数': 'A valid clock function is required',
  '验证码发送过于频繁，请稍后重试': 'The code was sent too recently. Try again later',
  '请先获取验证码': 'Request a code first',
  '验证码已过期，请重新获取': 'The code has expired. Request a new one',
  '验证码尝试次数过多，请重新获取': 'Too many code attempts. Request a new one',
  '验证码不正确': 'Incorrect code',
  '验证码已使用，请重新获取': 'The code has already been used. Request a new one',
  '会话无效或已过期': 'Session is invalid or expired',
  '邮件参数不正确': 'Invalid mail parameters',
  '收件人地址不正确': 'Invalid recipient address',
  '邮件主题不正确': 'Invalid mail subject',
  '邮件正文不正确': 'Invalid mail body',
  '邮件内容过长': 'Mail content is too long',
  'SMTP 尚未配置': 'SMTP is not configured',
  '未安装 nodemailer，无法发送邮件': 'Nodemailer is not installed; mail cannot be sent',
  '邮件服务暂不可用': 'Mail service is unavailable',
  '邮件发送失败，请稍后重试': 'Mail delivery failed. Try again later',
  '负责人草案': 'Owner draft',
  '姓氏字母序草案': 'Alphabetical surname draft',
  '无人提案 · 姓氏字母序草案': 'No proposals · alphabetical surname draft',
  '匿名征集草案': 'Anonymous collection draft',
  '本机演练 · 不发邮件 · 关闭后清空在线测试数据': 'Local rehearsal · no mail · test data is cleared on exit',
  'ContribCheck 作者确认验证码': 'ContribCheck author confirmation code',
  'template must be revtex, elsevier, springer, ieee, aas, or article': 'Template must be revtex, elsevier, springer, ieee, aas, or article',
  'input is not valid JSON': 'Input is not valid JSON',
  'input does not match the author record format': 'Input does not match the author record format',
  'authors must not be empty': 'Authors must not be empty',
  'invalid JSON input': 'Invalid JSON input',
  'at least one author is required': 'At least one author is required',
  'each author needs an id and family name; given name may be empty': 'Each author needs an ID and family name; given name may be empty',
  'author ids must be unique': 'Author IDs must be unique',
  'proposal must contain every author exactly once': 'A proposal must contain every author exactly once',
  'proposal contains an unknown author id': 'A proposal contains an unknown author ID',
  'proposal contains a duplicate author id': 'A proposal contains a duplicate author ID',
  'proposal is missing an author id': 'A proposal is missing an author ID',
  'response contains an unknown author id': 'A response contains an unknown author ID',
  'response contains a duplicate author id': 'A response contains a duplicate author ID',
  'response contains an invalid vote': 'A response contains an invalid vote',
};

function localizedMessage(text, lang = 'zh') {
  const value = String(text ?? '');
  if (lang !== 'en') return value;
  if (Object.prototype.hasOwnProperty.call(CONTRIBCHECK_EN_MESSAGES, value)) {
    return CONTRIBCHECK_EN_MESSAGES[value];
  }

  // Keep the person-entered name intact while translating the fixed suffix.
  const issue = value.match(/^(.+?) (缺贡献角色|缺单位|缺公开邮箱|与他人重复使用同一 ORCID)$/);
  if (issue) {
    const suffix = {
      缺贡献角色: 'needs a contribution role',
      缺单位: 'needs an affiliation',
      缺公开邮箱: 'needs a public email',
      '与他人重复使用同一 ORCID': 'shares an ORCID with another author',
    }[issue[2]];
    return `${issue[1]} ${suffix}`;
  }

  const label = value.match(/^(.+)格式不正确$/);
  if (label) return `Invalid ${label[1].replace(/邀请令牌|会话令牌|验证码/g, match => ({邀请令牌: 'invitation token', 会话令牌: 'session token', 验证码: 'verification code'})[match])}`;

  const code = value.match(/^你的 ContribCheck 作者确认码是 (\d{6})。\n验证码 10 分钟内有效，最多尝试 5 次。若非本人操作，请忽略此邮件。$/);
  if (code) return `Your ContribCheck author confirmation code is ${code[1]}.\nThe code is valid for 10 minutes, with up to 5 attempts. If you did not request it, ignore this email.`;

  const invite = value.match(/^请核对论文《([\s\S]*?)》的署名及贡献。打开以下专属链接后，请使用此邮箱接收验证码。链接有效期 7 天，请勿转发。\n\n([\s\S]*?)\n\n如果你不认识此项目，请忽略此邮件。$/);
  if (invite) return `Review the byline and contributions for “${invite[1]}”. Open the private link below and use this email to receive a verification code. The link is valid for 7 days. Do not forward it.\n\n${invite[2]}\n\nIf you do not recognize this project, ignore this email.`;

  return value;
}
