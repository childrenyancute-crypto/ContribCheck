///|
test "owner authors view keeps bilingual labels and escapes data" {
  let input =
    #|{"lang":"zh","page":"authors","fmt":"revtex","draft":true,"dirty":false,"online":false,"hosting":false,"preview":false,"network":false,"shownLink":"","until":"","mode":"离线","summary":"","issues":[],"tex":{"authors":"","contributions":"","main":""},"texError":"","state":{"complete":1,"states":[{"id":"a","order":"yes","credit":"pending"}],"alphabetical":["a"],"choices":[]},"sharing":{"phase":"off","links":[]},"p":{"title":"<Study>","phase":"review","orderVersion":1,"creditVersion":2,"round":1,"authors":[{"id":"a","family":"Lin","given":"Q","affiliations":["<Lab>"],"contact":"lin@example.org","email":"public@example.org","orcid":"0000-0001","sortKey":"Lin","equal":true,"corresponding":true,"roles":["Software"]}],"responses":[]}}
  let html = @owner_ui.render(input)
  assert_true(html.contains("作者资料"))
  assert_true(html.contains("署名预览"))
  assert_true(html.contains("&lt;Study&gt;"))
  assert_true(html.contains("&lt;Lab&gt;"))
  assert_true(html.contains("data-act=\"add\""))
}

///|
test "owner pages retain order, review and export action hooks" {
  let common =
    #|"fmt":"article","draft":false,"dirty":true,"online":true,"hosting":true,"preview":false,"network":true,"shownLink":"https://example.test/invite","until":"2030-01-01","mode":"在线协作","issues":["待确认"],"tex":{"authors":"authors","contributions":"credits","main":"main"},"texError":"","state":{"complete":0,"states":[{"id":"a","order":"pending","credit":"pending"}],"alphabetical":["a"],"choices":[{"ids":["a"],"count":1}]},"sharing":{"phase":"ready","links":[{"authorId":"a","url":"https://example.test/invite"}]},"p":{"title":"Paper","phase":"review","orderVersion":1,"creditVersion":1,"round":1,"authors":[{"id":"a","family":"Lin","given":"Q","affiliations":["Lab"],"contact":"lin@example.org","email":"public@example.org","orcid":"","sortKey":"Lin","equal":false,"corresponding":false,"roles":[]}],"responses":[]}
  let order = @owner_ui.render(
    "{\"lang\":\"en\",\"page\":\"order\"," + common + "}",
  )
  assert_true(order.contains("Current order"))
  assert_true(order.contains("Alphabetical order"))
  let review = @owner_ui.render(
    "{\"lang\":\"en\",\"page\":\"review\"," + common + "}",
  )
  assert_true(review.contains("Copy private link"))
  assert_true(review.contains("https://example.test/invite"))
  let export_page = @owner_ui.render(
    "{\"lang\":\"en\",\"page\":\"export\"," + common + "}",
  )
  assert_true(export_page.contains("Authors and affiliations"))
  assert_true(export_page.contains("id=\"tex-authors\""))
}
