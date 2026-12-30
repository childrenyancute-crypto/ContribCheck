///|
fn input_json(
  authors : String,
  proposals : String,
  order_version : Int32,
  credit_version : Int32,
  responses : String,
) -> String {
  "{" +
  "\"authors\":[" +
  authors +
  "]," +
  "\"proposals\":[" +
  proposals +
  "]," +
  "\"orderVersion\":" +
  order_version.to_string() +
  "," +
  "\"creditVersion\":" +
  credit_version.to_string() +
  "," +
  "\"responses\":[" +
  responses +
  "]}"
}

///|
fn parsed(input : String) -> @consensus.Evaluation raise {
  let json = @json.parse(@consensus.evaluate(input))
  @json.from_json(json)
}

///|
test "empty proposals return a stable family-name fallback" {
  let input = input_json(
    "{\"id\":\"a\",\"given\":\"Zoe\",\"family\":\"Smith\",\"sortKey\":\"\"},{\"id\":\"b\",\"given\":\"Ann\",\"family\":\"Adams\",\"sortKey\":\"\"},{\"id\":\"c\",\"given\":\"Bo\",\"family\":\"李\",\"sortKey\":\"Li\"}",
    "", 1, 1, "",
  )
  let result = parsed(input)
  assert_eq(result.error, "")
  assert_eq(result.alphabetical, ["b", "c", "a"])
  assert_true(result.choices.is_empty())
}

///|
test "a single-name author uses family as the display and sort field" {
  let result = parsed(
    input_json(
      "{\"id\":\"solo\",\"given\":\"\",\"family\":\"Curie\",\"sortKey\":\"\"}", "",
      1, 1, "",
    ),
  )
  assert_eq(result.error, "")
  assert_eq(result.alphabetical, ["solo"])
}

///|
test "equal anonymous proposals are grouped, counted, and sorted deterministically" {
  let input = input_json(
    "{\"id\":\"a\",\"given\":\"A\",\"family\":\"A\",\"sortKey\":\"A\"},{\"id\":\"b\",\"given\":\"B\",\"family\":\"B\",\"sortKey\":\"B\"},{\"id\":\"c\",\"given\":\"C\",\"family\":\"C\",\"sortKey\":\"C\"}",
    "[\"b\",\"a\",\"c\"],[\"a\",\"b\",\"c\"],[\"a\",\"b\",\"c\"]", 2, 4, "",
  )
  let result = parsed(input)
  assert_eq(result.choices.length(), 2)
  assert_eq(result.choices[0].ids, ["a", "b", "c"])
  assert_eq(result.choices[0].count, 2)
  assert_eq(result.choices[1].ids, ["b", "a", "c"])
}

///|
test "only current-version yes answers count as confirmation" {
  let input = input_json(
    "{\"id\":\"a\",\"given\":\"A\",\"family\":\"A\",\"sortKey\":\"A\"},{\"id\":\"b\",\"given\":\"B\",\"family\":\"B\",\"sortKey\":\"B\"}",
    "", 3, 8, "{\"id\":\"a\",\"orderVersion\":3,\"creditVersion\":8,\"order\":\"yes\",\"credit\":\"yes\"},{\"id\":\"b\",\"orderVersion\":2,\"creditVersion\":8,\"order\":\"yes\",\"credit\":\"no\"}",
  )
  let result = parsed(input)
  assert_eq(result.orderYes, 1)
  assert_eq(result.creditYes, 1)
  assert_eq(result.complete, 1)
  assert_true(!result.unanimous)
  assert_eq(result.states[0], { id: "a", order: "yes", credit: "yes", })
  assert_eq(result.states[1], { id: "b", order: "pending", credit: "no", })
}

///|
test "invalid proposals and duplicate responses are rejected" {
  let bad_proposal = parsed(
    input_json(
      "{\"id\":\"a\",\"given\":\"A\",\"family\":\"A\",\"sortKey\":\"A\"},{\"id\":\"b\",\"given\":\"B\",\"family\":\"B\",\"sortKey\":\"B\"}",
      "[\"a\",\"a\"]", 1, 1, "",
    ),
  )
  assert_true(bad_proposal.error != "")
  let duplicate = parsed(
    input_json(
      "{\"id\":\"a\",\"given\":\"A\",\"family\":\"A\",\"sortKey\":\"A\"}", "", 1,
      1, "{\"id\":\"a\",\"orderVersion\":1,\"creditVersion\":1,\"order\":\"yes\",\"credit\":\"yes\"},{\"id\":\"a\",\"orderVersion\":1,\"creditVersion\":1,\"order\":\"yes\",\"credit\":\"yes\"}",
    ),
  )
  assert_true(duplicate.error != "")
}

///|
test "invalid JSON is a structured error" {
  let result = parsed("not-json")
  assert_true(result.error != "")
  assert_true(result.states.is_empty())
}
