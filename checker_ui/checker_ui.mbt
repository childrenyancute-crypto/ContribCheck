///|
/// Browser-facing presentation helpers for the standalone checker.
///
/// The checker itself returns JSON.  This package only turns that JSON into
/// escaped, bilingual HTML fragments; event listeners and file operations stay
/// in the browser adapter.
fn prop(j : Json, key : String) -> Json {
  match j {
    Object(o) => o.get(key).unwrap_or(@json.null)
    _ => @json.null
  }
}

///|
fn text(j : Json) -> String {
  match j {
    String(value) => value
    Number(_) => j.stringify()
    _ => ""
  }
}

///|
fn str(j : Json, key : String) -> String {
  text(prop(j, key))
}

///|
fn items(j : Json, key : String) -> Array[Json] {
  match prop(j, key) {
    Array(values) => values
    _ => []
  }
}

///|
fn value_items(j : Json) -> Array[Json] {
  match j {
    Array(values) => values
    _ => []
  }
}

///|
fn esc(value : String) -> String {
  value
  .replace_all(old="&", new="&amp;")
  .replace_all(old="<", new="&lt;")
  .replace_all(old=">", new="&gt;")
  .replace_all(old="\"", new="&quot;")
  .replace_all(old="'", new="&#39;")
}

///|
/// Return the text between two fixed markers, preserving the middle exactly.
fn between(text : String, prefix : String, suffix : String) -> String? {
  if !text.has_prefix(prefix) || !text.has_suffix(suffix) {
    return None
  }
  let parts = text.split(prefix).to_array()
  if parts.length() < 2 {
    return None
  }
  let middle = parts[1].to_owned()
  let tail = middle.split(suffix).to_array()
  if tail.is_empty() {
    None
  } else {
    Some(tail[0].to_owned())
  }
}

///|
fn six_digits(value : String) -> Bool {
  let chars = value.to_array()
  if chars.length() != 6 {
    return false
  }
  for ch in chars {
    let code = ch.to_int()
    if code < 48 || code > 57 {
      return false
    }
  }
  true
}

///|
/// Translate messages whose fixed part surrounds a user-entered value.
fn dynamic_localize(text : String) -> String {
  let suffixes = [
    ("缺贡献角色", "needs a contribution role"),
    ("缺单位", "needs an affiliation"),
    ("缺公开邮箱", "needs a public email"),
    ("与他人重复使用同一 ORCID", "shares an ORCID with another author"),
  ]
  for pair in suffixes {
    let (zh, en) = pair
    let marker = " " + zh
    if text.has_suffix(marker) {
      let parts = text.split(marker).to_array()
      if parts.length() > 1 {
        return parts[0].to_owned() + " " + en
      }
    }
  }
  if text.has_suffix("格式不正确") {
    let parts = text.split("格式不正确").to_array()
    if parts.length() > 1 {
      let label = parts[0]
        .to_owned()
        .replace_all(old="邀请令牌", new="invitation token")
        .replace_all(old="会话令牌", new="session token")
        .replace_all(old="验证码", new="verification code")
      return "Invalid " + label
    }
  }
  match
    between(
      text, "你的 ContribCheck 作者确认码是 ", "。\n验证码 10 分钟内有效，最多尝试 5 次。若非本人操作，请忽略此邮件。",
    ) {
    Some(code) =>
      if six_digits(code) {
        return "Your ContribCheck author confirmation code is " +
          code +
          ".\nThe code is valid for 10 minutes, with up to 5 attempts. If you did not request it, ignore this email."
      }
    None => ()
  }
  let invite_prefix = "请核对论文《"
  let invite_suffix = "》的署名及贡献。打开以下专属链接后，请使用此邮箱接收验证码。链接有效期 7 天，请勿转发。"
  if text.has_prefix(invite_prefix) {
    let tail = text.split(invite_prefix).to_array()
    if tail.length() > 1 {
      let sections = tail[1].to_owned().split(invite_suffix).to_array()
      if sections.length() > 1 {
        let body = sections[1].to_owned().split("\n\n").to_array()
        if body.length() > 2 {
          return "Review the byline and contributions for “" +
            sections[0].to_owned() +
            "”. Open the private link below and use this email to receive a verification code. The link is valid for 7 days. Do not forward it.\n\n" +
            body[1].to_owned() +
            "\n\nIf you do not recognize this project, ignore this email."
        }
      }
    }
  }
  text
}

