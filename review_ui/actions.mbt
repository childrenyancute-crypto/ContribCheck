///|
/// The browser supplies a normalized profile and a freshly generated identifier.
/// Decisions and version numbers refer to the document the author actually saw.
fn Locale::receipt(self : Locale, d : Json) -> Json {
  let q = prop(d, "q")
  let profile = prop(d, "profile")
  let me = author_by_id(q, str(q, "id"))
  if items(profile, "affiliations").is_empty() {
    return { "error": self.t("请填写单位。", "Enter an affiliation.") }
  }
  if flag(me, "corresponding") && str(profile, "email") == "" {
    return {
      "error": self.t(
        "请填写公开邮箱。", "Enter a public email address.",
      ),
    }
  }
  let fields = prop(d, "fields")
  let order = str(fields, "order")
  let credit = str(fields, "credit")
  let lines = str(fields, "note")
    .replace_all(old="\r", new="\n")
    .split("\n")
    .filter(s => !s.is_empty())
    .map(s => s.to_owned())
    .to_array()
  let comment = lines.join(" ").trim().to_owned()
  if (order == "no" || credit == "no") && comment == "" {
    return {
      "error": self.t(
        "请填写修改意见。", "Describe the requested changes.",
      ),
    }
  }
  {
    "receipt": {
      "type": "cc.receipt",
      "id": prop(q, "id"),
      "project": prop(q, "project"),
      "previous": prop(q, "previous"),
      "rid": prop(d, "rid"),
      "orderVersion": prop(q, "orderVersion"),
      "creditVersion": prop(q, "creditVersion"),
      "order": order,
      "credit": credit,
      "note": comment,
      "profile": profile,
    },
  }
}

///|
fn Locale::edit(self : Locale, d : Json) -> Json {
  let prior = prop(d, "author")
  let a = prop(d, "profile")
  let prompt = if str(prior, "family") != "" &&
    str(prior, "contact") != str(a, "contact") {
    self.t(
      "修改邀请邮箱将撤销此人的访问和回执。继续吗？", "Changing the email revokes this author’s access and response. Continue?",
    )
  } else {
    ""
  }
  let author : Json = {
    "id": prop(prior, "id"),
    "given": prop(a, "given"),
    "family": prop(a, "family"),
    "contact": prop(a, "contact"),
    "email": prop(a, "email"),
    "sortKey": prop(a, "sortKey"),
    "orcid": prop(a, "orcid"),
    "affiliations": prop(a, "affiliations"),
    "roles": prop(d, "roles"),
    "equal": prop(d, "equal"),
    "corresponding": prop(d, "corresponding"),
  }
  { "confirm": prompt, "command": { "op": "edit", "author": author } }
}

///|
fn reorder(act : String, id : String, ids : Array[Json]) -> Json {
  for i = 0; i < ids.length(); i = i + 1 {
    if i.to_string() != id {
      continue
    }
    let j = if act.has_suffix("-up") { i - 1 } else { i + 1 }
    if j < 0 || j >= ids.length() {
      break
    }
    let a = ids[i]
    ids[i] = ids[j]
    ids[j] = a
    if act.has_prefix("rank-") {
      return { "ballot": ids }
    }
    return { "command": { "op": "reorder", "ids": ids } }
  }
  { "skip": true }
}

