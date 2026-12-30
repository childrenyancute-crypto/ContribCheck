///|
test "localize checker labels" {
  assert_eq(
    @checker_ui.localize("缺少作者编号", "en"),
    "Missing author ID",
  )
  assert_eq(
    @checker_ui.localize("缺少作者编号", "zh"),
    "缺少作者编号",
  )
  assert_eq(@checker_ui.localize("missing_id", "en"), "Missing author ID")
  assert_eq(@checker_ui.localize("input-title", "zh"), "贡献表")
  assert_eq(@checker_ui.localize("input-title", "en"), "Contribution table")
  assert_eq(@checker_ui.localize("baselineHint", "zh"), "")
  assert_eq(@checker_ui.localize("baselineHint", "en"), "")
  assert_eq(
    @checker_ui.localize("Alice 缺单位", "en"),
    "Alice needs an affiliation",
  )
  assert_eq(
    @checker_ui.localize("验证码格式不正确", "en"),
    "Invalid verification code",
  )
  assert_true(
    @checker_ui.localize(
      "你的 ContribCheck 作者确认码是 123456。\n验证码 10 分钟内有效，最多尝试 5 次。若非本人操作，请忽略此邮件。",
      "en",
    ).contains("123456"),
  )
  assert_true(
    @checker_ui.localize(
      "请核对论文《A study》的署名及贡献。打开以下专属链接后，请使用此邮箱接收验证码。链接有效期 7 天，请勿转发。\n\nhttps://example.test/invite\n\n如果你不认识此项目，请忽略此邮件。",
      "en",
    ).contains("Review the byline and contributions for “A study”"),
  )
  assert_eq(
    @checker_ui.localize("person-entered name", "en"),
    "person-entered name",
  )
}

///|
test "render issue fragment escapes user data" {
  let input = "{\"lang\":\"en\",\"kind\":\"issues\",\"value\":[{\"line\":2,\"code\":\"unknown_role\",\"detail\":\"<role>\",\"severity\":\"error\"}]}"
  let html = @checker_ui.render(input)
  assert_true(html.contains("Unknown role"))
  assert_true(html.contains("&lt;role&gt;"))
  assert_true(html.contains("data-focus-line=\"2\""))
}

///|
test "render complete report" {
  let input = "{\"lang\":\"zh\",\"people\":[{\"id\":\"A1\",\"name\":\"Lin\",\"roles\":[\"Software\"]}],\"issues\":[],\"statement\":\"Lin: Software.\",\"by_role\":[{\"label\":\"Software\",\"ids\":[\"A1\"]}],\"catalog\":[]}"
  let html = @checker_ui.render(input)
  assert_true(html.contains("data-checker-view=\"moonbit\""))
  assert_true(html.contains("Lin: Software."))
  assert_true(html.contains("A1"))
}

///|
test "draft comparison preserves names as text and reports each change" {
  let html = @checker_ui.render(
    (
      #|{"lang":"en","kind":"comparison","value":{"added":["a","b"],"removed":["c"],"order_changed":true,"changed":[{"id":"a","old_name":"<Lee>","new_name":"Lin & Wu","roles_added":["Software"],"roles_removed":["Validation"]}]}}
    ),
  )
  assert_true(html.contains("<li>Added authors: a, b</li>"))
  assert_true(html.contains("a name: &lt;Lee&gt; → Lin &amp; Wu"))
  assert_true(html.contains("a added roles: Software"))
  assert_true(html.contains("a removed roles: Validation"))
  assert_true(html.contains("relative order"))
  assert_false(html.contains("<Lee>"))
  assert_eq(@checker_ui.localize("baselineHint", "zh"), "")
  assert_eq(@checker_ui.localize("baselineHint", "en"), "")
}