///|
/// Translate the fixed checker vocabulary.  Values that come from a person,
/// such as a name or a role hint, are deliberately returned unchanged.
pub fn localize(text : String, lang : String) -> String {
  if text == "baselineHint" {
    return ""
  }
  let key_text = match text {
    "missing_id" => "缺少作者编号"
    "missing_name" => "缺少作者姓名"
    "missing_role" => "缺少贡献角色"
    "unknown_role" => "无法识别的角色名称"
    "duplicate_role" => "同一作者重复分配角色"
    "same_name" => "同名作者使用了不同编号"
    "conflicting_name" => "同一编号对应多个姓名"
    "empty_sheet" => "表格为空"
    "missing_header" => "缺少表头"
    "invalid_header" => "表头不符合要求"
    "malformed_csv" => "CSV 或 TSV 格式错误"
    "wrong_columns" => "列数不正确"
    "multiline_cell" => "单元格含有换行"
    "input_too_large" => "输入文件过大"
    "too_many_rows" => "数据行数超过上限"
    "cell_too_large" => "单元格内容过长"
    "engine_unavailable" => "校验引擎未加载"
    "engine_error" => "校验引擎运行异常"
    "invalid_result" => "校验结果无效"
    "file_encoding" => "未导入新文件"
    "engineDetail" =>
      "当前页面尚未嵌入校验引擎，请打开打包后的离线页面。"
    "invalidDetail" => "校验引擎没有返回可识别的结果。"
    "errorDetail" => "校验引擎返回异常，未生成声明。"
    "noIssues" => "没有发现问题。"
    "continueCheck" => "可以继续检查声明和角色分配。"
    "noPeople" => "暂无可展示的作者。"
    "noRoles" => "暂无按角色汇总。"
    "waitingEngine" => "等待引擎"
    "readyEngine" => "MoonBit 引擎已就绪"
    "rows" => "行"
    "chars" => "字符"
    "baselineOpen" => "对比暂停，请检查当前表格。"
    "baselineDiff" => "与对照稿的差异"
    "baselineSame" => "与对照稿一致"
    "missingStatement" => "修正错误后可导出。"
    "confirmHint" => "请与合作者核实分工"
    "promptHint" => "请确认提示后再提交"
    "errors" => "个错误"
    "warnings" => "条提醒"
    "line" => "第"
    "table" => "表格"
    "firstLine" => "首次出现在第"
    "suggest" => "是否想写"
    "previous" => "此前登记为"
    "otherId" => "另一位作者的编号为"
    "checkData" => "需要检查的数据"
    "checkOriginal" => "请核对原表"
    "copied" => "已复制"
    "copyFailed" => "复制失败"
    "copy" => "复制"
    "download" => "下载"
    "valid" => "校验通过"
    "needs" => "需要处理"
    "hasHint" => "有提示"
    "input-title" => "贡献表"
    "input-note" => "CSV / TSV · id,name,role"
    "file-label" => "导入"
    "load-ok" => "正确示例"
    "load-error" => "有误示例"
    "clear-input" => "清空"
    "draft-title" => "两稿对比"
    "result-title" => "审阅结果"
    "remember" => "设为对照稿"
    "forget" => "清除对照稿"
    "by-person-label" => "按作者"
    "by-role-label" => "按角色"
    "reference-label" => "14 个 CRediT 角色"
    "fileTooLarge" => "文件过大。"
    "fileEncodingHint" => "请检查 UTF-8 编码。"
    _ => ""
  }
  if key_text != "" {
    return localize(key_text, lang)
  }
  if lang != "en" {
    return text
  }
  match text {
    "缺少作者编号" => "Missing author ID"
    "缺少作者姓名" => "Missing author name"
    "缺少贡献角色" => "Missing contribution role"
    "无法识别的角色名称" => "Unknown role"
    "同一作者重复分配角色" => "Duplicate role for this author"
    "同名作者使用了不同编号" => "Same name with different IDs"
    "同一编号对应多个姓名" => "One ID has multiple names"
    "表格为空" => "Empty table"
    "缺少表头" => "Missing header"
    "表头不符合要求" => "Invalid header"
    "CSV 或 TSV 格式错误" => "Malformed CSV or TSV"
    "列数不正确" => "Wrong number of columns"
    "单元格含有换行" => "Cell contains a line break"
    "输入文件过大" => "Input file is too large"
    "数据行数超过上限" => "Too many rows"
    "单元格内容过长" => "Cell is too long"
    "校验引擎未加载" => "Checker not loaded"
    "校验引擎运行异常" => "Checker error"
    "校验结果无效" => "Invalid checker result"
    "未导入新文件" => "No new file imported"
    "当前页面尚未嵌入校验引擎，请打开打包后的离线页面。" =>
      "The checker is not embedded. Open the built offline page."
    "校验引擎没有返回可识别的结果。" =>
      "The checker returned an unreadable result."
    "校验引擎返回异常，未生成声明。" =>
      "The checker failed and no statement was generated."
    "没有发现问题。" => "No issues found."
    "可以继续检查声明和角色分配。" =>
      "You can continue reviewing roles."
    "暂无可展示的作者。" => "No authors to show."
    "暂无按角色汇总。" => "No role summary."
    "等待引擎" => "Waiting for engine"
    "MoonBit 引擎已就绪" => "MoonBit engine ready"
    "行" => "rows"
    "字符" => "chars"
    "对比暂停，请检查当前表格。" =>
      "Comparison paused. Check the current table."
    "与对照稿的差异" => "Changes from baseline"
    "与对照稿一致" => "No changes from baseline"
    "修正错误后可导出。" => "Correct errors to export."
    "请与合作者核实分工" => "Confirm roles with co-authors"
    "请确认提示后再提交" => "Review the hints before submitting"
    "个错误" => "errors"
    "条提醒" => "warnings"
    "第" => "Line"
    "表格" => "Table"
    "首次出现在第" => "First seen on line"
    "是否想写" => "Did you mean"
    "此前登记为" => "Previously"
    "另一位作者的编号为" => "Other author ID"
    "需要检查的数据" => "Check this data"
    "请核对原表" => "Review the source table"
    "已复制" => "Copied"
    "复制失败" => "Copy failed"
    "复制" => "Copy"
    "下载" => "Download"
    "校验通过" => "Valid"
    "需要处理" => "Needs review"
    "有提示" => "Has hints"
    "贡献表" => "Contribution table"
    "导入" => "Import"
    "正确示例" => "Valid sample"
    "有误示例" => "Error sample"
    "清空" => "Clear"
    "两稿对比" => "Compare drafts"
    "审阅结果" => "Review"
    "设为对照稿" => "Set baseline"
    "清除对照稿" => "Clear baseline"
    "按作者" => "By author"
    "按角色" => "By role"
    "14 个 CRediT 角色" => "14 CRediT roles"
    "文件过大。" => "File too large."
    "请检查 UTF-8 编码。" => "Check the UTF-8 encoding."
    "本机已有此项目，请从本机项目中打开" =>
      "This manuscript is already saved. Open it under Projects"
    "已有项目开放采集，请先关闭" =>
      "Stop the active collection first"
    "请先确定作者名单" => "Set the author list first"
    "删除前请先关闭采集" =>
      "Stop collection before deleting this manuscript"
    "信息采集未开放" => "Collection is closed"
    "找不到此作者" => "Author not found"
    "编号无效" => "Invalid identifier"
    "请核对邮箱格式" => "Check the email address"
    "请逐行填写单位，最多 12 个" =>
      "Enter affiliations one per line, up to 12"
    "请填写姓氏，单名作者可填全名" =>
      "Enter a family name, or the full name for a single-name author"
    "无效的版本号" => "Invalid version number"
    "确认选项无效" => "Invalid confirmation option"
    "如有异议，请说明希望怎样修改" =>
      "Explain the requested change when objecting"
    "请选择 ContribCheck 项目文件" =>
      "Choose a ContribCheck project file"
    "作者或回执数异常，单项目最多 300 人" =>
      "Invalid author or receipt count, up to 300 authors per project"
    "请填写论文标题" => "Enter a paper title"
    "请先添加作者" => "Add an author first"
    "请先处理此作者的资料修改" =>
      "Resolve this author's profile change first"
    "提案数量已达团队人数，请核对是否重复提交" =>
      "The proposal limit is reached. Check for duplicate submissions"
    "回执不属于本项目或尚在征集" =>
      "This receipt belongs to another project, or collection is still open"
    "已收到这份回执" => "This receipt has already been received"
    "已有较新的回执，请重新获取确认页，旧回执不会覆盖新意见" =>
      "A newer receipt exists. Reopen the confirmation page; an older receipt cannot replace it"
    "回执版本已过期，请按当前版本重新确认" =>
      "This receipt is outdated. Confirm the current version"
    "负责人尚未处理上次的资料变更" =>
      "The owner has not reviewed the previous profile change"
    "请填写所属单位，独立研究者可填写 Independent researcher" =>
      "Enter an affiliation. Independent researchers may enter “Independent researcher”"
    "没有待处理的资料" => "No profile change is pending"
    "未识别的操作" => "Unknown operation"
    "请先开始征集" => "Start a collection round first"
    "待确定排序草案" => "Order draft needs selection"
    "尚未指定通讯作者" => "No corresponding author selected"
    "有待审核的资料变更" => "A profile change is pending review"
    "尚未全员确认署名和贡献" =>
      "Not all authors have confirmed the byline and contributions"
    "访问凭证无效" => "Invalid access credential"
    "正式服务需要 HTTPS、管理口令和邮件配置" =>
      "Production service requires HTTPS, an admin key, and mail settings"
    "项目过大，请减少附件或人数" =>
      "Project is too large. Reduce attachments or authors"
    "已有更新，请刷新后重试" =>
      "The project changed. Refresh and try again"
    "操作过于频繁，请稍后再试" =>
      "Too many requests. Try again later"
    "该项目已在线，请使用原管理凭证打开" =>
      "This project is already online. Use its original admin credential"
    "请先选定草案" => "Select an order draft first"
    "验证邮箱须由负责人更改并重新邀请" =>
      "The owner must change the verification email and send a new invitation"
    "请先填写作者的邀请邮箱" =>
      "Enter the author's invitation email first"
    "同一个邀请邮箱不能代表多位作者" =>
      "One invitation email cannot represent multiple authors"
    "邀请邮件发送失败，请核对发信配置并重新邀请" =>
      "Invitation mail failed. Check mail settings and invite again"
    "访问地址不符" => "Host does not match"
    "找不到该路径" => "Path not found"
    "仅允许同站请求" => "Same-origin requests only"
    "请求超过上限" => "Request exceeds the limit"
    "无效请求" => "Invalid request"
    "服务暂时不可用，请稍后再试" =>
      "Service unavailable. Try again later"
    "系统时间无效" => "Invalid system time"
    "邮箱格式不正确" => "Invalid email address"
    "邀请链接无效或已过期" => "Invitation link is invalid or expired"
    "需要一个 SQLite DatabaseSync 连接" =>
      "A SQLite DatabaseSync connection is required"
    "需要提供邮件发送函数" => "A mail sender function is required"
    "需要提供有效的时间函数" => "A valid clock function is required"
    "验证码发送过于频繁，请稍后重试" =>
      "The code was sent too recently. Try again later"
    "请先获取验证码" => "Request a code first"
    "验证码已过期，请重新获取" =>
      "The code has expired. Request a new one"
    "验证码尝试次数过多，请重新获取" =>
      "Too many code attempts. Request a new one"
    "验证码不正确" => "Incorrect code"
    "验证码已使用，请重新获取" =>
      "The code has already been used. Request a new one"
    "会话无效或已过期" => "Session is invalid or expired"
    "邮件参数不正确" => "Invalid mail parameters"
    "收件人地址不正确" => "Invalid recipient address"
    "邮件主题不正确" => "Invalid mail subject"
    "邮件正文不正确" => "Invalid mail body"
    "邮件内容过长" => "Mail content is too long"
    "SMTP 尚未配置" => "SMTP is not configured"
    "未安装 nodemailer，无法发送邮件" =>
      "Nodemailer is not installed; mail cannot be sent"
    "邮件服务暂不可用" => "Mail service is unavailable"
    "邮件发送失败，请稍后重试" =>
      "Mail delivery failed. Try again later"
    "负责人草案" => "Owner draft"
    "姓氏字母序草案" => "Alphabetical surname draft"
    "无人提案 · 姓氏字母序草案" =>
      "No proposals · alphabetical surname draft"
    "匿名征集草案" => "Anonymous collection draft"
    "本机演练 · 不发邮件 · 关闭后清空在线测试数据" =>
      "Local rehearsal · no mail · test data is cleared on exit"
    "ContribCheck 作者确认验证码" =>
      "ContribCheck author confirmation code"
    "template must be revtex, elsevier, springer, ieee, aas, or article" =>
      "Template must be revtex, elsevier, springer, ieee, aas, or article"
    "input is not valid JSON" => "Input is not valid JSON"
    "input does not match the author record format" =>
      "Input does not match the author record format"
    "authors must not be empty" => "Authors must not be empty"
    "invalid JSON input" => "Invalid JSON input"
    "at least one author is required" => "At least one author is required"
    "each author needs an id and family name; given name may be empty" =>
      "Each author needs an ID and family name; given name may be empty"
    "author ids must be unique" => "Author IDs must be unique"
    "proposal must contain every author exactly once" =>
      "A proposal must contain every author exactly once"
    "proposal contains an unknown author id" =>
      "A proposal contains an unknown author ID"
    "proposal contains a duplicate author id" =>
      "A proposal contains a duplicate author ID"
    "proposal is missing an author id" => "A proposal is missing an author ID"
    "response contains an unknown author id" =>
      "A response contains an unknown author ID"
    "response contains a duplicate author id" =>
      "A response contains a duplicate author ID"
    "response contains an invalid vote" => "A response contains an invalid vote"
    _ => dynamic_localize(text)
  }
}

