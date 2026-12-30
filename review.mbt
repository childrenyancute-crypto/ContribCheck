///|
/// A stable contributor id, display name and deduplicated assignments.
#derive(@json.ToJson, Eq)
pub(all) struct Person {
  id : String
  name : String
  roles : Array[String]
}

///|
/// Lines are one-based, including the header. A detail is advisory only.
#derive(@json.ToJson, Eq)
pub(all) struct Issue {
  line : Int32
  code : String
  detail : String
  severity : String
}

///|
#derive(@json.ToJson, Eq)
pub(all) struct Review {
  people : Array[Person]
  issues : Array[Issue]
}

///|
fn problem(
  line : Int32,
  code : String,
  detail~ : String = "",
  warning~ : Bool = false,
) -> Issue {
  { line, code, detail, severity: if warning { "warning" } else { "error" }, }
}

///|
/// Inspect a contributor sheet without ever guessing an identity or assignment.
pub fn review(input : String) -> Review {
  let rows = @sheet.parse(input) catch {
    @sheet.BadSheet(line, code) =>
      return { people: [], issues: [problem(line, code)], }
  }
  let people : Array[Person] = []
  let issues : Array[Issue] = []
  let authors : Map[String, Person] = Map([])
  let names : Map[String, String] = Map([])
  let seen : Map[String, Map[String, Int32]] = Map([])
  if rows.is_empty() {
    issues.push(problem(1, "empty_sheet"))
  }
  for row in rows {
    let line = row.line
    let id = row.id
    let name = row.name
    if id.is_empty() {
      issues.push(problem(line, "missing_id"))
    }
    if name.is_empty() {
      issues.push(problem(line, "missing_name"))
    }
    if row.role.is_empty() {
      issues.push(problem(line, "missing_role"))
    }
    if id.is_empty() || name.is_empty() {
      continue
    }
    let person = match authors.get(id) {
      Some(p) => {
        if p.name != name {
          issues.push(problem(line, "conflicting_name", detail=p.name))
          continue
        }
        p
      }
      None => {
        let key = name.to_lower()
        if names.get(key) is Some(other) {
          issues.push(problem(line, "same_name", detail=other, warning=true))
        } else {
          names[key] = id
        }
        let p : Person = { id, name, roles: [], }
        authors[id] = p
        seen[id] = Map([])
        people.push(p)
        p
      }
    }
    if row.role.is_empty() {
      continue
    }
    guard @roles.resolve(row.role) is Some(role) else {
      let hint = @roles.suggest(row.role).unwrap_or("")
      issues.push(problem(line, "unknown_role", detail=hint))
      continue
    }
    let by_person = seen[id]
    if by_person.get(role.label) is Some(first) {
      issues.push(
        problem(line, "duplicate_role", detail=first.to_string(), warning=true),
      )
      continue
    }
    by_person[role.label] = line
    person.roles.push(role.label)
  }
  { people, issues, }
}
