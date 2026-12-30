///|
test "preview has no submit action and protects private fields" {
  let html = @review_ui.render(
    (
      #|{"view":"request","lang":"en","inspecting":true,"q":{"title":"<x> & review","phase":"review","authors":[{"id":"1","family":"Lin","contact":"owner-private@example.org"},{"id":"2","family":"Wu","contact":"2-private@example.org","email":"2-public@example.org","corresponding":true}],"id":"1","profile":{"family":"Lin","contact":"owner-private@example.org"}}}
    ),
  )
  assert_true(html.contains("&lt;x&gt; &amp; review"))
  assert_true(html.contains("owner-private@example.org"))
  assert_true(html.contains("2-public@example.org"))
  assert_false(html.contains("2-private@example.org"))
  assert_true(html.contains("class=\"intake\" disabled"))
  assert_false(html.contains("type=\"submit\""))
  assert_false(html.contains("name=\"email\""))
  assert_true(html.contains("Back to submission"))
}

///|
test "participants may move their draft order but never edit the owner list" {
  let movement = @review_ui.action(
    (
      #|{"act":"rank-down","id":"0","ids":["a","b"],"participant":true}
    ),
  )
  assert_eq(movement, "{\"ballot\":[\"b\",\"a\"]}")
  for
    input in [
      "{\"act\":\"move-up\",\"participant\":true,\"id\":\"1\",\"ids\":[\"a\",\"b\"]}",
      "{\"act\":\"rank-down\",\"id\":\"1\",\"ids\":[\"a\",\"b\"]}", "{\"act\":\"save-author\",\"inspecting\":true}",
      "{\"act\":\"receipt\",\"inspecting\":true}", "{\"act\":\"delete\",\"participant\":true}",
    ] {
    assert_eq(@review_ui.action(input), "{\"skip\":true}")
  }
}

///|
test "objections require a nonempty signed note and keep both original versions" {
  let invalid = @review_ui.action(
    (
      #|{"act":"receipt","fields":{"credit":"no","note":" \n "},"profile":{"affiliations":["Lab"]}}
    ),
  )
  assert_true(invalid.contains("请填写修改意见。"))
  let accepted = @review_ui.action(
    (
      #|{"act":"receipt","fields":{"credit":"no","order":"yes","note":" line 1\r\n\nline 2 "},"q":{"id":"a","project":"p","previous":"old","orderVersion":3,"creditVersion":5},"rid":"new","profile":{"affiliations":["Lab"]}}
    ),
  )
  assert_true(accepted.contains("line 1 line 2"))
  assert_true(accepted.contains("\"orderVersion\":3"))
  assert_true(accepted.contains("\"creditVersion\":5"))
  assert_true(accepted.contains("\"previous\":\"old\""))
}

///|
test "anonymous proposal excludes identity and profile" {
  let result = @review_ui.action(
    (
      #|{"act":"vote","participant":true,"nonce":"n","ids":["b","a"],"q":{"project":"p","round":4,"id":"a","profile":{"contact":"x@example.org"}}}
    ),
  )
  assert_true(result.contains("cc.proposal"))
  assert_true(result.contains("\"round\":4"))
  assert_false(result.contains("\"id\":"))
  assert_false(result.contains("x@example.org"))
}

///|
test "reminders use the latest versions and require an address" {
  let result = @review_ui.action(
    (
      #|{"act":"remind","project":{"orderVersion":3,"creditVersion":2,"authors":[{"id":"a","contact":"done@example.org"},{"id":"b","contact":"stale@example.org"},{"id":"c","contact":""}],"responses":[{"id":"a","orderVersion":3,"creditVersion":2},{"id":"b","orderVersion":3,"creditVersion":1}]}}
    ),
  )
  assert_true(result.contains("stale@example.org"))
  assert_false(result.contains("done@example.org"))
  assert_false(result.contains("\"id\":\"c\""))
}

///|
test "owner avoids switching projects while collecting" {
  assert_true(
    @review_ui.action("{\"act\":\"leave\",\"hosting\":true,\"active\":true}").contains(
      "blocked",
    ),
  )
  assert_true(
    @review_ui.action("{\"act\":\"leave\",\"dirty\":true}").contains("confirm"),
  )
  assert_true(@review_ui.action("{\"act\":\"leave\"}").contains("allow"))
}
