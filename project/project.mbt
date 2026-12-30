/// ContribCheck's project/receipt workflow.
///
/// The browser adapter passes one standard JSON command to `command`.  The
/// project package owns validation, versioning, privacy projection, anonymous
/// ballot handling, and export policy.  Keeping the boundary as JSON also
/// makes the same rules usable by the CLI and the offline page.

///|
priv suberror ProjectError {
  ProjectError(String)
}

///|
fn[T] fail(message : String) -> T raise ProjectError {
  raise ProjectError(message)
}

///|
fn output_ok(value : Json) -> String {
  let object = Map([])
  object["ok"] = @json.Json::boolean(true)
  object["value"] = value
  @json.Json::object(object).stringify()
}

///|
fn output_error(message : String) -> String {
  let object = Map([])
  object["ok"] = @json.Json::boolean(false)
  object["error"] = @json.Json::string(message)
  @json.Json::object(object).stringify()
}

///|
fn prop(object : Map[String, Json], key : String) -> Json {
  object.get(key).unwrap_or(@json.Json::null())
}

///|
fn object(value : Json) -> Map[String, Json] raise ProjectError {
  match value {
    @json.Json::Object(value) => value
    _ => fail("需要 JSON 对象")
  }
}

///|
fn text(value : Json, message : String) -> String raise ProjectError {
  match value {
    @json.Json::String(value) => value
    _ => fail(message)
  }
}

///|
fn text_or(
  object : Map[String, Json],
  key : String,
  fallback : String,
) -> String {
  match prop(object, key) {
    @json.Json::String(value) => value
    _ => fallback
  }
}

///|
fn flag_or(object : Map[String, Json], key : String, fallback : Bool) -> Bool {
  match prop(object, key) {
    @json.Json::True => true
    @json.Json::False => false
    _ => fallback
  }
}

///|
fn number(value : Json, message : String) -> Int32 raise ProjectError {
  match value {
    @json.Json::Number(value, ..) if value >= -2147483648.0 &&
      value <= 2147483647.0 &&
      value == value.floor() => value.to_int()
    _ => fail(message)
  }
}

///|
fn items(value : Json, message : String) -> Array[Json] raise ProjectError {
  match value {
    @json.Json::Array(value) => value
    _ => fail(message)
  }
}

///|
fn items_or(
  object : Map[String, Json],
  key : String,
) -> Array[Json] raise ProjectError {
  match prop(object, key) {
    @json.Json::Array(value) => value
    @json.Json::Null => []
    _ => fail("字段格式无效")
  }
}

///|
fn json_strings(values : Array[String]) -> Json {
  @json.Json::array(values.map(value => @json.Json::string(value)))
}

///|
fn strings(value : Json, message : String) -> Array[String] raise ProjectError {
  items(value, message).map(item => text(item, message))
}

///|
fn clean(value : String, limit : Int32) -> String raise ProjectError {
  if value.length() > limit {
    fail("字段过长或含控制字符")
  }
  for ch in value.to_array() {
    let code = ch.to_int()
    if code < 0x20 || code == 0x7F {
      fail("字段过长或含控制字符")
    }
  }
  value.trim().to_owned()
}

///|
fn field_text(
  source : Map[String, Json],
  key : String,
) -> String raise ProjectError {
  text(prop(source, key), "字段过长或含控制字符")
}

///|
/// Schema 1 treats an omitted sort key and an empty change as absent.
fn absent(value : Json) -> Bool {
  match value {
    Null | False | String("") => true
    Number(n, ..) => n == 0.0
    _ => false
  }
}

///|
fn valid_key(value : String) -> Bool {
  if value.is_empty() || value.length() > 80 {
    return false
  }
  for ch in value.to_array() {
    if !((ch >= 'a' && ch <= 'z') ||
      (ch >= 'A' && ch <= 'Z') ||
      (ch >= '0' && ch <= '9') ||
      ch == '_' ||
      ch == '-') {
      return false
    }
  }
  true
}

///|
fn key(value : String) -> String raise ProjectError {
  if !valid_key(value) {
    fail("编号无效")
  }
  value
}

