///|
/// The fourteen CRediT contributor roles in the order used by NISO.
///
/// This catalog describes contribution labels. It does not decide authorship
/// or infer a role from a person's name.
#derive(@json.ToJson, Eq)
pub(all) struct Role {
  label : String
  zh : String
  uuid : String
}

///|
fn role(label : String, zh : String, uuid : String) -> Role {
  { label, zh, uuid, }
}

///|
/// Return the canonical CRediT catalog in NISO's published order.
pub fn catalog() -> Array[Role] {
  [
    role(
      "Conceptualization", "研究构想", "8b73531f-db56-4914-9502-4cc4d4d8ed73",
    ),
    role(
      "Data curation", "数据整理", "f93e0f44-f2a4-4ea1-824a-4e0853b05c9d",
    ),
    role(
      "Formal analysis", "形式分析", "95394cbd-4dc8-4735-b589-7e5f9e622b3f",
    ),
    role(
      "Funding acquisition", "经费获取", "34ff6d68-132f-4438-a1f4-fba61ccf364a",
    ),
    role(
      "Investigation", "调查研究", "2451924d-425e-4778-9f4c-36c848ca70c2",
    ),
    role("Methodology", "研究方法", "f21e2be9-4e38-4ab7-8691-d6f72d5d5843"),
    role(
      "Project administration", "项目管理", "a693fe76-ea33-49ad-9dcc-5e4f3ac5f938",
    ),
    role("Resources", "资源提供", "ebd781f0-bf79-492c-ac21-b31b9c3c990c"),
    role("Software", "软件实现", "f89c5233-01b0-4778-93e9-cc7d107aa2c8"),
    role("Supervision", "监督指导", "0c8ca7d4-06ad-4527-9cea-a8801fcb8746"),
    role("Validation", "验证", "4b1bf348-faf2-4fc4-bd66-4cd3a84b9d44"),
    role("Visualization", "可视化", "76b9d56a-e430-4e0a-84c9-59c11be343ae"),
    role(
      "Writing – original draft", "初稿撰写", "43ebbd94-98b4-42f1-866b-c930cef228ca",
    ),
    role(
      "Writing – review & editing", "审阅与编辑", "d3aead86-f2a2-47f7-bb99-79de6421164d",
    ),
  ]
}

///|
fn canonical(text : String) -> String {
  let mut value = text.trim().to_owned().to_lower()
  value = value.replace_all(old="–", new="-")
  value = value.replace_all(old="—", new="-")
  value = value.replace_all(old="−", new="-")
  value = value.replace_all(old="&", new="and")
  // Form inputs often contain copied runs of spaces. Collapse them without
  // accepting punctuation or an unknown spelling as a valid role.
  while value.contains("  ") {
    value = value.replace_all(old="  ", new=" ")
  }
  value
}

///|
fn role_by_canonical(value : String, roles : Array[Role]) -> Role? {
  for item in roles {
    if canonical(item.label) == value {
      return Some(item)
    }
  }
  None
}

///|
/// Resolve a canonical label, UUID, or the short Chinese label.
///
/// English matching is case-insensitive and accepts Unicode dashes and an
/// ampersand in the final writing role. Unknown input returns `None`.
pub fn resolve(input : String) -> Role? {
  let value = canonical(input)
  let roles = catalog()
  for item in roles {
    if value == item.uuid.to_lower() || input.trim() == item.zh {
      return Some(item)
    }
  }
  role_by_canonical(value, roles)
}

///|
fn equal_with_skip(shorter : Array[Char], longer : Array[Char]) -> Bool {
  let mut i = 0
  let mut j = 0
  let mut skipped = false
  while i < shorter.length() {
    if shorter[i] == longer[j] {
      i += 1
      j += 1
    } else if !skipped {
      skipped = true
      j += 1
    } else {
      return false
    }
  }
  true
}

///|
fn one_edit(source : String, target : String) -> Bool {
  if source.length() == 0 || source.length() > 64 || target.length() > 64 {
    return false
  }
  let a = source.to_array()
  let b = target.to_array()
  if a.length() == b.length() {
    let mut differences = 0
    let mut i = 0
    while i < a.length() {
      if a[i] != b[i] {
        differences += 1
      }
      i += 1
    }
    if differences == 1 {
      return true
    }
    // Damerau's adjacent transposition catches the common `Softwrae` typo.
    let mut i = 0
    while i + 1 < a.length() {
      if a[i] != b[i] &&
        a[i + 1] != b[i + 1] &&
        a[i] == b[i + 1] &&
        a[i + 1] == b[i] {
        let mut j = 0
        let mut same = true
        while j < a.length() {
          if j != i && j != i + 1 && a[j] != b[j] {
            same = false
          }
          j += 1
        }
        if same {
          return true
        }
      }
      i += 1
    }
    false
  } else if a.length() + 1 == b.length() {
    equal_with_skip(a, b)
  } else if b.length() + 1 == a.length() {
    equal_with_skip(b, a)
  } else {
    false
  }
}

///|
/// Suggest a canonical role for exactly one small edit.
///
/// This includes one insertion, deletion, substitution, or adjacent letter
/// swap. Suggestions never make an unknown value valid. If two roles are at
/// the same distance, `None` is returned so a caller cannot silently choose.
pub fn suggest(input : String) -> String? {
  let value = canonical(input)
  if value.length() == 0 || resolve(input) is Some(_) {
    return None
  }
  let mut found : String? = None
  for item in catalog() {
    if one_edit(value, canonical(item.label)) {
      match found {
        Some(_) => return None
        None => found = Some(item.label)
      }
    }
  }
  found
}
