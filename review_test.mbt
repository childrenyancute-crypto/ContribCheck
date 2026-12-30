///|
test "canonical assignments stay in first-seen order and duplicate points back" {
  let r = @contribcheck.review(
    (
      #|id,name,role
      #|A,Li,Software
      #|B,Lin,Software
      #|A,Li,Validation
      #|A,Li,software
    ),
  )
  assert_eq(r.people.length(), 2)
  assert_eq(r.people[0].roles.join("/"), "Software/Validation")
  assert_eq(r.people[1].id, "B")
  assert_eq(r.issues.length(), 1)
  assert_eq(r.issues[0].code, "duplicate_role")
  assert_eq(r.issues[0].line, 5)
  assert_eq(r.issues[0].detail, "2")
  assert_eq(r.issues[0].severity, "warning")
}

///|
test "different ids preserve namesakes, conflicting names do not leak roles" {
  let r = @contribcheck.review(
    "id,name,role\na,Lin,Software\nb,LIN,Resources\na,Lee,Supervision",
  )
  assert_eq(r.people.length(), 2)
  assert_eq(r.people[0].roles.length(), 1)
  assert_eq(r.issues[0].code, "same_name")
  assert_eq(r.issues[1].code, "conflicting_name")
  assert_eq(r.issues[1].detail, "Lin")
  assert_eq(r.issues[1].severity, "error")
}

///|
test "a contributor without a valid role remains visible" {
  let r = @contribcheck.review(
    "id,name,role\n1,甲,\n2,乙,Softwrae\n,丙,Validation\n4,,Software",
  )
  assert_eq(r.people.length(), 2)
  assert_eq(
    r.issues.map(i => i.code).join("/"),
    "missing_role/unknown_role/missing_id/missing_name",
  )
  assert_eq(r.issues[1].detail, "Software")
  assert_true(r.people[1].roles.is_empty())
}