///|
fn valid_mail(value : String) -> Bool {
  if value.is_empty() {
    return true
  }
  let chars = value.to_array()
  let mut position = -1
  let mut at_count = 0
  for i, ch in chars {
    if ch == '@' {
      position = i
      at_count += 1
    }
  }
  if at_count != 1 || position <= 0 || position + 1 >= chars.length() {
    return false
  }
  let mut has_dot = false
  for i in (position + 1)..<chars.length() {
    if chars[i] == '.' {
      has_dot = true
    }
  }
  if !has_dot {
    return false
  }
  // Keep the browser rule deliberately conservative and ASCII-only.  It is
  // the same shape accepted by the original form and avoids guessing IDNs.
  for i, ch in value.to_array() {
    if i == position {
      continue
    }
    let is_local = i < position
    let allowed = if is_local {
      (ch >= 'a' && ch <= 'z') ||
      (ch >= 'A' && ch <= 'Z') ||
      (ch >= '0' && ch <= '9') ||
      ch == '_' ||
      ch == '.' ||
      ch == '+' ||
      ch == '%' ||
      ch == '-'
    } else {
      (ch >= 'a' && ch <= 'z') ||
      (ch >= 'A' && ch <= 'Z') ||
      (ch >= '0' && ch <= '9') ||
      ch == '.' ||
      ch == '-'
    }
    if !allowed {
      return false
    }
  }
  let mut last_dot = -1
  let mut dot_count = 0
  for i in (position + 1)..<chars.length() {
    if chars[i] == '.' {
      last_dot = i
      dot_count += 1
    }
  }
  if dot_count < 1 ||
    last_dot <= position + 1 ||
    chars.length() - last_dot - 1 < 2 {
    return false
  }
  for i in (last_dot + 1)..<chars.length() {
    let ch = chars[i]
    if !((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      return false
    }
  }
  true
}

///|
fn mail(value : String) -> String raise ProjectError {
  let value = clean(value, 254)
  if !valid_mail(value) {
    fail("请核对邮箱格式")
  }
  value
}

///|
fn orcid(value : String) -> String raise ProjectError {
  let mut value = clean(value, 180).to_upper()
  for prefix in ["HTTPS://ORCID.ORG/", "HTTP://ORCID.ORG/"] {
    if value.has_prefix(prefix) {
      value = value[prefix.length():].to_owned()
      break
    }
  }
  value = value.replace_all(old="-", new="")
  value = value.replace_all(old=" ", new="").to_upper()
  if value.is_empty() {
    return ""
  }
  if value.length() != 16 || value.to_array().length() != 16 {
    fail("ORCID 需要 16 位")
  }
  let chars = value.to_array()
  let mut sum : Int32 = 0
  for i in 0..<15 {
    guard chars[i] >= '0' && chars[i] <= '9' else {
      fail("ORCID 需要 16 位")
    }
    sum = (sum + (chars[i].to_int() - '0'.to_int())) * 2
  }
  let check = (12 - sum % 11) % 11
  let expected = if check == 10 {
    'X'
  } else {
    ('0'.to_int() + check).to_char().unwrap()
  }
  if chars[15] != 'X' && !(chars[15] >= '0' && chars[15] <= '9') {
    fail("ORCID 需要 16 位")
  }
  if chars[15] != expected {
    fail("ORCID 末位校验不通过")
  }
  value[0:4].to_owned() +
  "-" +
  value[4:8].to_owned() +
  "-" +
  value[8:12].to_owned() +
  "-" +
  value[12:16].to_owned()
}

///|
fn role_labels() -> Array[String] {
  @roles.catalog().map(role => role.label)
}

///|
fn role_at(index : Int32) -> String {
  @roles.catalog()[index].label
}

///|
fn find_author(
  project : Map[String, Json],
  id : String,
) -> Json? raise ProjectError {
  for item in items(prop(project, "authors"), "作者列表格式无效") {
    let author = object(item)
    if text_or(author, "id", "") == id {
      return Some(item)
    }
  }
  None
}

///|
fn find_response(
  project : Map[String, Json],
  id : String,
) -> Json? raise ProjectError {
  for item in items(prop(project, "responses"), "回执格式无效") {
    let response = object(item)
    if text_or(response, "id", "") == id {
      return Some(item)
    }
  }
  None
}

///|
fn public_part(authors : Array[Json]) -> Json raise ProjectError {
  let result : Array[Json] = []
  for raw in authors {
    let author = object(raw)
    let value = Map([])
    for
      field in [
        "id", "given", "family", "affiliations", "equal", "corresponding",
      ] {
      value[field] = prop(author, field)
    }
    value["email"] = if flag_or(author, "corresponding", false) {
      @json.Json::string(text_or(author, "email", ""))
    } else {
      @json.Json::string("")
    }
    value["sortKey"] = @json.Json::string(text_or(author, "sortKey", ""))
    result.push(@json.Json::object(value))
  }
  @json.Json::array(result)
}

///|
fn credit_part(authors : Array[Json]) -> Json raise ProjectError {
  let sorted : Array[(String, Json)] = []
  for raw in authors {
    sorted.push((text_or(object(raw), "id", ""), raw))
  }
  sorted.sort_by((left, right) => left.0.lexical_compare(right.0))
  let result : Array[Json] = []
  for (_, raw) in sorted {
    let author = object(raw)
    let roles = strings(
      prop(author, "roles"),
      "贡献角色不在标准列表中",
    )
    roles.sort_by((left, right) => left.lexical_compare(right))
    result.push(
      @json.Json::array([
        @json.Json::string(text_or(author, "id", "")),
        @json.Json::string(text_or(author, "given", "")),
        @json.Json::string(text_or(author, "family", "")),
        json_strings(roles),
      ]),
    )
  }
  @json.Json::array(result)
}

///|
fn replace_project(
  project : Map[String, Json],
  raw_authors : Array[Json],
  title : String,
) -> Unit raise ProjectError {
  if text_or(project, "phase", "") != "review" {
    fail("征集期间名单已冻结，结束征集后才能编辑")
  }
  let authors = raw_authors.map(author_json)
  let previous_authors = items(
    prop(project, "authors"),
    "作者列表格式无效",
  )
  let title_changed = title != text_or(project, "title", "")
  if title_changed || !same(public_part(authors), public_part(previous_authors)) {
    let version = number(prop(project, "orderVersion"), "无效的版本号")
    project["orderVersion"] = integer(revision(version + 1))
  }
  if title_changed || !same(credit_part(authors), credit_part(previous_authors)) {
    let version = number(prop(project, "creditVersion"), "无效的版本号")
    project["creditVersion"] = integer(revision(version + 1))
  }
  project["authors"] = @json.Json::array(authors)
  project["title"] = @json.Json::string(title)
  let author_ids = authors.map(author => text_or(object(author), "id", ""))
  project["responses"] = @json.Json::array(
    items(prop(project, "responses"), "回执格式无效").filter(response => {
      author_ids.contains(text_or(object(response), "id", ""))
    }),
  )
}

///|
fn merge_author(author : Json, profile : Json) -> Json raise ProjectError {
  let result = object(author).copy()
  for key, value in object(profile) {
    result[key] = value
  }
  @json.Json::object(result)
}

///|
fn grouped_proposals(evaluation : Json) -> Json raise ProjectError {
  let result : Array[Json] = []
  for raw in items(prop(object(evaluation), "choices"), "方案数异常") {
    let choice = object(raw)
    let ids = prop(choice, "ids")
    let count = number(prop(choice, "count"), "方案数异常")
    for _ in 0..<count {
      result.push(ids)
    }
  }
  @json.Json::array(result)
}

///|
fn update_project(input : Map[String, Json]) -> Json raise ProjectError {
  let project = object(read_project(prop(input, "project")))
  let command = object(prop(input, "command"))
  let operation = text_or(command, "op", "")
  match operation {
    "edit" => {
      let updated = author_json(prop(command, "author"))
      let id = text_or(object(updated), "id", "")
      let old = find_author(project, id)
      if find_response(project, id) is Some(response) &&
        prop(object(response), "change") != @json.Json::null() {
        fail("请先处理此作者的资料修改")
      }
      let authors = items(prop(project, "authors"), "作者列表格式无效")
      let next = match old {
        Some(_) =>
          authors.map(author => {
            if text_or(object(author), "id", "") == id {
              updated
            } else {
              author
            }
          })
        None => authors + [updated]
      }
      replace_project(project, next, text_or(project, "title", ""))
      if old is Some(old_author) &&
        text_or(object(old_author), "contact", "") !=
        text_or(object(updated), "contact", "") {
        project["responses"] = @json.Json::array(
          items(prop(project, "responses"), "回执格式无效").filter(response => {
            text_or(object(response), "id", "") != id
          }),
        )
      }
    }
    "title" => {
      let authors = items(prop(project, "authors"), "作者列表格式无效")
      replace_project(
        project,
        authors,
        clean(
          text(prop(command, "title"), "字段过长或含控制字符"),
          360,
        ),
      )
    }
    "remove" => {
      let id = key(text(prop(command, "id"), "编号无效"))
      if find_author(project, id) is None {
        fail("找不到此作者")
      }
      let authors = items(prop(project, "authors"), "作者列表格式无效").filter(author => {
          text_or(object(author), "id", "") != id
        },
      )
      replace_project(project, authors, text_or(project, "title", ""))
    }
    "alphabet" => {
      let evaluation = status_json(
        project,
        sort_authors=prop(input, "sortAuthors"),
      )
      let ids = permutation(project, prop(object(evaluation), "alphabetical"))
      replace_project(
        project,
        ids.map(id => require_author(project, id)),
        text_or(project, "title", ""),
      )
      project["source"] = @json.Json::string("姓氏字母序草案")
    }
    "reorder" => {
      let ids = permutation(project, prop(command, "ids"))
      replace_project(
        project,
        ids.map(id => require_author(project, id)),
        text_or(project, "title", ""),
      )
      project["source"] = @json.Json::string("负责人草案")
    }
    "collect" => {
      if text_or(project, "phase", "") != "review" ||
        items(prop(project, "authors"), "作者列表格式无效").length() < 2 {
        fail("至少需要两名作者才能征集")
      }
      project["phase"] = @json.Json::string("collect")
      project["round"] = integer(
        revision(number(prop(project, "round"), "无效的版本号") + 1),
      )
      project["proposals"] = @json.Json::array([])
      project["used"] = @json.Json::array([])
      project["orderVersion"] = integer(
        revision(
          number(prop(project, "orderVersion"), "无效的版本号") + 1,
        ),
      )
    }
    _ => ()
  }
  if operation == "edit" ||
    operation == "title" ||
    operation == "remove" ||
    operation == "alphabet" ||
    operation == "reorder" ||
    operation == "collect" {
    return read_project(@json.Json::object(project))
  }
  match operation {
    "ballot" => {
      let ballot = object(prop(command, "ballot"))
      if text_or(project, "phase", "") != "collect" ||
        text_or(ballot, "type", "") != "cc.proposal" ||
        text_or(ballot, "project", "") != text_or(project, "id", "") ||
        number(prop(ballot, "round"), "项目或征集轮次不符") !=
        number(prop(project, "round"), "项目或征集轮次不符") {
        fail("项目或征集轮次不符")
      }
      let nonce = key(text_or(ballot, "nonce", ""))
      let used = items(prop(project, "used"), "方案数异常").map(item => {
        text(item, "编号无效")
      })
      if used.contains(nonce) {
        fail("此方案已导入")
      }
      if items(prop(project, "proposals"), "方案数异常").length() >=
        items(prop(project, "authors"), "作者列表格式无效").length() {
        fail("提案数量已达团队人数，请核对是否重复提交")
      }
      let ids = permutation(project, prop(ballot, "ids"))
      let proposals = items(prop(project, "proposals"), "方案数异常")
      proposals.push(json_strings(ids))
      project["proposals"] = @json.Json::array(proposals)
      let used_json = items(prop(project, "used"), "方案数异常")
      used_json.push(@json.Json::string(nonce))
      project["used"] = @json.Json::array(used_json)
    }
    "close" => {
      if text_or(project, "phase", "") != "collect" {
        fail("当前未征集")
      }
      let proposals = items(prop(project, "proposals"), "方案数异常")
      if !proposals.is_empty() {
        project["phase"] = @json.Json::string("choose")
        project["proposals"] = grouped_proposals(status_json(project))
        project["used"] = @json.Json::array([])
      } else {
        project["phase"] = @json.Json::string("review")
        let evaluation = status_json(
          project,
          sort_authors=prop(input, "sortAuthors"),
        )
        let ids = permutation(project, prop(object(evaluation), "alphabetical"))
        replace_project(
          project,
          ids.map(id => require_author(project, id)),
          text_or(project, "title", ""),
        )
        project["source"] = @json.Json::string(
          "无人提案 · 姓氏字母序草案",
        )
      }
    }
    "choose" => {
      if text_or(project, "phase", "") != "choose" {
        fail("请选择本轮汇总的方案")
      }
      let ids = permutation(project, prop(command, "ids"))
      let expected = json_strings(ids)
      let found = items(prop(project, "proposals"), "方案数异常").any(proposal => {
        same(proposal, expected)
      })
      if !found {
        fail("请选择本轮汇总的方案")
      }
      project["phase"] = @json.Json::string("review")
      replace_project(
        project,
        ids.map(id => require_author(project, id)),
        text_or(project, "title", ""),
      )
      project["source"] = @json.Json::string("匿名征集草案")
      project["proposals"] = @json.Json::array([])
      project["used"] = @json.Json::array([])
    }
    "receipt" => {
      let receipt = object(prop(command, "receipt"))
      if text_or(receipt, "type", "") != "cc.receipt" ||
        text_or(receipt, "project", "") != text_or(project, "id", "") ||
        text_or(project, "phase", "") != "review" {
        fail("回执不属于本项目或尚在征集")
      }
      let id = key(text_or(receipt, "id", ""))
      let author = require_author(project, id)
      let old = find_response(project, id)
      let rid = text_or(receipt, "rid", "")
      if old is Some(previous) && text_or(object(previous), "rid", "") == rid {
        fail("已收到这份回执")
      }
      let previous_rid = match old {
        Some(previous) => text_or(object(previous), "rid", "")
        None => ""
      }
      if @json.to_json(previous_rid) != prop(receipt, "previous") {
        fail(
          "已有较新的回执，请重新获取确认页，旧回执不会覆盖新意见",
        )
      }
      if number(
          prop(receipt, "orderVersion"),
          "回执版本已过期，请按当前版本重新确认",
        ) !=
        number(
          prop(project, "orderVersion"),
          "回执版本已过期，请按当前版本重新确认",
        ) ||
        number(
          prop(receipt, "creditVersion"),
          "回执版本已过期，请按当前版本重新确认",
        ) !=
        number(
          prop(project, "creditVersion"),
          "回执版本已过期，请按当前版本重新确认",
        ) {
        fail("回执版本已过期，请按当前版本重新确认")
      }
      if old is Some(previous) &&
        prop(object(previous), "change") != @json.Json::null() {
        fail("负责人尚未处理上次的资料变更")
      }
      let card = profile_json(prop(receipt, "profile"))
      let card_object = object(card)
      if items(
          prop(card_object, "affiliations"),
          "请填写所属单位，独立研究者可填写 Independent researcher",
        ).is_empty() {
        fail(
          "请填写所属单位，独立研究者可填写 Independent researcher",
        )
      }
      if flag_or(object(author), "corresponding", false) &&
        text_or(card_object, "email", "").is_empty() {
        fail("通讯作者须填写同意公开的邮箱")
      }
      let reply = Map([])
      for
        field in [
          "id", "rid", "order", "credit", "orderVersion", "creditVersion", "note",
        ] {
        reply[field] = prop(receipt, field)
      }
      reply["via"] = @json.Json::string(
        if text_or(command, "via", "") == "online" {
          "online"
        } else {
          "offline"
        },
      )
      reply["at"] = @json.Json::string(text_or(command, "at", ""))
      reply["change"] = if same(profile_json(author), card) {
        @json.Json::null()
      } else {
        card
      }
      let normalized_reply = object(clean_reply(@json.Json::object(reply)))
      if prop(normalized_reply, "change") != @json.Json::null() &&
        text_or(normalized_reply, "order", "") == "yes" {
        normalized_reply["order"] = @json.Json::string("pending")
      }
      let responses = items(prop(project, "responses"), "回执格式无效").filter(response => {
          text_or(object(response), "id", "") != id
        },
      )
      responses.push(@json.Json::object(normalized_reply))
      project["responses"] = @json.Json::array(responses)
    }
    "resolve" => {
      let id = key(text_or(command, "id", ""))
      let old = find_response(project, id)
      guard old is Some(response) else { fail("没有待处理的资料") }
      let response_object = object(response)
      let change = prop(response_object, "change")
      if change == @json.Json::null() {
        fail("没有待处理的资料")
      }
      if flag_or(command, "accept", false) {
        let authors = items(
          prop(project, "authors"),
          "作者列表格式无效",
        ).map(author => {
          if text_or(object(author), "id", "") == id {
            merge_author(author, change)
          } else {
            author
          }
        })
        replace_project(project, authors, text_or(project, "title", ""))
      }
      response_object["change"] = @json.Json::null()
      if text_or(response_object, "order", "") != "no" {
        response_object["order"] = @json.Json::string("pending")
      }
      response_object["rid"] = @json.Json::string(
        key(text_or(command, "uid", "")),
      )
    }
    _ => fail("未识别的操作")
  }
  read_project(@json.Json::object(project))
}

///|
fn profile_json(value : Json) -> Json raise ProjectError {
  let source = object(value)
  let raw_affiliations = match prop(source, "affiliations") {
    @json.Json::Array(values) => values
    _ => fail("请逐行填写单位，最多 12 个")
  }
  if raw_affiliations.length() > 12 {
    fail("请逐行填写单位，最多 12 个")
  }
  let affiliations : Array[String] = []
  for item in raw_affiliations {
    let affiliation = clean(text(item, "字段过长或含控制字符"), 360)
    if affiliation != "" && !affiliations.contains(affiliation) {
      affiliations.push(affiliation)
    }
  }
  let result = Map([])
  result["given"] = @json.Json::string(clean(field_text(source, "given"), 180))
  let family = clean(field_text(source, "family"), 180)
  if family.is_empty() {
    fail("请填写姓氏，单名作者可填全名")
  }
  result["family"] = @json.Json::string(family)
  result["sortKey"] = @json.Json::string(
    if absent(prop(source, "sortKey")) {
      ""
    } else {
      clean(field_text(source, "sortKey"), 180)
    },
  )
  result["affiliations"] = json_strings(affiliations)
  result["email"] = @json.Json::string(mail(field_text(source, "email")))
  result["contact"] = @json.Json::string(mail(field_text(source, "contact")))
  result["orcid"] = @json.Json::string(orcid(field_text(source, "orcid")))
  @json.Json::object(result)
}

///|
fn author_json(value : Json) -> Json raise ProjectError {
  let source = object(value)
  let raw_roles = match prop(source, "roles") {
    @json.Json::Array(values) => values
    _ => fail("贡献角色不在标准列表中")
  }
  if raw_roles.length() > 14 {
    fail("贡献角色不在标准列表中")
  }
  let labels = role_labels()
  let roles : Array[String] = []
  for item in raw_roles {
    let role = text(item, "贡献角色不在标准列表中")
    if !labels.contains(role) {
      fail("贡献角色不在标准列表中")
    }
    if !roles.contains(role) {
      roles.push(role)
    }
  }
  let result = object(profile_json(value))
  result["id"] = @json.Json::string(key(text_or(source, "id", "")))
  result["roles"] = json_strings(roles)
  result["corresponding"] = @json.Json::boolean(
    flag_or(source, "corresponding", false),
  )
  result["equal"] = @json.Json::boolean(flag_or(source, "equal", false))
  @json.Json::object(result)
}

///|
fn public_author(value : Json) -> Json raise ProjectError {
  let source = object(value)
  let result = Map([])
  for
    key in [
      "id", "given", "family", "affiliations", "roles", "equal", "corresponding",
    ] {
    result[key] = prop(source, key)
  }
  result["email"] = if flag_or(source, "corresponding", false) {
    @json.Json::string(text_or(source, "email", ""))
  } else {
    @json.Json::string("")
  }
  @json.Json::object(result)
}

///|
fn display_name(value : Json) -> String raise ProjectError {
  let source = object(value)
  let given = text_or(source, "given", "")
  let family = text_or(source, "family", "")
  if given.is_empty() {
    family
  } else if family.is_empty() {
    given
  } else if has_han(family) && has_han(given) {
    family + given
  } else {
    given + " " + family
  }
}

///|
fn has_han(value : String) -> Bool {
  for ch in value.to_array() {
    if ch.to_int() >= 0x3400 && ch.to_int() <= 0x9FFF {
      return true
    }
  }
  false
}

///|
fn same(left : Json, right : Json) -> Bool {
  left == right
}

///|
fn project_author_ids(
  project : Map[String, Json],
) -> Array[String] raise ProjectError {
  items(prop(project, "authors"), "作者列表格式无效").map(item => {
    let author = object(item)
    text(author.get("id").unwrap_or(@json.Json::null()), "编号无效")
  })
}

///|
fn require_author(
  project : Map[String, Json],
  id : String,
) -> Json raise ProjectError {
  for item in items(prop(project, "authors"), "作者列表格式无效") {
    let author = object(item)
    if text_or(author, "id", "") == id {
      return item
    }
  }
  fail("找不到此作者")
}

///|
fn permutation(
  project : Map[String, Json],
  value : Json,
) -> Array[String] raise ProjectError {
  let ids = strings(value, "排序必须包含每位作者且仅出现一次")
  let authors = project_author_ids(project)
  if ids.length() != authors.length() {
    fail("排序必须包含每位作者且仅出现一次")
  }
  let seen : Map[String, Bool] = Map([])
  for id in ids {
    if !authors.contains(id) || seen.get(id) is Some(_) {
      fail("排序必须包含每位作者且仅出现一次")
    }
    seen[id] = true
  }
  ids
}

///|
fn revision(value : Int32) -> Int32 raise ProjectError {
  if value < 0 || value >= 100000000 {
    fail("无效的版本号")
  }
  value
}

///|
fn decision(value : String) -> String raise ProjectError {
  if value != "yes" && value != "no" && value != "pending" {
    fail("确认选项无效")
  }
  value
}

///|
fn integer(value : Int32) -> Json {
  @json.Json::number(value.to_double())
}

///|
fn create_project(
  title : String,
  authors : Array[Json],
  id : String,
) -> Json raise ProjectError {
  let result = Map([])
  result["type"] = @json.Json::string("cc.project")
  result["schema"] = integer(1)
  result["id"] = @json.Json::string(key(id))
  result["title"] = @json.Json::string(clean(title, 360))
  result["authors"] = @json.Json::array(authors.map(author_json))
  result["phase"] = @json.Json::string("review")
  result["round"] = integer(0)
  result["orderVersion"] = integer(1)
  result["creditVersion"] = integer(1)
  result["responses"] = @json.Json::array([])
  result["proposals"] = @json.Json::array([])
  result["used"] = @json.Json::array([])
  result["source"] = @json.Json::string("负责人草案")
  @json.Json::object(result)
}

///|
fn empty_evaluation() -> Json {
  let result = Map([])
  result["error"] = @json.Json::string("")
  result["alphabetical"] = @json.Json::array([])
  result["choices"] = @json.Json::array([])
  result["orderYes"] = integer(0)
  result["creditYes"] = integer(0)
  result["complete"] = integer(0)
  result["unanimous"] = @json.Json::boolean(false)
  result["states"] = @json.Json::array([])
  @json.Json::object(result)
}

///|
/// Collation hints come from the runtime, never from saved project fields.
fn status_json(
  project : Map[String, Json],
  sort_authors~ : Json = @json.null,
) -> Json raise ProjectError {
  let raw_authors = items(prop(project, "authors"), "作者列表格式无效")
  let hints : Map[String, Json] = Map([])
  if sort_authors is Array(values) {
    for value in values {
      let hint = object(value)
      hints[text_or(hint, "id", "")] = value
    }
  }
  if raw_authors.is_empty() {
    return empty_evaluation()
  }
  let consensus_authors : Array[Json] = []
  for raw in raw_authors {
    let author = object(raw)
    let item = Map([])
    item["id"] = prop(author, "id")
    let hint = object(hints.get(text_or(author, "id", "")).unwrap_or(raw))
    item["given"] = prop(hint, "given")
    item["family"] = prop(author, "family")
    let sort_key = text_or(hint, "sortKey", text_or(author, "family", ""))
    item["sortKey"] = @json.Json::string(sort_key)
    consensus_authors.push(@json.Json::object(item))
  }
  let request = Map([])
  request["authors"] = @json.Json::array(consensus_authors)
  request["proposals"] = prop(project, "proposals")
  request["orderVersion"] = prop(project, "orderVersion")
  request["creditVersion"] = prop(project, "creditVersion")
  let reduced : Array[Json] = []
  for raw in items(prop(project, "responses"), "回执格式无效") {
    let response = object(raw)
    let item = Map([])
    for key in ["id", "orderVersion", "creditVersion", "order", "credit"] {
      item[key] = prop(response, key)
    }
    reduced.push(@json.Json::object(item))
  }
  request["responses"] = @json.Json::array(reduced)
  let parsed = @json.parse(
    @consensus.evaluate(@json.Json::object(request).stringify()),
  ) catch {
    _ => fail("无法计算署名共识")
  }
  let result = object(parsed)
  let error = text_or(result, "error", "")
  if error != "" {
    fail(error)
  }
  parsed
}

///|
fn clean_reply(value : Json) -> Json raise ProjectError {
  let source = object(value)
  let note = clean(field_text(source, "note"), 1200)
  let order = decision(text_or(source, "order", ""))
  let credit = decision(text_or(source, "credit", ""))
  if (order == "no" || credit == "no") && note.is_empty() {
    fail("如有异议，请说明希望怎样修改")
  }
  let result = Map([])
  result["id"] = @json.Json::string(key(text_or(source, "id", "")))
  result["rid"] = @json.Json::string(key(text_or(source, "rid", "")))
  result["order"] = @json.Json::string(order)
  result["credit"] = @json.Json::string(credit)
  result["orderVersion"] = integer(
    revision(number(prop(source, "orderVersion"), "无效的版本号")),
  )
  result["creditVersion"] = integer(
    revision(number(prop(source, "creditVersion"), "无效的版本号")),
  )
  result["note"] = @json.Json::string(note)
  let change = prop(source, "change")
  result["change"] = if absent(change) {
    @json.null
  } else {
    profile_json(change)
  }
  result["at"] = @json.Json::string(clean(field_text(source, "at"), 60))
  result["via"] = @json.Json::string(
    if text_or(source, "via", "") == "online" {
      "online"
    } else {
      "offline"
    },
  )
  @json.Json::object(result)
}

///|
fn read_project(value : Json) -> Json raise ProjectError {
  let source = object(value)
  if text_or(source, "type", "") != "cc.project" ||
    number(prop(source, "schema"), "请选择 ContribCheck 项目文件") != 1 {
    fail("请选择 ContribCheck 项目文件")
  }
  let phase = text_or(source, "phase", "")
  if phase != "review" && phase != "collect" && phase != "choose" {
    fail("请选择 ContribCheck 项目文件")
  }
  let raw_authors = items(
    prop(source, "authors"),
    "作者或回执数异常，单项目最多 300 人",
  )
  let raw_responses = items(
    prop(source, "responses"),
    "作者或回执数异常，单项目最多 300 人",
  )
  if raw_authors.length() > 300 || raw_responses.length() > raw_authors.length() {
    fail("作者或回执数异常，单项目最多 300 人")
  }
  let normalized_authors = raw_authors.map(author_json)
  let result = Map([])
  result["type"] = @json.Json::string("cc.project")
  result["schema"] = integer(1)
  result["id"] = @json.Json::string(key(text_or(source, "id", "")))
  result["title"] = @json.Json::string(
    clean(
      text(
        source.get("title").unwrap_or(@json.Json::null()),
        "请填写论文标题",
      ),
      360,
    ),
  )
  if text_or(source, "title", "").trim().is_empty() {
    fail("请填写论文标题")
  }
  result["authors"] = @json.Json::array(normalized_authors)
  result["phase"] = @json.Json::string(phase)
  result["round"] = integer(
    revision(number(prop(source, "round"), "无效的版本号")),
  )
  result["orderVersion"] = integer(
    revision(number(prop(source, "orderVersion"), "无效的版本号")),
  )
  result["creditVersion"] = integer(
    revision(number(prop(source, "creditVersion"), "无效的版本号")),
  )
  result["source"] = @json.Json::string(
    clean(
      text(
        source.get("source").unwrap_or(@json.Json::null()),
        "字段过长或含控制字符",
      ),
      180,
    ),
  )
  let temporary = @json.Json::object(result)
  let temporary_object = object(temporary)
  let responses = raw_responses.map(clean_reply)
  temporary_object["responses"] = @json.Json::array(responses)
  let raw_proposals = items(
    source.get("proposals").unwrap_or(@json.Json::null()),
    "方案数异常",
  )
  let raw_used = items(
    source.get("used").unwrap_or(@json.Json::null()),
    "方案数异常",
  )
  if raw_proposals.length() > 300 || raw_used.length() > 300 {
    fail("方案数异常")
  }
  temporary_object["proposals"] = @json.Json::array(
    raw_proposals.map(proposal => {
      @json.Json::array(
        permutation(temporary_object, proposal).map(id => @json.Json::string(id)),
      )
    }),
  )
  temporary_object["used"] = @json.Json::array(
    raw_used.map(item => @json.Json::string(key(text(item, "编号无效")))),
  )
  if normalized_authors.is_empty() &&
    !(phase == "review" && raw_proposals.is_empty()) {
    fail("请先添加作者")
  }
  let result = @json.Json::object(temporary_object)
  status_json(temporary_object) |> ignore
  result
}

///|
fn request_base(project : Map[String, Json]) -> Json raise ProjectError {
  let result = Map([])
  result["type"] = @json.Json::string("cc.request")
  result["project"] = prop(project, "id")
  result["title"] = prop(project, "title")
  result["phase"] = prop(project, "phase")
  result["round"] = prop(project, "round")
  result["orderVersion"] = prop(project, "orderVersion")
  result["creditVersion"] = prop(project, "creditVersion")
  result["authors"] = @json.Json::array(
    items(prop(project, "authors"), "作者列表格式无效").map(
      public_author,
    ),
  )
  @json.Json::object(result)
}

///|
fn invite_project(
  project_value : Json,
  id : String,
  anonymous : Bool,
) -> Json raise ProjectError {
  let project = object(read_project(project_value))
  let result = object(request_base(project))
  if anonymous {
    if text_or(project, "phase", "") != "collect" {
      fail("请先开始征集")
    }
    return @json.Json::object(result)
  }
  let author = require_author(project, id)
  let response = find_response(project, id)
  result["id"] = @json.Json::string(id)
  result["profile"] = profile_json(author)
  result["previous"] = @json.Json::string(
    match response {
      Some(value) => text_or(object(value), "rid", "")
      None => ""
    },
  )
  result["pending"] = @json.Json::boolean(
    match response {
      Some(value) => prop(object(value), "change") != @json.Json::null()
      None => false
    },
  )
  result["prior"] = match response {
    None => @json.Json::null()
    Some(value) => {
      let source = object(value)
      let prior = Map([])
      let order = if number(prop(source, "orderVersion"), "无效的版本号") ==
        number(prop(project, "orderVersion"), "无效的版本号") {
        @json.Json::string(text_or(source, "order", "pending"))
      } else {
        @json.Json::string("pending")
      }
      let credit = if number(
          prop(source, "creditVersion"),
          "无效的版本号",
        ) ==
        number(prop(project, "creditVersion"), "无效的版本号") {
        @json.Json::string(text_or(source, "credit", "pending"))
      } else {
        @json.Json::string("pending")
      }
      prior["order"] = order
      prior["credit"] = credit
      prior["note"] = prop(source, "note")
      @json.Json::object(prior)
    }
  }
  @json.Json::object(result)
}

///|
fn issues_project(project_value : Json) -> Json raise ProjectError {
  let project = object(read_project(project_value))
  let issues : Array[Json] = []
  let authors = items(prop(project, "authors"), "作者列表格式无效")
  if authors.is_empty() {
    issues.push(@json.Json::string("尚无作者"))
  }
  if text_or(project, "phase", "") != "review" {
    issues.push(@json.Json::string("待确定排序草案"))
  }
  let corresponding_count = authors
    .filter(author => flag_or(object(author), "corresponding", false))
    .length()
  if corresponding_count == 0 {
    issues.push(@json.Json::string("尚未指定通讯作者"))
  }
  let equal_count = authors
    .filter(author => flag_or(object(author), "equal", false))
    .length()
  if equal_count == 1 {
    issues.push(@json.Json::string("只有一位作者标记了共同贡献"))
  }
  let orcids : Map[String, Bool] = Map([])
  for raw in authors {
    let author = object(raw)
    let name = display_name(raw)
    let roles = items_or(author, "roles")
    if roles.is_empty() {
      issues.push(@json.Json::string(name + " 缺贡献角色"))
    }
    if items_or(author, "affiliations").is_empty() {
      issues.push(@json.Json::string(name + " 缺单位"))
    }
    if flag_or(author, "corresponding", false) &&
      text_or(author, "email", "").is_empty() {
      issues.push(@json.Json::string(name + " 缺公开邮箱"))
    }
    let orcid = text_or(author, "orcid", "")
    if !orcid.is_empty() && orcids.get(orcid) is Some(_) {
      issues.push(
        @json.Json::string(name + " 与他人重复使用同一 ORCID"),
      )
    }
    if !orcid.is_empty() {
      orcids[orcid] = true
    }
  }
  if items(prop(project, "responses"), "回执格式无效").any(response => {
      prop(object(response), "change") != @json.Json::null()
    }) {
    issues.push(@json.Json::string("有待审核的资料变更"))
  }
  if !flag_or(object(status_json(project)), "unanimous", false) {
    issues.push(@json.Json::string("尚未全员确认署名和贡献"))
  }
  @json.Json::array(issues)
}

///|
fn latex_project(
  project_value : Json,
  template : String,
) -> Json raise ProjectError {
  let project = object(read_project(project_value))
  let request = Map([])
  request["template"] = @json.Json::string(template)
  request["title"] = prop(project, "title")
  request["authors"] = @json.Json::array(
    items(prop(project, "authors"), "作者列表格式无效").map(author => {
      let source = object(public_author(author))
      source["orcid"] = @json.Json::string("")
      @json.Json::object(source)
    }),
  )
  let rendered = @json.parse(
    @tex.render(@json.Json::object(request).stringify()),
  ) catch {
    _ => fail("无法生成 LaTeX")
  }
  let rendered_object = object(rendered)
  let error = text_or(rendered_object, "error", "")
  if error != "" {
    fail(error)
  }
  rendered
}

///|
fn blank_author(uid : String) -> Json {
  let result = Map([])
  result["id"] = @json.Json::string(uid)
  result["given"] = @json.Json::string("")
  result["family"] = @json.Json::string("")
  result["affiliations"] = @json.Json::array([])
  result["email"] = @json.Json::string("")
  result["contact"] = @json.Json::string("")
  result["orcid"] = @json.Json::string("")
  result["sortKey"] = @json.Json::string("")
  result["roles"] = @json.Json::array([])
  result["corresponding"] = @json.Json::boolean(false)
  result["equal"] = @json.Json::boolean(false)
  @json.Json::object(result)
}

///|
fn sample_project(
  project_id : String,
  author_ids : Array[String],
) -> Json raise ProjectError {
  let ids = if author_ids.length() == 3 {
    author_ids.map(key)
  } else {
    ["mei-lin", "rui-chen", "alex-wu"]
  }
  let mei = object(blank_author(ids[0]))
  mei["given"] = @json.Json::string("Mei")
  mei["family"] = @json.Json::string("Lin")
  mei["affiliations"] = @json.Json::array([
    @json.Json::string("Department of Physics, Example University"),
  ])
  mei["roles"] = json_strings([role_at(0), role_at(12), role_at(13)])
  mei["equal"] = @json.Json::boolean(true)
  mei["contact"] = @json.Json::string(
    text_or(mei, "given", "").to_lower() + "@example.org",
  )
  let rui = object(blank_author(ids[1]))
  rui["given"] = @json.Json::string("Rui")
  rui["family"] = @json.Json::string("Chen")
  rui["affiliations"] = @json.Json::array([
    @json.Json::string("Department of Physics, Example University"),
    @json.Json::string("Center for Photonics, Example Institute"),
  ])
  rui["roles"] = json_strings([role_at(8), role_at(1)])
  rui["equal"] = @json.Json::boolean(true)
  rui["contact"] = @json.Json::string(
    text_or(rui, "given", "").to_lower() + "@example.org",
  )
  let alex = object(blank_author(ids[2]))
  alex["given"] = @json.Json::string("Alex")
  alex["family"] = @json.Json::string("Wu")
  alex["affiliations"] = @json.Json::array([
    @json.Json::string("Center for Photonics, Example Institute"),
  ])
  alex["roles"] = json_strings([role_at(10), role_at(8)])
  alex["corresponding"] = @json.Json::boolean(true)
  alex["contact"] = @json.Json::string(
    text_or(alex, "given", "").to_lower() + "@example.org",
  )
  alex["email"] = @json.Json::string("alex.wu@example.org")
  create_project(
    "Optical response of coupled resonators",
    [@json.Json::object(mei), @json.Json::object(rui), @json.Json::object(alex)],
    project_id,
  )
}

///|
fn execute(value : Json) -> Json raise ProjectError {
  let input = object(value)
  let operation = text_or(input, "op", text_or(input, "operation", ""))
  match operation {
    "clean" => {
      let limit = match input.get("limit") {
        Some(value) => number(value, "字段过长或含控制字符")
        None => 180
      }
      @json.Json::string(
        clean(
          text(prop(input, "value"), "字段过长或含控制字符"),
          limit,
        ),
      )
    }
    "mail" =>
      @json.Json::string(
        mail(text(prop(input, "value"), "字段过长或含控制字符")),
      )
    "orcid" =>
      @json.Json::string(
        orcid(text(prop(input, "value"), "字段过长或含控制字符")),
      )
    "profile" => profile_json(prop(input, "author"))
    "author" => author_json(prop(input, "author"))
    "blank" => blank_author(key(text_or(input, "uid", "author-1")))
    "create" => {
      let authors = items_or(input, "authors")
      create_project(
        text(prop(input, "title"), "字段过长或含控制字符"),
        authors,
        text_or(input, "uid", "project-1"),
      )
    }
    "sample" => {
      let author_ids = match input.get("authorIds") {
        Some(value) => strings(value, "编号无效")
        None => []
      }
      sample_project(text_or(input, "uid", "sample-project"), author_ids)
    }
    "catalog" => @json.to_json(@roles.catalog())
    "name" => @json.Json::string(display_name(prop(input, "author")))
    "read" => read_project(prop(input, "project"))
    "status" => {
      let project = object(read_project(prop(input, "project")))
      status_json(project, sort_authors=prop(input, "sortAuthors"))
    }
    "update" => update_project(input)
    "invite" =>
      invite_project(
        prop(input, "project"),
        text_or(input, "id", ""),
        flag_or(input, "anonymous", false),
      )
    "issues" => issues_project(prop(input, "project"))
    "latex" =>
      latex_project(
        prop(input, "project"),
        text_or(input, "template", "article"),
      )
    "member" => {
      let project = object(read_project(prop(input, "project")))
      require_author(project, key(text_or(input, "id", "")))
    }
    "permutation" => {
      let project = object(read_project(prop(input, "project")))
      let ids = permutation(project, prop(input, "ids"))
      @json.Json::array(ids.map(id => require_author(project, id)))
    }
    _ => fail("未识别的操作")
  }
}

///|
/// Execute a project operation.  The return envelope is intentionally tiny:
/// `{ok:true,value:...}` on success and `{ok:false,error:"..."}` on a
/// validation failure.  The browser adapter converts the latter back to the
/// original JavaScript exception shape.
pub fn command(input : String) -> String {
  let parsed = @json.parse(input) catch {
    _ => return output_error("无效的 JSON")
  }
  let value = execute(parsed) catch {
    ProjectError(message) => return output_error(message)
  }
  output_ok(value)
}
