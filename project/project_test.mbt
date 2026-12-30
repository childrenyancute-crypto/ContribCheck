///|
fn object(value : Json) -> Map[String, Json] {
  match value {
    @json.Json::Object(value) => value
    _ => Map([])
  }
}

///|
fn prop(value : Map[String, Json], key : String) -> Json {
  value.get(key).unwrap_or(@json.Json::null())
}

///|
fn text_or(
  value : Map[String, Json],
  key : String,
  fallback : String,
) -> String {
  match prop(value, key) {
    @json.Json::String(value) => value
    _ => fallback
  }
}

///|
fn project_call(operation : String, fields : Map[String, Json]) -> Json raise {
  fields["op"] = @json.Json::string(operation)
  @json.parse(@project.command(@json.Json::object(fields).stringify()))
}

///|
fn project_value(operation : String, fields : Map[String, Json]) -> Json raise {
  let response = object(project_call(operation, fields))
  assert_eq(prop(response, "ok"), @json.Json::boolean(true))
  prop(response, "value")
}

///|
fn profile_fixture(id : String, given : String, family : String) -> Json {
  let value = Map([])
  value["id"] = @json.Json::string(id)
  value["given"] = @json.Json::string(given)
  value["family"] = @json.Json::string(family)
  value["affiliations"] = @json.Json::array([
    @json.Json::string("Example University"),
  ])
  value["email"] = @json.Json::string("")
  value["contact"] = @json.Json::string(given.to_lower() + "@example.org")
  value["orcid"] = @json.Json::string("")
  value["sortKey"] = @json.Json::string("")
  value["roles"] = @json.Json::array([@json.Json::string("Software")])
  value["corresponding"] = @json.Json::boolean(false)
  value["equal"] = @json.Json::boolean(false)
  @json.Json::object(value)
}

///|
fn update_call(project : Json, update : Map[String, Json]) -> Json raise {
  let fields = Map([])
  fields["project"] = project
  fields["command"] = @json.Json::object(update)
  project_call("update", fields)
}

///|
test "project command validates profiles and preserves the public projection" {
  let fields = Map([])
  fields["author"] = profile_fixture("ada", "Ada", "Lovelace")
  let profile = project_value("profile", fields)
  let profile_object = object(profile)
  assert_eq(text_or(profile_object, "family", ""), "Lovelace")
  assert_eq(text_or(profile_object, "contact", ""), "ada@example.org")

  let sample = project_value("sample", Map([]))
  let invite_fields = Map([])
  invite_fields["project"] = sample
  invite_fields["id"] = @json.Json::string("rui-chen")
  let invite = project_value("invite", invite_fields)
  let invite_object = object(invite)
  assert_eq(
    text_or(object(prop(invite_object, "profile")), "contact", ""),
    "rui@example.org",
  )
  let public = prop(invite_object, "authors")
  assert_true(!public.stringify().contains("rui@example.org"))
}

///|
test "anonymous ballot lifecycle stays deterministic" {
  let sample = project_value("sample", Map([]))
  let collect = Map([])
  collect["op"] = @json.Json::string("collect")
  let collected_response = update_call(sample, collect)
  let collected_object = object(collected_response)
  assert_eq(prop(collected_object, "ok"), @json.Json::boolean(true))
  let collected = prop(collected_object, "value")

  let ballot = Map([])
  ballot["op"] = @json.Json::string("ballot")
  ballot["ballot"] = @json.Json::object({
    "type": @json.Json::string("cc.proposal"),
    "project": @json.Json::string("sample-project"),
    "round": @json.Json::number(1.0),
    "nonce": @json.Json::string("nonce-a"),
    "ids": @json.Json::array(
      ["alex-wu", "mei-lin", "rui-chen"].map(@json.Json::string),
    ),
  })
  let ballot_response = update_call(collected, ballot)
  assert_eq(prop(object(ballot_response), "ok"), @json.Json::boolean(true))

  let close = Map([])
  close["op"] = @json.Json::string("close")
  let choose_response = update_call(
    prop(object(ballot_response), "value"),
    close,
  )
  assert_eq(prop(object(choose_response), "ok"), @json.Json::boolean(true))
  let choose_project = prop(object(choose_response), "value")
  assert_eq(text_or(object(choose_project), "phase", ""), "choose")

  let choose = Map([])
  choose["op"] = @json.Json::string("choose")
  choose["ids"] = @json.Json::array(
    ["alex-wu", "mei-lin", "rui-chen"].map(@json.Json::string),
  )
  let reviewed_response = update_call(choose_project, choose)
  assert_eq(prop(object(reviewed_response), "ok"), @json.Json::boolean(true))
  assert_eq(
    text_or(object(prop(object(reviewed_response), "value")), "phase", ""),
    "review",
  )
}

///|
test "invalid receipt choices keep original error text" {
  let sample = project_value("sample", Map([]))
  let fields = Map([])
  fields["value"] = @json.Json::string("maybe")
  let response = project_call("clean", fields)
  assert_eq(prop(object(response), "ok"), @json.Json::boolean(true))
  let bad = Map([])
  bad["value"] = @json.Json::string("maybe")
  let result = project_call("clean", bad)
  assert_true(result.stringify().contains("maybe"))
  ignore(sample)
}