///|
fn issue_label(code : String, lang : String) -> String {
  let zh = match code {
    "missing_id" => "缺少作者编号"
    "missing_name" => "缺少作者姓名"
    "missing_role" => "缺少贡献角色"
    "unknown_role" => "无法识别的角色名称"
    "duplicate_role" => "同一作者重复分配角色"
    "same_name" => "同名作者使用了不同编号"
    "conflicting_name" => "同一编号对应多个姓名"
    "empty_sheet" => "表格为空"
    "missing_header" => "缺少表头"
    "invalid_header" => "表头不符合要求"
    "malformed_csv" => "CSV 或 TSV 格式错误"
    "wrong_columns" => "列数不正确"
    "multiline_cell" => "单元格含有换行"
    "input_too_large" => "输入文件过大"
    "too_many_rows" => "数据行数超过上限"
    "cell_too_large" => "单元格内容过长"
    "engine_unavailable" => "校验引擎未加载"
    "engine_error" => "校验引擎运行异常"
    "invalid_result" => "校验结果无效"
    "file_encoding" => "未导入新文件"
    _ => "需要检查的数据"
  }
  localize(zh, lang)
}

///|
fn issue_detail(code : String, detail : String, lang : String) -> String {
  if detail == "" {
    return ""
  }
  let prefix = match code {
    "duplicate_role" =>
      localize("首次出现在第", lang) +
      " " +
      detail +
      (if lang == "en" { "" } else { " 行" })
    "unknown_role" => localize("是否想写", lang) + " " + detail
    "conflicting_name" => localize("此前登记为", lang) + " " + detail
    "same_name" => localize("另一位作者的编号为", lang) + " " + detail
    _ => detail
  }
  " · " + prefix
}

