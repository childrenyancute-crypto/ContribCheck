///|
fn Locale::decision(
  self : Locale,
  key : String,
  title : String,
  value : String,
) -> String {
  let selected = if value == "" { "pending" } else { value }
  let options = [
    ("pending", self.t("待定", "Pending")),
    ("yes", self.t("同意", "Agree")),
    ("no", self.t("提出修改", "Request changes")),
  ].map(fn(pair) {
    let (v, label) = pair
    let checked = if v == selected { "checked" } else { "" }
    (
      $|<label class="tick"><input type="radio" name="\{key}" value="\{v}" \{checked}>\{label}</label>
    )
  })
  (
    $|<fieldset><legend>\{esc(title)}</legend><div class="tools">\{options.join("")}</div></fieldset>
  )
}

///|
fn Locale::shell(
  self : Locale,
  d : Json,
  title : String,
  body : String,
  controls~ : String = "",
) -> String {
  (
    $|<header class="mast"><div class="brand"><strong>ContribCheck</strong><small>\{self.t("合作者","Co-author")}</small></div>\{controls}
    $|<div class="tools corner"><small>\{esc(str(d,"mode"))}</small>\{button("language",self.t("English","中文"),cls="language")}</div></header>
    $|<div class="title-line"><h1>\{esc(title)}</h1></div>\{body}
  )
}

///|
fn author_by_id(q : Json, id : String) -> Json {
  for a in items(q, "authors") {
    if str(a, "id") == id {
      return a
    }
  }
  @json.null
}

///|
fn Locale::ballot(self : Locale, d : Json, q : Json) -> String {
  let session = flag(d, "session")
  if flag(d, "voted") {
    return note(
      if session {
        self.t("本轮已提交。", "Proposal submitted.")
      } else {
        self.t(
          "文件不含署名，传递方式可能暴露身份。", "The file omits your identity. Delivery may reveal it.",
        )
      },
    )
  }
  let ids = items(d, "ballot")
  let rows = ids.mapi(fn(i, id) {
    let a = author_by_id(q, text(id))
    let name = display(a)
    let up = if i == 0 {
      ""
    } else {
      button(
        "rank-up",
        "↑",
        id=i.to_string(),
        aria=self.t("上移 ", "Move up ") + name,
      )
    }
    let down = if i + 1 == ids.length() {
      ""
    } else {
      button(
        "rank-down",
        "↓",
        id=i.to_string(),
        aria=self.t("下移 ", "Move down ") + name,
      )
    }
    let units = items(a, "affiliations").map(text).join(" / ")
    (
      $|<div class="line entry"><span>\{i+1}</span><div class="grow">\{esc(name)}<small>\{esc(units)}</small></div><div class="move">\{up}\{down}</div></div>
    )
  })
  let send = if session {
    self.t("匿名提交", "Submit anonymously")
  } else {
    self.t("下载无署名方案", "Download unsigned proposal")
  }
  rows.join("") +
  button("vote", send) +
  note(
    self.t(
      "提案自愿。无人提案时将提交姓氏字母序草案。", "Optional. With no proposals, the draft defaults to surname order.",
    ),
  )
}

///|
fn Locale::preview(self : Locale, q : Json) -> String {
  let options = items(q, "authors").mapi(fn(i, a) {
    let id = str(a, "id")
    let selected = if id == str(q, "id") { "selected" } else { "" }
    (
      $|<option value="\{esc(id)}" \{selected}>\{i+1}. \{esc(display(a))}</option>
    )
  })
  (
    $|<div class="tools preview-controls">
    $|<label>\{self.t("预览","Preview")} <select id="view-as">\{options.join("")}</select></label>
    $|\{button("exit-preview",self.t("返回负责人页","Back to submission"))}</div>
  )
}

