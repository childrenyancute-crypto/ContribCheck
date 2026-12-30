///|
/// Both drafts may contain arbitrary names and identifiers. Escape the whole
/// line only after combining the translated labels and the original values.
fn comparison(diff : Json, en : Bool) -> String {
  let lines : Array[String] = []
  let separator = if en { ", " } else { "、" }
  fn list(label : String, values : Array[Json]) -> Unit {
    if !values.is_empty() {
      lines.push(label + values.map(text).join(separator))
    }
  }
  list(
    if en {
      "Added authors: "
    } else {
      "新增作者："
    },
    items(diff, "added"),
  )
  list(
    if en {
      "Removed authors: "
    } else {
      "移除作者："
    },
    items(diff, "removed"),
  )
  if prop(diff, "order_changed") is True {
    lines.push(
      if en {
        "The relative order of shared authors changed"
      } else {
        "两稿共有作者的相对顺序发生了变化"
      },
    )
  }
  for change in items(diff, "changed") {
    let id = str(change, "id")
    let before = str(change, "old_name")
    let after = str(change, "new_name")
    if before != after {
      let label = if en { " name: " } else { " 姓名：" }
      lines.push(id + label + before + " → " + after)
    }
    list(
      id + (if en { " added roles: " } else { " 新增分工：" }),
      items(change, "roles_added"),
    )
    list(
      id + (if en { " removed roles: " } else { " 移除分工：" }),
      items(change, "roles_removed"),
    )
  }
  lines.map(line => "<li>" + esc(line) + "</li>").join("")
}

///|
fn stats(value : Json, en : Bool) -> String {
  let n = str(value, "people")
  let issues = str(value, "issues")
  if !en {
    return "\{n} 位作者 · \{issues} 个问题"
  }
  let people_label = if n == "1" { " author" } else { " authors" }
  let issue_label = if issues == "1" { " issue" } else { " issues" }
  n + people_label + " · " + issues + issue_label
}