///|
fn render_issues(values : Array[Json], lang : String) -> String {
  if values.is_empty() {
    return ""
  }
  values
  .map(issue => {
    let code = str(issue, "code")
    let detail = str(issue, "detail")
    let line = str(issue, "line")
    let warning = str(issue, "severity") == "warning"
    let class_name = if warning { "issue warning" } else { "issue" }
    let line_label = if line == "" || line == "0" {
      localize("表格", lang)
    } else if lang == "en" {
      "Line " + line
    } else {
      "第 " + line + " 行"
    }
    let focus = if line == "" || line == "0" {
      ""
    } else {
      " data-focus-line=\"" + esc(line) + "\""
    }
    (
      $|<button type="button" class="\{class_name}"\{focus}><span class="issue-line">\{esc(line_label)}</span><span><span class="issue-code">\{esc(issue_label(code,lang))}</span><span class="issue-detail">\{esc(issue_detail(code,detail,lang))}</span></span><span class="issue-arrow">\{if focus == "" { "" } else { "↗" }}</span></button>
    )
  })
  .join("")
}

///|
fn render_people(values : Array[Json], lang : String) -> String {
  if values.is_empty() {
    return (
      $|<div class="empty-state">\{esc(localize("暂无可展示的作者。",lang))}</div>
    )
  }
  values
  .map(person => {
    let roles = items(person, "roles").map(text).join(" · ")
    let shown_roles = if roles == "" {
      localize("缺少贡献角色", lang)
    } else {
      roles
    }
    (
      $|<div class="person-card"><span class="person-id">\{esc(str(person,"id"))}</span><span class="person-name">\{esc(str(person,"name"))}</span><span class="person-roles">\{esc(shown_roles)}</span></div>
    )
  })
  .join("")
}