///|
fn Locale::response(self : Locale, d : Json, q : Json, me : Json) -> String {
  if flag(q, "pending") {
    return note(
      self.t(
        "资料变更待审核，更新后请重新确认。", "Changes pending. Review the updated draft when available.",
      ),
      warn=true,
    )
  }
  let inspecting = flag(d, "inspecting")
  let session = flag(d, "session")
  let disabled = if inspecting { "disabled" } else { "" }
  let verified = !flag(d, "hosting") && (session || flag(d, "online"))
  let profile = self.profile(
    prop(q, "profile"),
    personal=true,
    verified~,
    corresponding=flag(me, "corresponding"),
  )
  let prior = prop(q, "prior")
  let order = self.decision(
    "order",
    self.t("署名与排序", "Byline and order") +
    " · v" +
    str(q, "orderVersion"),
    str(prior, "order"),
  )
  let credit = self.decision(
    "credit",
    self.t("贡献声明", "Contributions") + " · v" + str(q, "creditVersion"),
    str(prior, "credit"),
  )
  let submit = if inspecting {
    ""
  } else {
    let label = if session {
      self.t("提交回执", "Submit response")
    } else {
      self.t("下载回执", "Download response")
    }
    (
      $|<button type="submit">\{label}</button>
    )
  }
  (
    $|<form id="reply-form" autocomplete="off"><fieldset class="intake" \{disabled}>
    $|\{profile}<div class="consent">\{order}\{credit}</div>
    $|<label class="field"><span>\{self.t("具名修改意见","Signed comments")}</span><textarea name="note" rows="2" maxlength="1200">\{esc(str(prior,"note"))}</textarea></label>
    $|\{submit}</fieldset></form>
  )
}

///|
fn Locale::request(self : Locale, d : Json, q : Json) -> String {
  let inspecting = flag(d, "inspecting")
  let reload = if flag(d, "session") && !inspecting {
    button("reload", self.t("刷新", "Refresh"))
  } else {
    ""
  }
  let title = str(q, "title")
  match str(q, "phase") {
    "collect" => {
      let body =
        $|<div class="split"><section><div class="line"><h2>\{self.t("我的排序提案","My proposed order")} · \{esc(str(q,"round"))}</h2>\{reload}</div>
        $|\{self.ballot(d,q)}</section>\{self.summary(q,true)}</div>
      self.shell(d, title, body)
    }
    "choose" =>
      self.shell(
        d,
        title,
        note(
          self.t(
            "征集已结束，等待选定草案。", "Proposals closed. Awaiting a draft.",
          ),
        ) +
        reload,
      )
    _ => {
      let me = author_by_id(q, str(q, "id"))
      let controls = if inspecting { self.preview(q) } else { "" }
      let message = if flag(d, "message") {
        note(self.t("回执已收录。", "Response recorded."))
      } else {
        ""
      }
      let body =
        $|<div class="split personal">\{self.summary(q,true)}<section>
        $|<div class="line"><h2>\{self.t("我的信息","My details")}</h2><small>\{esc(display(me))}</small>\{reload}</div>
        $|\{message}\{self.response(d,q,me)}</section></div>
      self.shell(d, title, body, controls~)
    }
  }
}

///|
fn Locale::inbox(self : Locale, d : Json) -> String {
  match str(d, "mailbox") {
    "" => ""
    "sent" =>
      note(self.t("请查收验证码。", "Check your email for the code."))
    code => note(self.t("模拟邮箱 · ", "Simulated inbox · ") + code)
  }
}

///|
fn Locale::login(self : Locale, d : Json) -> String {
  let code = field(
    "otp",
    self.t(
      "六位验证码 · 10 分钟内有效", "Six-digit code · valid for 10 minutes",
    ),
    attrs="inputmode=\"numeric\" pattern=\"[0-9]{6}\" autocomplete=\"one-time-code\" required",
  )
  let body =
    $|<section class="narrow">
    $|\{button("challenge",self.t("获取邮箱验证码","Request email code"))}<div id="sent" aria-live="polite">\{self.inbox(d)}</div>
    $|<form id="verify">\{code}<button type="submit">\{self.t("验证并查看","Verify and open")}</button></form></section>
  self.shell(d, self.t("作者确认", "Author review"), body)
}
