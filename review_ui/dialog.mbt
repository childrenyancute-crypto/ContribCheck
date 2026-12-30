///|
fn Locale::dialog(
  self : Locale,
  title : String,
  content : String,
  submit : String,
  extra~ : String = "",
) -> String {
  (
    $|<form id="dialog-form"><div class="line"><h2>\{esc(title)}</h2></div>\{content}<p id="form-error" class="notice warn" role="alert" hidden></p>
    $|<div class="tools end">\{extra}\{button("cancel",self.t("取消","Cancel"))}<button type="submit" class="primary">\{esc(submit)}</button></div></form>
  )
}

///|
fn Locale::author(self : Locale, d : Json) -> String {
  let a = prop(d, "a")
  let existing = str(a, "family") != ""
  let title = if existing {
    self.t("编辑作者", "Edit author")
  } else {
    self.t("添加作者", "Add author")
  }
  let extra = if existing {
    button(
      "remove",
      self.t("移除作者", "Remove author"),
      cls="remove",
      id=str(a, "id"),
    )
  } else {
    ""
  }
  let roles = items(a, "roles").map(text)
  let boxes = items(d, "catalog").map(fn(role) {
    let label = str(role, "label")
    tick(
      "roles",
      self.t(str(role, "zh"), label),
      roles.contains(label),
      value=label,
    )
  })
  let equal = tick(
    "equal",
    self.t("共同贡献", "Equal contributor"),
    flag(a, "equal"),
  )
  let corresponding = tick(
    "corresponding",
    self.t("通讯作者", "Corresponding author"),
    flag(a, "corresponding"),
  )
  let body =
    $|\{self.profile(a)}<div class="tools">\{equal}\{corresponding}</div>
    $|<h3>\{self.t("贡献角色","Contributor roles")}</h3><div class="roles">\{boxes.join("")}</div>
  self.dialog(title, body, self.t("保存", "Save"), extra~)
}

///|
fn Locale::publish(self : Locale, preview : Bool) -> String {
  let key = note(
    self.t(
      "请私下保管自动下载的管理凭证，丢失无法找回。", "Keep the downloaded owner key private. It cannot be recovered.",
    ),
  )
  if preview {
    let warning = self.t(
      "请用虚构资料。验证码在页面显示，不发邮件。停止服务后演练数据清空。",
      "Use fictional data. Codes appear on screen and nothing is emailed. Stopping the service clears all rehearsal data.",
    )
    self.dialog(
      self.t("开始本机协作演练", "Start local rehearsal"),
      note(warning, warn=true) + key,
      self.t("开始演练", "Start rehearsal"),
    )
  } else {
    let warning = self.t(
      "会向当前服务器提交此项目的名单、个人联系资料、分工和回执，不含论文正文。",
      "The server will receive author details, contact information, roles and responses.",
    )
    let password = field(
      "admin",
      self.t("服务管理口令", "Administrator password"),
      kind="password",
      attrs="required autocomplete=\"off\"",
    )
    self.dialog(
      self.t("开启在线协作", "Start online review"),
      note(warning, warn=true) + key + password,
      self.t("上传并开启", "Upload and start"),
    )
  }
}

///|
fn Locale::library(self : Locale, d : Json) -> String {
  let options = items(d, "projects").map(fn(p) {
    (
      $|<option value="\{esc(str(p,"id"))}">\{esc(str(p,"title"))}</option>
    )
  })
  let body =
    $|<label class="field"><span>\{self.t("论文题目","Manuscript")}</span><select name="projectId">\{options.join("")}</select></label>
  self.dialog(
    self.t("本机项目", "Projects on this Mac"),
    body,
    self.t("打开", "Open"),
  )
}

///|
/// Render one self-contained HTML fragment. Browser operations live in studio.js.
pub fn render(input : String) -> String {
  let d = @json.parse(input) catch { _ => return "" }
  let l : Locale = { en: str(d, "lang") == "en", }
  let q = prop(d, "q")
  match str(d, "view") {
    "message" => l.message(str(d, "key"))
    "request" => l.request(d, q)
    "inbox" => l.inbox(d)
    "login" => l.login(d)
    "recorded" =>
      l.shell(
        d,
        str(q, "title"),
        note(
          l.t(
            "回执已收录，暂时无法刷新。", "Response received. Refresh unavailable.",
          ),
        ) +
        button("reload", l.t("刷新", "Refresh")),
      )
    "edit" => l.author(d)
    "library" => l.library(d)
    "publish" => l.publish(flag(d, "preview"))
    "new" =>
      l.dialog(
        l.t("新建论文项目", "New project"),
        field("title", l.t("论文题目", "Paper title"), attrs="required"),
        l.t("创建项目", "Create"),
      )
    "title" =>
      l.dialog(
        l.t("修改论文标题", "Edit title"),
        field(
          "title",
          l.t("论文题目", "Paper title"),
          value=str(d, "title"),
          attrs="required",
        ),
        l.t("保存标题", "Save"),
      )
    _ => ""
  }
}
