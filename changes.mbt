///|
/// The assignment differences for one contributor ID.
///
/// Roles are canonicalized by `review` before this structure is produced, so
/// spelling changes, duplicate rows, and role order do not create a delta.
#derive(@json.ToJson, Eq)
pub(all) struct Delta {
  id : String
  old_name : String
  new_name : String
  roles_added : Array[String]
  roles_removed : Array[String]
}

///|
/// A stable-ID comparison of two contributor sheets.
///
/// `valid` is false when either draft contains an error-level review issue. In
/// that case the issue lists are retained for correction, while all derived
/// differences stay empty so callers cannot act on a partial comparison.
#derive(@json.ToJson, Eq)
pub(all) struct Changes {
  before_issues : Array[Issue]
  after_issues : Array[Issue]
  valid : Bool
  added : Array[String]
  removed : Array[String]
  order_changed : Bool
  changed : Array[Delta]
}

///|
fn has_error(issues : Array[Issue]) -> Bool {
  issues.any(issue => issue.severity == "error")
}

///|
fn index_people(people : Array[Person]) -> Map[String, Person] {
  let index : Map[String, Person] = Map([])
  for person in people {
    index[person.id] = person
  }
  index
}

///|
fn common_ids(
  people : Array[Person],
  other : Map[String, Person],
) -> Array[String] {
  people
  .filter(person => other.get(person.id) is Some(_))
  .map(person => person.id)
}

///|
fn role_delta(
  old_roles : Array[String],
  new_roles : Array[String],
) -> (Array[String], Array[String]) {
  let added = new_roles.filter(role => !old_roles.contains(role))
  let removed = old_roles.filter(role => !new_roles.contains(role))
  (added, removed)
}

///|
/// Compare two drafts by the stable `id` column.
///
/// Contributor order is checked only after filtering to IDs present in both
/// sheets, so inserting or deleting a contributor does not itself report an
/// order change. The role arrays are treated as sets for the comparison while
/// retaining the after/before order when reporting added and removed roles.
pub fn compare_drafts(before : String, after : String) -> Changes {
  let old_review = review(before)
  let new_review = review(after)
  let before_issues = old_review.issues
  let after_issues = new_review.issues
  if has_error(before_issues) || has_error(after_issues) {
    return {
      before_issues,
      after_issues,
      valid: false,
      added: [],
      removed: [],
      order_changed: false,
      changed: [],
    }
  }
  let old_people = old_review.people
  let new_people = new_review.people
  let old_index = index_people(old_people)
  let new_index = index_people(new_people)
  let added = new_people
    .filter(person => old_index.get(person.id) is None)
    .map(person => person.id)
  let removed = old_people
    .filter(person => new_index.get(person.id) is None)
    .map(person => person.id)
  let order_changed = common_ids(old_people, new_index) !=
    common_ids(new_people, old_index)
  let changed : Array[Delta] = []
  for old_person in old_people {
    guard new_index.get(old_person.id) is Some(new_person) else { continue }
    let (roles_added, roles_removed) = role_delta(
      old_person.roles,
      new_person.roles,
    )
    if old_person.name != new_person.name ||
      !roles_added.is_empty() ||
      !roles_removed.is_empty() {
      changed.push({
        id: old_person.id,
        old_name: old_person.name,
        new_name: new_person.name,
        roles_added,
        roles_removed,
      })
    }
  }
  {
    before_issues,
    after_issues,
    valid: true,
    added,
    removed,
    order_changed,
    changed,
  }
}
