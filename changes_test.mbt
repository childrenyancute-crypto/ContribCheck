///|
test "compares stable ids while ignoring row and role order" {
  let before =
    #|id,name,role
    #|A,Lin,Software
    #|B,Wu,Validation
    #|A,Lin,Resources
  let after =
    #|id,name,role
    #|A,Lin,Resources
    #|B,Wu,Validation
    #|A,Lin,Software
  let result = @contribcheck.compare_drafts(before, after)
  assert_true(result.valid)
  assert_true(result.added.is_empty())
  assert_true(result.removed.is_empty())
  assert_true(!result.order_changed)
  assert_true(result.changed.is_empty())
}

///|
test "reports additions removals role deltas and name changes" {
  let before = "id,name,role\nA,Lin,Software\nB,Wu,Validation"
  let after = "id,name,role\nB,Wu,Software\nA,Lin Zhang,Software\nA,Lin Zhang,Resources\nC,He,Funding acquisition"
  let result = @contribcheck.compare_drafts(before, after)
  assert_true(result.valid)
  assert_eq(result.added, ["C"])
  assert_true(result.removed.is_empty())
  assert_true(result.order_changed)
  assert_eq(result.changed.length(), 2)
  assert_eq(result.changed[0].id, "A")
  assert_eq(result.changed[0].old_name, "Lin")
  assert_eq(result.changed[0].new_name, "Lin Zhang")
  assert_eq(result.changed[0].roles_added, ["Resources"])
  assert_true(result.changed[0].roles_removed.is_empty())
  assert_eq(result.changed[1].id, "B")
  assert_eq(result.changed[1].roles_added, ["Software"])
  assert_eq(result.changed[1].roles_removed, ["Validation"])
}

///|
test "deleting a contributor does not make the common order change" {
  let before = "id,name,role\nA,Lin,Software\nB,Wu,Validation\nC,He,Resources"
  let after = "id,name,role\nA,Lin,Software\nC,He,Resources"
  let result = @contribcheck.compare_drafts(before, after)
  assert_true(result.valid)
  assert_eq(result.removed, ["B"])
  assert_true(result.added.is_empty())
  assert_true(!result.order_changed)
  assert_true(result.changed.is_empty())
}

///|
test "any error blocks every derived difference" {
  let before = "id,name,role\nA,Lin,Software"
  let after = "id,name,role\nA,Lin,NotARole\nB,Wu,Software"
  let result = @contribcheck.compare_drafts(before, after)
  assert_true(!result.valid)
  assert_true(result.after_issues.any(issue => issue.code == "unknown_role"))
  assert_true(result.added.is_empty())
  assert_true(result.removed.is_empty())
  assert_true(!result.order_changed)
  assert_true(result.changed.is_empty())
}

///|
test "warnings remain visible but do not invalidate a comparison" {
  let before = "id,name,role\nA,Lin,Software\nA,Lin,software"
  let after = "id,name,role\nA,Lin,Software"
  let result = @contribcheck.compare_drafts(before, after)
  assert_true(result.valid)
  assert_true(result.before_issues.any(issue => issue.code == "duplicate_role"))
  assert_true(result.changed.is_empty())
}