///|
fn render_roles(values : Array[Json], lang : String) -> String {
  if values.is_empty() {
    return (
      $|<div class="empty-state">\{esc(localize("暂无按角色汇总。",lang))}</div>
    )
  }
  values
  .map(group => {
    let ids = items(group, "ids")
      .map(text)
      .join(if lang == "en" { ", " } else { "、" })
    (
      $|<div class="role-line"><span class="role-name">\{esc(str(group,"label"))}</span><span class="role-people">\{esc(ids)}</span></div>
    )
  })
  .join("")
}

///|
fn render_catalog(values : Array[Json], lang : String) -> String {
  let rows = values.map(role => {
    let zh = if lang == "zh" { esc(str(role, "zh")) } else { "" }
    (
      $|<div class="catalog-line"><span class="catalog-en">\{esc(str(role, "label"))}</span><span class="catalog-zh">\{zh}</span><span class="catalog-id">\{esc(str(role, "uuid"))}</span></div>
    )
  })
  rows.join("")
}

///|
fn render_statement(value : String) -> String {
  (
    $|<span class="moonbit-statement">\{esc(value)}</span>
  )
}

///|
/// Render one checker region or, when no `kind` is supplied, a complete
/// fragment containing all regions.  The browser adapter may insert each
/// region into its existing DOM nodes, keeping clipboard/download behaviour
/// and line focusing in JavaScript.
pub fn render(input : String) -> String {
  let root = @json.parse(input) catch { _ => return "" }
  let lang = match str(root, "lang") {
    "en" => "en"
    _ => "zh"
  }
  let kind = str(root, "kind")
  if kind == "comparison" {
    return comparison(prop(root, "value"), lang == "en")
  }
  if kind == "stats" {
    return stats(prop(root, "value"), lang == "en")
  }
  if kind == "issues" {
    return render_issues(value_items(prop(root, "value")), lang)
  }
  if kind == "people" {
    return render_people(value_items(prop(root, "value")), lang)
  }
  if kind == "roles" {
    return render_roles(value_items(prop(root, "value")), lang)
  }
  if kind == "catalog" {
    return render_catalog(value_items(prop(root, "value")), lang)
  }
  if kind == "statement" {
    return render_statement(text(prop(root, "value")))
  }
  let issues = render_issues(items(root, "issues"), lang)
  let people = render_people(items(root, "people"), lang)
  let roles = render_roles(items(root, "by_role"), lang)
  let catalog = render_catalog(items(root, "catalog"), lang)
  let statement = render_statement(str(root, "statement"))
  (
    $|<div data-checker-view="moonbit"><div data-checker-region="issues">\{issues}</div><div data-checker-region="statement">\{statement}</div><div data-checker-region="people">\{people}</div><div data-checker-region="roles">\{roles}</div><div data-checker-region="catalog">\{catalog}</div></div>
  )
}
