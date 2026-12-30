///|
test "catalog contains the fourteen NISO roles in order" {
  let roles = @roles.catalog()
  assert_eq(roles.length(), 14)
  assert_eq(roles[0].label, "Conceptualization")
  assert_eq(roles[7].label, "Resources")
  assert_eq(roles[8].label, "Software")
  assert_eq(roles[12].label, "Writing – original draft")
  assert_eq(roles[13].label, "Writing – review & editing")
  for item in roles {
    assert_true(item.uuid.length() == 36)
    assert_true(@roles.resolve(item.uuid) is Some(_))
  }
}

///|
test "resolve accepts case spacing dashes ampersand uuid and Chinese labels" {
  assert_eq(@roles.resolve(" software ").unwrap().zh, "软件实现")
  assert_eq(@roles.resolve("DATA   CURATION").unwrap().label, "Data curation")
  assert_eq(
    @roles.resolve("Writing – review & editing").unwrap().label,
    "Writing – review & editing",
  )
  assert_eq(
    @roles.resolve("审阅与编辑").unwrap().uuid,
    "d3aead86-f2a2-47f7-bb99-79de6421164d",
  )
  assert_eq(
    @roles.resolve("F89C5233-01B0-4778-93E9-CC7D107AA2C8").unwrap().label,
    "Software",
  )
}

///|
test "unknown role names are not guessed as valid" {
  assert_true(@roles.resolve("software engineering") is None)
  assert_true(@roles.resolve("Data management") is None)
  assert_true(@roles.resolve("softwrae") is None)
  assert_true(@roles.suggest("softwrae") is Some("Software"))
  assert_true(@roles.suggest("unknown role") is None)
  assert_true(@roles.suggest("Software engineering") is None)
}

///|
test "the roles stay distinct across identifiers and Chinese aliases" {
  let seen : Map[String, Bool] = Map([])
  for role in @roles.catalog() {
    assert_false(seen.contains(role.uuid))
    seen[role.uuid] = true
    assert_eq(@roles.resolve(role.zh).unwrap().label, role.label)
    assert_eq(@roles.resolve(role.uuid).unwrap().label, role.label)
    assert_eq(@roles.resolve(role.label).unwrap().uuid, role.uuid)
    assert_true(@roles.suggest(role.label) is None)
  }
}

///|
test "suggest one change only without writing it back" {
  for miss in ["Softwre", "Sofxtware", "Softwara", "Softwrae"] {
    assert_eq(@roles.suggest(miss).unwrap(), "Software")
    assert_true(@roles.resolve(miss) is None)
  }
  assert_true(@roles.suggest("SoftXXre") is None)
  assert_true(@roles.suggest("Writing — review and editing") is None)
  assert_eq(
    @roles.resolve("Writing — review and editing").unwrap().label,
    "Writing – review & editing",
  )
}
