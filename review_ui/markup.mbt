///|
/// Read optional presentation fields without changing the model's JSON schema.
fn prop(j : Json, k : String) -> Json {
  match j {
    Object(o) => o.get(k).unwrap_or(@json.null)
    _ => @json.null
  }
}

///|
fn text(j : Json) -> String {
  match j {
    String(v) => v
    Number(_) => j.stringify()
    _ => ""
  }
}

///|
fn str(j : Json, k : String) -> String {
  text(prop(j, k))
}

///|
fn flag(j : Json, k : String) -> Bool {
  prop(j, k) is True
}

///|
fn items(j : Json, k : String) -> Array[Json] {
  match prop(j, k) {
    Array(a) => a
    _ => []
  }
}

///|
priv struct Locale {
  en : Bool
}

///|
fn Locale::t(self : Locale, zh : String, en : String) -> String {
  if self.en {
    en
  } else {
    zh
  }
}

///|
fn esc(s : String) -> String {
  s
  .replace_all(old="&", new="&amp;")
  .replace_all(old="<", new="&lt;")
  .replace_all(old=">", new="&gt;")
  .replace_all(old="\"", new="&quot;")
  .replace_all(old="'", new="&#39;")
}

///|
fn han(s : String) -> Bool {
  s.find_by(c => c >= '\u3400' && c <= '\u9fff') is Some(_)
}

///|
fn display(a : Json) -> String {
  let f = str(a, "family")
  let g = str(a, "given")
  if han(f) && han(g) {
    f + g
  } else if g == "" {
    f
  } else if f == "" {
    g
  } else {
    g + " " + f
  }
}

///|
fn button(
  act : String,
  label : String,
  cls~ : String = "",
  id~ : String = "",
  aria~ : String = "",
) -> String {
  let desc = if aria == "" {
    ""
  } else {
    "aria-label=\"\{esc(aria)}\" title=\"\{esc(aria)}\""
  }
  (
    $|<button type="button" class="\{cls}" \{desc} data-act="\{act}" data-id="\{esc(id)}" >\{esc(label)}</button>
  )
}

///|
fn note(s : String, warn~ : Bool = false) -> String {
  let style = if warn { "warn" } else { "" }
  (
    $|<p class="notice \{style}">\{esc(s)}</p>
  )
}

///|
fn field(
  key : String,
  title : String,
  value~ : String = "",
  kind~ : String = "text",
  attrs~ : String = "",
) -> String {
  let length = if kind == "email" { 254 } else { 180 }
  (
    $|<label class="field"><span>\{esc(title)}</span><input name="\{key}" type="\{kind}" value="\{esc(value)}" maxlength="\{length}" \{attrs}></label>
  )
}

///|
fn tick(
  key : String,
  title : String,
  checked : Bool,
  value~ : String = "on",
) -> String {
  let attr = if checked { "checked" } else { "" }
  (
    $|<label class="tick"><input type="checkbox" name="\{key}" value="\{esc(value)}" \{attr}>\{esc(title)}</label>
  )
}

///|
fn Locale::profile(
  self : Locale,
  a : Json,
  personal~ : Bool = false,
  verified~ : Bool = false,
  corresponding~ : Bool = false,
) -> String {
  let required = if personal { "required" } else { "" }
  let lock = if verified { "readonly" } else { "" }
  let fields = [
    field(
      "family",
      self.t("姓", "Family name"),
      value=str(a, "family"),
      attrs="required",
    ),
    field("given", self.t("名", "Given name"), value=str(a, "given")),
    field(
      "contact",
      self.t("联络邮箱", "Contact email"),
      value=str(a, "contact"),
      kind="email",
      attrs=lock,
    ),
    field("orcid", "ORCID", value=str(a, "orcid")),
    field(
      "sortKey",
      self.t("姓氏排序拼写", "Surname for sorting"),
      value=str(a, "sortKey"),
    ),
  ]
  if !personal || corresponding {
    fields.push(
      field(
        "email",
        self.t("公开通讯邮箱", "Public correspondence email"),
        value=str(a, "email"),
        kind="email",
        attrs=required,
      ),
    )
  }
  let units = items(a, "affiliations").map(text).join("\n")
  (
    $|<div class="pair">\{fields.join("")}</div>
    $|<label class="field"><span>\{self.t("单位","Affiliations")}</span>
    $|<textarea rows="2" name="affiliations" maxlength="4332" \{required} placeholder="\{self.t("每行一个单位","One affiliation per line")}">\{esc(units)}</textarea></label>
  )
}

///|
/// Public manuscript preview. The private contact address and ORCID are
/// intentionally absent even when rendering from the owner's full project.
fn Locale::summary(self : Locale, q : Json, guest : Bool) -> String {
  let authors = items(q, "authors")
  if authors.is_empty() {
    return ""
  }
  let units : Array[String] = []
  let byline : Array[String] = []
  let contacts : Array[String] = []
  let roles : Array[String] = []
  let mut equal = false
  for a in authors {
    let refs : Array[String] = []
    for item in items(a, "affiliations") {
      let unit = text(item)
      let pos = match units.search(unit) {
        Some(i) => i + 1
        None => {
          units.push(unit)
          units.length()
        }
      }
      refs.push(pos.to_string())
    }
    if flag(a, "equal") {
      equal = true
      refs.push("†")
    }
    let name = esc(display(a))
    if flag(a, "corresponding") {
      refs.push("*")
      let email = str(a, "email")
      let address = if email == "" {
        self.t("待补邮箱", "Email missing")
      } else {
        esc(email)
      }
      contacts.push(
        (
          $|<p class="footnote">* \{self.t("通讯作者","Correspondence")}　\{name} · \{address}</p>
        ),
      )
    }
    byline.push(
      (
        $|<span>\{name}<sup>\{refs.join(",")}</sup></span>
      ),
    )
    let labels = items(a, "roles").map(text).join(", ")
    let credit = if labels == "" {
      self.t("待填写", "Not assigned")
    } else {
      esc(labels)
    }
    roles.push(
      (
        $|<p class="credit"><b>\{name}</b>: \{credit}.</p>
      ),
    )
  }
  let heading = if guest {
    self.t("论文署名", "Byline")
  } else {
    self.t("署名预览", "Byline")
  }
  let lines = units.mapi((i, u) => {
    "<p class=\"unit\"><sup>\{i+1}</sup> \{esc(u)}</p>"
  })
  if equal {
    lines.push(
      (
        $|<p class="footnote">† \{self.t("共同贡献","Equal contribution")}</p>
      ),
    )
  }
  (
    $|<aside class="paper">
    $|<div class="line"><h2>\{heading}</h2><small>v\{esc(str(q,"orderVersion"))}</small></div>
    $|<div class="byline">\{byline.join(", ")}</div>
    $|\{lines.join("")}\{contacts.join("")}
    $|<div class="line ruled"><h2>\{self.t("贡献声明","Author contributions")}</h2><small>v\{esc(str(q,"creditVersion"))}</small></div>
    $|\{roles.join("")}</aside>
  )
}

///|
/// Public byline for the owner workspace, always escaped at the point of use.
pub fn byline(q : Json, lang : String) -> String {
  let l : Locale = { en: lang == "en", }
  l.summary(q, false)
}
