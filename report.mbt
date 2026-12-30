///|
/// The reverse index lists stable IDs, never ambiguous display names.
#derive(@json.ToJson, Eq)
pub(all) struct Assignment {
  label : String
  ids : Array[String]
}

///|
#derive(@json.ToJson, Eq)
pub(all) struct Report {
  people : Array[Person]
  issues : Array[Issue]
  statement : String
  by_role : Array[Assignment]
  catalog : Array[@roles.Role]
}

///|
/// Create a plain-text statement for human review. Failed sheets never produce
/// a partial statement. Same-name contributors retain local IDs as markers.
pub fn check(input : String) -> Report {
  let { people, issues, } = review(input)
  let catalog = @roles.catalog()
  let by_role : Array[Assignment] = []
  let counts : Map[String, Int32] = Map([])
  for p in people {
    let key = p.name.to_lower()
    counts[key] = counts.get_or_default(key, 0) + 1
  }
  for item in catalog {
    let ids = people.filter(p => p.roles.contains(item.label)).map(p => p.id)
    if !ids.is_empty() {
      by_role.push({ label: item.label, ids, })
    }
  }
  let statement = if issues.any(i => i.severity == "error") {
    ""
  } else {
    people
    .map(p => {
      let title = if counts[p.name.to_lower()] > 1 {
        p.name + " [" + p.id + "]"
      } else {
        p.name
      }
      title + ": " + p.roles.join(", ") + "."
    })
    .join(" ")
  }
  { people, issues, statement, by_role, catalog, }
}
