///|
test "reverse index and statement share a deduplicated ledger" {
  let r = @contribcheck.check(
    "id,name,role\n1,Lin,Validation\n2,Lin,Software\n1,Lin,Software\n1,Lin,software",
  )
  assert_eq(r.statement, "Lin [1]: Validation, Software. Lin [2]: Software.")
  assert_eq(r.by_role.length(), 2)
  assert_eq(r.by_role[0].label, "Software")
  assert_eq(r.by_role[0].ids.join(","), "1,2")
  assert_eq(r.by_role[1].ids.join(","), "1")
  assert_eq(r.catalog.length(), 14)
}

///|
test "invalid input blocks the complete statement" {
  for
    input in [
      "", "id,name,role", "a,b,c\n1,Lin,Software", "id,name,role\n1,Lin,Software\n2,Wu,Not a role",
    ] {
    let r = @contribcheck.check(input)
    assert_true(r.issues.any(i => i.severity == "error"))
    assert_eq(r.statement, "")
  }
}

///|
test "a new valid assignment changes just that author's text" {
  let r = @contribcheck.check(
    "id,name,role\n01,Alex,Software\n1,Jo,Validation\n01,Alex,Resources",
  )
  assert_eq(r.statement, "Alex: Software, Resources. Jo: Validation.")
  assert_eq(r.issues.length(), 0)
}
