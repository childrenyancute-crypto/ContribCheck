///|
/// The owner-facing studio presentation.
///
/// The browser still owns navigation and actions.  This package deliberately
/// returns markup only: every action keeps the same `data-act`/`data-id`
/// contract as the existing studio adapter.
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
fn flag(j : Json, key : String) -> Bool {
  prop(j, key) is True
}

///|
fn values(j : Json, key : String) -> Array[Json] {
  match prop(j, key) {
    Array(items) => items
    _ => []
  }
}

///|
fn is_object(j : Json) -> Bool {
  j is Object(_)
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
fn trans(root : Json, zh : String, en : String) -> String {
  if str(root, "lang") == "en" {
    en
  } else {
    zh
  }
}

///|
fn display(author : Json) -> String {
  let family = str(author, "family")
  let given = str(author, "given")
  let has_han = fn(value : String) -> Bool {
    for ch in value.to_array() {
      let code = ch.to_int()
      if code >= 0x3400 && code <= 0x9fff {
        return true
      }
    }
    false
  }
  if has_han(family) && has_han(given) {
    family + given
  } else if given == "" {
    family
  } else if family == "" {
    given
  } else {
    given + " " + family
  }
}

///|
fn project(root : Json) -> Json {
  prop(root, "p")
}

///|
fn find_member(q : Json, id : String) -> Json {
  for author in values(q, "authors") {
    if str(author, "id") == id {
      return author
    }
  }
  @json.null
}

///|
fn order_names(root : Json, ids : Array[String]) -> String {
  if ids.is_empty() {
    return "—"
  }
  let q = project(root)
  let counts : Map[String, Int32] = Map([])
  for author in values(q, "authors") {
    let name = display(author)
    counts[name] = counts.get(name).unwrap_or(0) + 1
  }
  ids
  .map(fn(id) {
    let author = find_member(q, id)
    let name = display(author)
    if counts.get(name).unwrap_or(0) < 2 {
      return esc(name)
    }
    let units = values(author, "affiliations")
    let unit = if units.is_empty() {
      trans(root, "未填单位", "No affiliation")
    } else {
      text(units[0])
    }
    let short = if id.length() > 8 { id[:8].to_owned() } else { id }
    esc(name + " (" + unit + " · " + short + ")")
  })
  .join(" → ")
}

///|
fn button(
  act : String,
  label : String,
  cls~ : String = "",
  id~ : String = "",
  disabled~ : Bool = false,
  aria~ : String = "",
) -> String {
  let description = if aria == "" {
    ""
  } else {
    "aria-label=\"" + esc(aria) + "\" title=\"" + esc(aria) + "\""
  }
  let disabled_attr = if disabled { "disabled" } else { "" }
  (
    $|<button type="button" class="\{cls}" \{description} data-act="\{esc(act)}" data-id="\{esc(id)}" \{disabled_attr}>\{esc(label)}</button>
  )
}

///|
fn note(_root : Json, value : String, warning~ : Bool = false) -> String {
  let cls = if warning { "warn" } else { "" }
  (
    $|<p class="notice \{cls}">\{esc(value)}</p>
  )
}

///|
fn state_mark(root : Json, value : String) -> String {
  if value == "yes" {
    (
      $|<span class="yes">\{trans(root, "同意", "Agreed")}</span>
    )
  } else if value == "no" {
    (
      $|<span class="warn">\{trans(root, "有异议", "Objected")}</span>
    )
  } else {
    (
      $|<span class="muted">\{trans(root, "待确认", "Pending")}</span>
    )
  }
}

///|
fn response_for(q : Json, id : String) -> Json {
  for response in values(q, "responses") {
    if str(response, "id") == id {
      return response
    }
  }
  @json.null
}

///|
fn state_for(root : Json, id : String) -> Json {
  for state in values(prop(root, "state"), "states") {
    if str(state, "id") == id {
      return state
    }
  }
  @json.null
}

///|
fn owner_contacts(root : Json, author : Json) -> String {
  let contact = str(author, "contact")
  let orcid = str(author, "orcid")
  let sort_key = str(author, "sortKey")
  let details : Array[String] = []
  if contact != "" {
    details.push(esc(contact))
  }
  if orcid != "" {
    details.push("ORCID " + esc(orcid))
  }
  if sort_key != "" {
    details.push(trans(root, "排序", "Sort") + " · " + esc(sort_key))
  }
  if details.is_empty() {
    ""
  } else {
    let html =
      $|<div class="contacts">\{details.map(value => "<span>"+value+"</span>").join("")}</div>
    html
  }
}

///|
fn move_tools(root : Json, authors : Array[Json], index : Int32) -> String {
  let out : Array[String] = []
  if index > 0 {
    let name = display(authors[index])
    out.push(
      button(
        "move-up",
        "↑",
        id=index.to_string(),
        aria=trans(root, "上移", "Move up") + " " + name,
      ),
    )
  }
  if index + 1 < authors.length() {
    let name = display(authors[index])
    out.push(
      button(
        "move-down",
        "↓",
        id=index.to_string(),
        aria=trans(root, "下移", "Move down") + " " + name,
      ),
    )
  }
  (
    $|<div class="move">\{out.join("")}</div>
  )
}

///|
fn summary(root : Json, q : Json) -> String {
  @review_ui.byline(q, str(root, "lang"))
}

///|
fn people(root : Json, q : Json) -> String {
  let authors = values(q, "authors")
  let locked = str(q, "phase") != "review"
  let tools : Array[String] = []
  if !locked && !authors.is_empty() {
    tools.push(
      button(
        "inspect",
        trans(root, "预览合作者页", "Preview author view"),
      ),
    )
  }
  if !locked {
    tools.push(button("add", trans(root, "添加作者", "Add author")))
  }
  let head =
    $|<div class="line"><h2>\{trans(root, "作者资料", "Author details")} <small>\{authors.length()}</small></h2><div class="tools">\{tools.join("")}</div></div>
  let lock_note = if locked {
    note(
      root,
      trans(
        root, "排序征集中，名单暂时锁定。", "Author list locked during proposals.",
      ),
    )
  } else {
    ""
  }
  let heading = if authors.is_empty() {
    ""
  } else {
    (
      $|<div class="roster heading"><span>\{trans(root, "顺序", "Order")}</span><span>\{trans(root, "姓名、单位与联络信息", "Name, affiliation and contact")}</span><span>\{trans(root, "署名", "Byline")}</span><span>\{trans(root, "贡献", "Roles")}</span></div>
    )
  }
  let rows = authors
    .mapi(fn(index, author) {
      let id = str(author, "id")
      let current = state_for(root, id)
      let response = response_for(q, id)
      let identity = if locked {
        esc(display(author))
      } else {
        button(
          "edit",
          display(author),
          cls="name",
          id~,
          aria=trans(root, "编辑", "Edit") + " " + display(author),
        )
      }
      let tags : Array[String] = []
      if flag(author, "equal") {
        tags.push(trans(root, "共同贡献", "Equal contributor"))
      }
      if flag(author, "corresponding") {
        tags.push(trans(root, "通讯作者", "Corresponding author"))
      }
      let affiliations = values(author, "affiliations")
        .map(fn(value) {
          let html =
            $|<div>\{esc(text(value))}</div>
          html
        })
        .join("")
      let unit_text = if affiliations == "" {
        trans(root, "待补单位", "No affiliation")
      } else {
        affiliations
      }
      let changed = if is_object(prop(response, "change")) {
        button(
          "goto",
          trans(root, "审核资料变更", "Review changes"),
          cls="warn",
          id="review",
        )
      } else {
        ""
      }
      let arrows = if locked { "" } else { move_tools(root, authors, index) }
      (
        $|<div class="roster">
        $|<div class="rank">\{index + 1}\{arrows}</div>
        $|<div class="identity"><h3>\{identity}<small>\{tags.join(" · ")}</small></h3>\{unit_text}\{owner_contacts(root, author)}\{changed}</div>
        $|<div class="decision">\{state_mark(root, str(current, "order"))}</div><div class="decision">\{state_mark(root, str(current, "credit"))}</div></div>
      )
    })
    .join("")
  (
    $|<div class="split"><section>\{head}\{lock_note}\{heading}\{rows}</section>\{summary(root, q)}</div>
  )
}

///|
fn order_view(root : Json, q : Json) -> String {
  let state = prop(root, "state")
  let phase = str(q, "phase")
  let inner = if phase == "review" {
    let current = values(q, "authors").map(author => str(author, "id"))
    let alphabetical = values(state, "alphabetical").map(text)
    let collect = if current.length() > 1 {
      button(
        "collect",
        trans(root, "开始匿名征集", "Request anonymous proposals"),
      )
    } else {
      ""
    }
    let adopt = if current.length() > 1 {
      button("alphabet", trans(root, "采用此草案", "Use draft"))
    } else {
      ""
    }
    let current_title =
      $|<div class="line"><h2>\{trans(root, "当前顺序", "Current order")}</h2>\{collect}</div>
    let current_text =
      $|<p class="sequence">\{order_names(root, current)}</p>
    let alphabet_title =
      $|<div class="line ruled"><h2>\{trans(root, "姓氏字母序", "Alphabetical order")}</h2>\{adopt}</div>
    let alphabet_text =
      $|<p class="sequence">\{order_names(root, alphabetical)}</p>
    current_title +
    current_text +
    alphabet_title +
    alphabet_text +
    note(
      root,
      trans(
        root, "无人提案时采用此草案，仍须全员确认。", "If no one proposes an order, this draft goes to everyone for approval.",
      ),
    )
  } else if phase == "collect" {
    let upload =
      $|<label class="upload">\{esc(trans(root, "导入提案", "Import proposal"))}<input aria-label="\{esc(trans(root, "导入提案", "Import proposal"))}" type="file" accept=".json" data-read="response"></label>
    let invite = if flag(root, "online") {
      button("goto", trans(root, "邀请作者", "Invite authors"), id="review")
    } else {
      ""
    }
    let collect_title =
      $|<div class="line"><h2>\{trans(root, "匿名征集", "Anonymous proposals")} · \{esc(str(q, "round"))}</h2>\{button("close", trans(root, "结束征集", "Close round"))}</div>
    let collect_tools =
      $|<div class="tools">\{button("anon", trans(root, "下载征集页", "Download ballot"))}\{upload}\{invite}</div>
    collect_title +
    collect_tools +
    note(
      root,
      trans(
        root, "在线每人限一份。离线无法核验人数，传递文件时可能暴露身份。",
        "One online proposal per author. Offline files cannot enforce this limit and delivery may identify the sender.",
      ),
    )
  } else {
    let choices = values(state, "choices")
      .mapi(fn(index, choice) {
        let ids = values(choice, "ids")
        let choice_html =
          $|<div class="line entry"><small>\{esc(str(choice, "count"))} \{trans(root, "份", "×")}</small><div class="grow">\{order_names(root, ids.map(text))}</div>\{button("choose", trans(root, "选作草案", "Use draft"), id=index.to_string())}</div>
        choice_html
      })
      .join("")
    let choices_html =
      $|<h2>\{trans(root, "候选排序", "Proposed orders")}</h2>\{choices}
    choices_html
  }
  let order_page =
    $|<div class="split"><section>\{inner}</section>\{summary(root, q)}</div>
  order_page
}

///|
fn active_share(share : Json) -> Bool {
  let phase = str(share, "phase")
  phase != "off" && phase != "other"
}

///|
fn share_control(root : Json, q : Json, share : Json) -> String {
  let phase = str(share, "phase")
  if phase == "other" {
    button("resume", trans(root, "返回采集项目", "Active project"))
  } else if !active_share(share) {
    let disabled = values(q, "authors").is_empty() ||
      str(q, "phase") == "choose"
    button(
      "begin",
      trans(
        root, "开启采集（实验性）", "Start collection (Experimental)",
      ),
      cls="primary",
      disabled~,
      aria=trans(
        root, "开启采集（实验性） · 通过 localhost.run 生成临时私密链接",
        "Start collection (Experimental) · Temporary private links via localhost.run",
      ),
    )
  } else {
    let status = match phase {
      "starting" => trans(root, "正在连接", "Connecting")
      "checking" => trans(root, "正在验证", "Checking access")
      "ready" => trans(root, "采集中", "Collecting")
      "unverified" => trans(root, "外网待验证", "Access unverified")
      _ => phase
    }
    let status_class = if phase == "unverified" { "warn" } else { "yes" }
    let stop = if phase == "starting" {
      trans(root, "取消", "Cancel")
    } else {
      trans(root, "停止采集", "Stop collection")
    }
    let status_html =
      $|<small class="warn">\{trans(root, "实验性", "Experimental")}</small><small class="\{status_class}">\{status}</small>\{button("end", stop)}
    status_html
  }
}

///|
fn share_note(root : Json, share : Json) -> String {
  let phase = str(share, "phase")
  if phase == "other" {
    return ""
  }
  if phase == "starting" {
    return note(
      root,
      trans(root, "正在建立临时连接。", "Connecting to localhost.run."),
    )
  }
  if phase == "off" {
    let problem = str(share, "problem")
    let message = match problem {
      "connection" =>
        trans(
          root, "无法建立外网连接，请检查网络后重试。", "Connection failed. Check the network and retry.",
        )
      "startup" =>
        trans(
          root, "采集组件启动失败，请检查本机权限。", "Check local permissions, then retry.",
        )
      "interrupted" =>
        trans(
          root, "连接已断开，重新开启后请分发新链接。", "Disconnected. Restart and send new links.",
        )
      "expired" =>
        trans(
          root, "本轮链接已过期，请重新开启采集。", "Links expired. Start a new collection.",
        )
      _ => ""
    }
    if message == "" {
      note(
        root,
        trans(
          root, "开启后通过 localhost.run 临时中转。每位作者一个链接，无需注册。免费中转可能限速或超时，必要时可使用离线个人页。",
          "Temporary relay via localhost.run. One private link per author. The free relay may throttle or time out. Use an offline review page if needed.",
        ),
      )
    } else {
      note(root, message, warning=true)
    }
  } else {
    let warning = if phase == "unverified" {
      note(
        root,
        trans(
          root, "外网响应较慢或不可用。请先用其他网络试开，必要时下载个人确认页。",
          "Public access is slow or unavailable. Try another network or download a review page.",
        ),
        warning=true,
      )
    } else {
      ""
    }
    let until = str(root, "until")
    let ending = if until == "" { "" } else { " · " + until }
    warning +
    note(
      root,
      trans(
        root, "仅私发给本人，持链接即可填报。电脑须联网、唤醒。免费地址可能提前更换。最晚失效时间",
        "Share privately. Anyone with a link can submit. Keep this Mac awake and online. Links may rotate sooner. Valid at most until",
      ) +
      ending +
      " · localhost.run",
    )
  }
}

///|
fn share_actions(root : Json, q : Json, author : Json, share : Json) -> String {
  // An empty link list means all links were revoked. Keep reissue available.
  if !(prop(share, "links") is Array(_)) {
    return ""
  }
  if str(share, "phase") == "starting" || str(q, "phase") == "choose" {
    return ""
  }
  let id = str(author, "id")
  let found = values(share, "links").any(link => str(link, "authorId") == id)
  if found {
    button(
      "copy-share",
      trans(root, "复制专属链接", "Copy private link"),
      cls="primary",
      id~,
    ) +
    button("revoke", trans(root, "撤销", "Revoke"), cls="plain", id~)
  } else {
    button(
      "issue",
      trans(root, "生成专属链接", "Create private link"),
      id~,
    )
  }
}

///|
fn field_value(value : Json) -> String {
  match value {
    Array(xs) => xs.map(text).join(",")
    _ => text(value)
  }
}

///|
fn review_view(root : Json, q : Json) -> String {
  let share = prop(root, "sharing")
  let hosting = flag(root, "hosting")
  let online = flag(root, "online")
  let network = flag(root, "network")
  let preview = flag(root, "preview")
  let access : Array[String] = []
  if hosting {
    if online {
      access.push(button("refresh", trans(root, "刷新", "Refresh")))
    }
    if online && !active_share(share) {
      access.push(
        button(
          "delete",
          trans(root, "删除本机项目", "Delete local project"),
          cls="plain",
        ),
      )
    }
  } else if online {
    access.push(button("refresh", trans(root, "刷新", "Refresh")))
    access.push(
      button("keys", trans(root, "保存管理凭证", "Save owner key")),
    )
    access.push(
      button(
        "delete",
        trans(root, "删除在线项目", "Delete online project"),
        cls="plain",
      ),
    )
  } else if network {
    let publish = if preview {
      trans(root, "开启本机演练", "Start rehearsal")
    } else {
      trans(
        root, "启用在线协作（实验性）", "Enable online collaboration (Experimental)",
      )
    }
    let disabled = values(q, "authors").is_empty() ||
      str(q, "phase") == "choose"
    access.push(button("publish", publish, disabled~))
    let key_upload =
      $|<label class="upload">\{esc(trans(root, "打开在线项目", "Open online project"))}<input aria-label="\{esc(trans(root, "打开在线项目", "Open online project"))}" type="file" accept=".json" data-read="keys"></label>
    access.push(key_upload)
  }
  if str(q, "phase") == "review" {
    let receipt_upload =
      $|<label class="upload">\{esc(trans(root, "导入回执", "Import response"))}<input aria-label="\{esc(trans(root, "导入回执", "Import response"))}" type="file" accept=".json" data-read="response"></label>
    access.push(receipt_upload)
  }
  if online && !hosting && !preview && str(q, "phase") == "review" {
    access.push(
      button(
        "remind",
        trans(root, "提醒未回复者", "Remind nonrespondents"),
      ),
    )
  }
  let top =
    $|<div class="tools access">\{access.join("")}</div>
  let notices : Array[String] = []
  if hosting {
    notices.push(share_note(root, share))
  }
  if network && !preview && !hosting {
    notices.push(
      note(
        root,
        trans(
          root, "在线采集为实验性功能。请先在受控环境验证服务和邮件配置，需要时可改用离线个人确认页。",
          "Online collection is experimental. Validate the service and mail setup in a controlled environment. Use an offline review page if needed.",
        ),
      ),
    )
  }
  if str(q, "phase") == "choose" {
    notices.push(
      note(
        root,
        trans(
          root, "请先选定排序草案。", "Choose a draft order first.",
        ),
      ),
    )
  }
  let shown = str(root, "shownLink")
  if shown != "" {
    let copy = button("copy-link", trans(root, "复制链接", "Copy link"))
    let invite =
      $|<div class="invite"><input aria-label="\{esc(trans(root, "专属链接", "Private link"))}" id="link-text" readonly value="\{esc(shown)}"><div class="tools">\{copy}<a href="\{esc(shown)}" rel="noreferrer noopener" target="_blank">\{trans(root, "打开邀请页", "Open invitation")}</a></div></div>
    notices.push(invite)
  }
  let names = [
    ("given", trans(root, "名", "Given name")),
    ("family", trans(root, "姓", "Family name")),
    ("sortKey", trans(root, "排序拼写", "Sort name")),
    ("affiliations", trans(root, "单位", "Affiliations")),
    ("email", trans(root, "通讯邮箱", "Public email")),
    ("contact", trans(root, "邀请邮箱", "Invitation email")),
    ("orcid", "ORCID"),
  ]
  let rows = values(q, "authors")
    .map(author => {
      let id = str(author, "id")
      let response = response_for(q, id)
      let current = state_for(root, id)
      let contact = owner_contacts(root, author)
      let missing = if str(author, "contact") == "" {
        (
          $|<small>\{trans(root, "未填联络邮箱", "No contact email")}</small>
        )
      } else {
        ""
      }
      let response_meta = if is_object(response) {
        let via = if str(response, "via") == "online" {
          trans(root, "在线", "Online")
        } else {
          trans(root, "离线 · 待核实来源", "Offline · Verify source")
        }
        let date = str(response, "at")
        let date_short = if date.length() > 10 {
          date[:10].to_owned()
        } else {
          date
        }
        let response_note = if str(response, "note") == "" {
          ""
        } else {
          note(root, str(response, "note"), warning=true)
        }
        let response_html =
          $|<p class="meta">\{via} · \{trans(root, "署名", "Byline")} v\{esc(str(response, "orderVersion"))} / \{trans(root, "贡献", "Roles")} v\{esc(str(response, "creditVersion"))} · \{esc(date_short)}</p>\{response_note}
        response_html
      } else {
        ""
      }
      let change = prop(response, "change")
      let change_html = if is_object(change) {
        let fields : Array[String] = []
        for item in names {
          let (key, label) = item
          let old = prop(author, key)
          let changed = prop(change, key)
          if old != changed && !(changed is Null) {
            let before = field_value(old)
            let after = field_value(changed)
            let field_html =
              $|<p>\{esc(label)} · \{esc(if before == "" { "—" } else { before })} → <b>\{esc(after)}</b></p>
            fields.push(field_html)
          }
        }
        let can_accept = str(q, "phase") == "review"
        (
          $|<div class="change"><h3>\{trans(root, "资料变更", "Proposed changes")}</h3>\{fields.join("")}<div class="tools">\{button("accept", trans(root, "采纳并重新确认", "Accept and reopen review"), id=id, disabled=!can_accept)}\{button("reject", trans(root, "保留原资料", "Keep original"), id=id, disabled=!can_accept)}</div></div>
        )
      } else {
        ""
      }
      let personal = if str(q, "phase") == "review" {
        button(
          "personal",
          trans(root, "下载个人确认页", "Download review page"),
          id~,
          disabled=is_object(change),
        )
      } else {
        ""
      }
      let links = if hosting {
        share_actions(root, q, author, share)
      } else if online {
        let disabled = str(author, "contact") == "" ||
          str(q, "phase") == "choose"
        button(
          "invite",
          trans(root, "生成专属链接", "Create private link"),
          id~,
          disabled~,
        ) +
        (if preview {
          ""
        } else {
          button(
            "send",
            trans(root, "发送邮件", "Send email"),
            id~,
            disabled~,
          )
        }) +
        button(
          "revoke",
          trans(root, "撤销访问", "Revoke access"),
          cls="plain",
          id~,
        )
      } else {
        ""
      }
      (
        $|<div class="response entry"><div class="line"><h3>\{esc(display(author))}</h3><div class="decisions">\{trans(root, "署名", "Byline")} \{state_mark(root, str(current, "order"))}　\{trans(root, "贡献", "Roles")} \{state_mark(root, str(current, "credit"))}</div></div>\{contact}\{missing}\{response_meta}\{change_html}<div class="tools">\{personal}\{links}</div></div>
      )
    })
    .join("")
  let empty = if rows == "" {
    note(root, trans(root, "请先添加作者。", "Add authors first."))
  } else {
    ""
  }
  (
    $|<div class="split"><section>\{top}\{notices.join("")}\{rows}\{empty}</section>\{summary(root, q)}</div>
  )
}

///|
fn export_view(root : Json, q : Json) -> String {
  let authors = values(q, "authors")
  if authors.is_empty() {
    return note(
      root,
      trans(root, "请先添加作者。", "Add authors first."),
    )
  }
  let issue_values = values(root, "issues").map(text)
  let tex = prop(root, "tex")
  let tex_error = str(root, "texError")
  if tex_error != "" {
    return note(root, tex_error, warning=true)
  }
  let fmt = str(root, "fmt")
  let formats = [
    ("revtex", "REVTeX 4.2"),
    ("elsevier", "Elsevier"),
    ("springer", "Springer Nature"),
    ("ieee", trans(root, "IEEE 会议", "IEEE Conference")),
    ("aas", "AASTeX 6.3.1"),
    ("article", "article"),
  ]
  let format_buttons = formats
    .map(fn(item) {
      let (key, label) = item
      button(
        "format",
        label,
        cls=if key == fmt { "active" } else { "" },
        id=key,
      )
    })
    .join("")
  let problem_note = if !issue_values.is_empty() {
    note(
      root,
      trans(root, "草稿 · ", "Draft · ") +
      issue_values.join(trans(root, "、", ", ")),
    )
  } else {
    ""
  }
  let prefix = if !issue_values.is_empty() {
    "% DRAFT - author review incomplete\n"
  } else {
    ""
  }
  let authors_tex = esc(prefix + str(tex, "authors"))
  let contributions_tex = esc(prefix + str(tex, "contributions"))
  let main_tex = esc(prefix + str(tex, "main"))
  let placement = match fmt {
    "revtex" =>
      trans(
        root, "标题后、摘要前，使用 superscriptaddress。", "After title, before abstract. Use superscriptaddress.",
      )
    "elsevier" =>
      trans(
        root, "放在 frontmatter 内，标题后、摘要前。", "Inside frontmatter, after title and before abstract.",
      )
    "springer" =>
      trans(
        root, "使用 sn-jnl 和 amsmath，放在标题后、摘要前。", "Use sn-jnl and amsmath. Insert after title, before abstract.",
      )
    "ieee" =>
      trans(
        root, "在 IEEEtran 会议模式下启用 IEEEoverridecommandlockouts。",
        "Use IEEEtran conference mode with IEEEoverridecommandlockouts.",
      )
    "aas" =>
      trans(
        root, "使用 aastex631，放在标题后、摘要前。", "Use aastex631. Insert after title, before abstract.",
      )
    _ =>
      trans(
        root, "加载 authblk，放在标题后、maketitle 前。", "Load authblk. Insert after title, before maketitle.",
      )
  }
  let blocks = [
      (
        "authors",
        trans(root, "作者与单位", "Authors and affiliations"),
        authors_tex,
      ),
      (
        "contributions",
        trans(root, "贡献声明", "Contributions"),
        contributions_tex,
      ),
      ("main", trans(root, "完整样稿", "Full example"), main_tex),
    ]
    .map(fn(item) {
      let (key, title, content) = item
      let cjk_hint = if str(tex, "main").contains("xeCJK") {
        " XeLaTeX"
      } else {
        ""
      }
      let hint = if key == "authors" {
        let html =
          $|<small>\{esc(placement)}\{cjk_hint}</small>
        html
      } else {
        ""
      }
      let disabled = if !issue_values.is_empty() { true } else { false }
      (
        $|<div class="entry"><div class="line"><h3>\{title}</h3><div class="tools">\{button("copy", trans(root, "复制", "Copy"), id=key)}\{button("tex", trans(root, "下载 ", "Download ") + key + ".tex", id=key, disabled=disabled)}</div></div>\{hint}<pre tabindex="0" id="tex-\{key}">\{content}</pre></div>
      )
    })
    .join("")
  (
    $|<section class="latex"><div class="tools formats">\{format_buttons}</div>\{problem_note}\{blocks}</section>
  )
}

///|
fn project_tools(root : Json, q : Json) -> String {
  let hosting = flag(root, "hosting")
  let online = flag(root, "online")
  let phase = str(q, "phase")
  let tools : Array[String] = []
  if hosting {
    tools.push(button("library", trans(root, "本机项目", "Projects")))
  }
  tools.push(button("new", trans(root, "新建", "New")))
  let import_label = if hosting {
    trans(root, "导入", "Import")
  } else {
    trans(root, "打开", "Open")
  }
  let import_control =
    $|<label class="upload">\{esc(import_label)}<input aria-label="\{esc(import_label)}" type="file" accept=".json" data-read="project"></label>
  tools.push(import_control)
  let save_label = if hosting {
    trans(root, "导出副本", "Export copy")
  } else {
    trans(root, "保存", "Save")
  }
  tools.push(button("save", save_label, disabled=online && phase == "collect"))
  if !flag(root, "draft") {
    tools.push(button("sample", trans(root, "示例", "Example")))
  }
  (
    $|<div class="tools files">\{tools.join("")}</div>
  )
}

///|
fn shell(root : Json, q : Json, body : String, page : String) -> String {
  let hosting = flag(root, "hosting")
  let network = flag(root, "network")
  let online = flag(root, "online")
  let preview = flag(root, "preview")
  let share = prop(root, "sharing")
  let mode = if hosting {
    ""
  } else if network {
    if preview {
      trans(root, "本机演练 · 不发信", "Rehearsal · No email")
    } else if online {
      trans(root, "在线协作", "Online")
    } else {
      trans(root, "本地草稿", "Local draft")
    }
  } else {
    trans(root, "离线", "Offline")
  }
  let is_guest = flag(root, "participant") || flag(root, "inspecting")
  let role = if is_guest {
    trans(root, "合作者", "Co-author")
  } else {
    trans(root, "投稿负责人", "Submitting author")
  }
  let corner = if hosting && !is_guest {
    share_control(root, q, share) +
    button("language", trans(root, "English", "中文"), cls="language")
  } else {
    (
      $|<small>\{esc(mode)}</small>\{button("language", trans(root, "English", "中文"), cls="language")}
    )
  }
  let tabs = [
      ("authors", trans(root, "作者名单", "Authors")),
      ("order", trans(root, "排序提案", "Order")),
      ("review", trans(root, "收集确认", "Approvals")),
      ("export", trans(root, "LaTeX 导出", "LaTeX")),
      ("checker", trans(root, "贡献表校验", "CRediT checker")),
    ]
    .map(fn(item) {
      let (key, label) = item
      button("goto", label, cls=if key == page { "active" } else { "" }, id=key)
    })
    .join("")
  let state = prop(root, "state")
  let authors = values(q, "authors")
  let info : Array[String] = []
  if flag(root, "draft") {
    info.push(trans(root, "示例", "Example"))
  }
  if online {
    info.push(
      if hosting {
        trans(root, "已存于本机", "Saved locally")
      } else {
        trans(root, "已连接", "Connected")
      },
    )
  }
  if flag(root, "dirty") {
    info.push(trans(root, "未保存", "Unsaved"))
  }
  let status = if info.is_empty() { "" } else { esc(info.join(" · ")) + "　" }
  let meta =
    $|<div class="metric">\{status}\{trans(root, "已确认", "Approved")} <b>\{esc(str(state, "complete"))} / \{authors.length()}</b></div>
  let title = str(q, "title")
  let headline = if str(q, "phase") == "review" {
    button(
      "title",
      title,
      cls="title",
      aria=trans(root, "修改标题", "Edit title") + " · " + title,
    )
  } else {
    esc(title)
  }
  (
    $|<header class="mast"><div class="brand"><strong>ContribCheck</strong><small>\{role}</small></div>\{project_tools(root, q)}<div class="tools corner">\{corner}</div></header>
    $|<div class="title-line"><h1>\{headline}</h1>\{meta}</div><nav aria-label="\{esc(trans(root, "工作区", "Workspace"))}">\{tabs}</nav>\{body}
  )
}

///|
fn render_page(root : Json) -> String {
  let q = project(root)
  let page = str(root, "page")
  let content = match page {
    "authors" => people(root, q)
    "order" => order_view(root, q)
    "review" => review_view(root, q)
    "export" => export_view(root, q)
    "checker" => ""
    _ => people(root, q)
  }
  shell(root, q, content, page)
}

///|
/// Render the complete owner workspace from a JSON presentation envelope.
pub fn render(input : String) -> String {
  let root = @json.parse(input) catch { _ => return "" }
  if !is_object(prop(root, "p")) {
    return ""
  }
  render_page(root)
}