///|
/// Translate UI intent to a model command or browser effect. A preview is
/// read-only. Personal invitation pages never issue owner commands.
fn Locale::plan(self : Locale, d : Json) -> Json {
  let act = str(d, "act")
  let id = str(d, "id")
  let guest = flag(d, "participant")
  let skip : Json = { "skip": true }
  if act == "language" || act == "cancel" {
    return { "effect": act }
  }
  if flag(d, "inspecting") {
    if act == "exit-preview" && !guest {
      return { "effect": act }
    }
    return skip
  }
  match act {
    "challenge" | "reload" => return { "effect": act }
    "receipt" => return self.receipt(d)
    "vote" => {
      let ids = prop(d, "ids")
      let q = prop(d, "q")
      if flag(d, "session") {
        return {
          "confirm": self.t(
            "提交后本轮不能再提案。确认提交？", "Only one proposal is allowed per round. Submit now?",
          ),
          "vote": { "op": "vote", "round": prop(q, "round"), "ids": ids },
        }
      }
      return {
        "proposal": {
          "type": "cc.proposal",
          "project": prop(q, "project"),
          "round": prop(q, "round"),
          "nonce": prop(d, "nonce"),
          "ids": ids,
        },
      }
    }
    "rank-up" | "rank-down" => return reorder(act, id, items(d, "ids"))
    _ => ()
  }
  if guest {
    return skip
  }
  match act {
    "move-up" | "move-down" => reorder(act, id, items(d, "ids"))
    "save-author" => self.edit(d)
    "save-title" => {
      let title = str(d, "title").trim().to_owned()
      if title == "" {
        { "error": self.t("请填写论文题目", "Enter a paper title") }
      } else {
        { "command": { "op": "title", "title": title } }
      }
    }
    "remove" => {
      let name = display(prop(d, "author"))
      {
        "confirm": self.t(
          "移除 " + name + " 并重新确认？",
          "Remove " + name + " and reopen review?",
        ),
        "command": { "op": "remove", "id": id },
        "dismiss": true,
      }
    }
    "collect" =>
      {
        "confirm": self.t(
          "开始新一轮征集？名单暂时冻结，原署名确认失效。",
          "Start a round? This locks the list and resets byline approvals.",
        ),
        "command": { "op": "collect" },
      }
    "close" =>
      {
        "confirm": self.t(
          "结束本轮征集？无提案时将返回字母序草案。", "Close this round? Without proposals the draft uses surname order.",
        ),
        "command": { "op": "close" },
        "review": true,
      }
    "choose" => {
      for i, choice in items(d, "choices") {
        if i.to_string() == id {
          return {
            "confirm": self.t(
              "将此顺序交给全体合作者确认？", "Send this order for everyone’s approval?",
            ),
            "command": { "op": "choose", "ids": prop(choice, "ids") },
            "review": true,
          }
        }
      }
      skip
    }
    "alphabet" => { "command": { "op": "alphabet" } }
    "accept" | "reject" =>
      { "command": { "op": "resolve", "id": id, "accept": act == "accept" } }
    "import-response" => {
      let file = prop(d, "file")
      match str(file, "type") {
        "cc.receipt" => { "command": { "op": "receipt", "receipt": file } }
        "cc.proposal" => { "command": { "op": "ballot", "ballot": file } }
        _ =>
          {
            "error": self.t(
              "请选择个人回执或排序方案", "Select a response or proposal",
            ),
          }
      }
    }
    "leave" =>
      if flag(d, "hosting") {
        if flag(d, "active") {
          {
            "blocked": self.t(
              "切换项目前请先停止采集", "Stop collection before switching projects",
            ),
          }
        } else {
          { "allow": true }
        }
      } else if flag(d, "online") {
        {
          "confirm": self.t(
            "离开当前项目之前请确保已保存管理凭证。继续吗？",
            "Make sure you have saved the owner key. Leave this project?",
          ),
        }
      } else if flag(d, "dirty") {
        {
          "confirm": self.t(
            "本地变更未保存，仍然切换吗？", "Discard unsaved changes?",
          ),
        }
      } else {
        { "allow": true }
      }
    "delete" => {
      let prompt = if flag(d, "hosting") {
        self.t(
          "永久删除本机的这份项目和全部回执？", "Permanently delete this project and its responses from this Mac?",
        )
      } else {
        self.t(
          "删除服务上的本项目、联系资料和回执并撤销所有邀请？本页将保留一份离线副本。",
          "Delete this project and its data from the server and revoke all invitations? A local copy will remain open.",
        )
      }
      { "effect": act, "confirm": prompt }
    }
    "revoke" => {
      let prompt = if flag(d, "hosting") {
        self.t("立即撤销此作者的链接？", "Revoke this link now?")
      } else {
        self.t(
          "撤销此作者的访问链接和当前会话？", "Revoke this author’s link and active session?",
        )
      }
      { "effect": act, "confirm": prompt }
    }
    "invite" | "send" => {
      let a = prop(d, "author")
      let prompt = if act == "send" {
        let address = str(a, "contact")
        self.t("向 " + address + " 发信", "Email " + address)
      } else {
        let name = display(a)
        self.t("为 " + name + " 创建链接", "Create a link for " + name)
      }
      {
        "effect": act,
        "confirm": prompt +
        self.t("？将撤销原有访问。", "? This revokes prior access."),
      }
    }
    "remind" => {
      let p = prop(d, "project")
      let responses = items(p, "responses")
      let todo = items(p, "authors").filter(fn(a) {
        str(a, "contact") != "" &&
        !responses.any(r => {
          str(r, "id") == str(a, "id") &&
          prop(r, "orderVersion") == prop(p, "orderVersion") &&
          prop(r, "creditVersion") == prop(p, "creditVersion")
        })
      })
      if todo.is_empty() {
        return {
          "error": self.t(
            "没有需要提醒且已填邮箱的作者", "No pending authors with email addresses",
          ),
        }
      }
      let prompt = self.t(
          "重发邀请并撤销以下作者的原链接？\n", "Resend invitations and revoke previous links for these authors?\n",
        ) +
        todo.map(a => str(a, "contact")).join("\n")
      { "effect": act, "confirm": prompt, "todo": todo }
    }
    "goto" => { "page": id }
    "format" => { "format": id }
    _ => { "effect": act }
  }
}

///|
pub fn action(input : String) -> String {
  let d = @json.parse(input) catch { _ => return "{\"skip\":true}" }
  let l : Locale = { en: str(d, "lang") == "en", }
  l.plan(d).stringify()
}
