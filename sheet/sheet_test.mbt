///|
fn expect_bad(input : String, line : Int32, code : String) -> Unit raise {
  let failed = try {
    ignore(@sheet.parse(input))
    false
  } catch {
    @sheet.BadSheet(actual_line, actual_code) => {
      assert_eq(actual_line, line)
      assert_eq(actual_code, code)
      true
    }
  }
  assert_true(failed)
}

///|
test "CSV trims cells, preserves empty cells, and records physical lines" {
  let rows = @sheet.parse(
    "id,name,role\r\n\r\n a1 , Alice, Software \r\na2,,\"Writing, review\"\r\n",
  )
  assert_eq(rows.length(), 2)
  assert_eq(rows[0], @sheet.Row::{
    line: 3,
    id: "a1",
    name: "Alice",
    role: "Software",
  })
  assert_eq(rows[1], @sheet.Row::{
    line: 4,
    id: "a2",
    name: "",
    role: "Writing, review",
  })

  let edge_empty = @sheet.parse("id,name,role\n,Alice,Software\nB,Bob,\n")
  assert_eq(edge_empty[0].id, "")
  assert_eq(edge_empty[1].role, "")
}

///|
test "TSV and Chinese headers are accepted" {
  let rows = @sheet.parse(
    "\u{FEFF}作者编号\t姓名\t角色\nA\t张三\tSoftware\n",
  )
  assert_eq(rows, [
    @sheet.Row::{ line: 2, id: "A", name: "张三", role: "Software", },
  ])
  let rows2 = @sheet.parse("编号,姓名,角色\nB,李四,Writing\n")
  assert_eq(rows2[0].id, "B")
  let rows3 = @sheet.parse("\u{FEFF}\"id\",name,role\nA,Wu,Validation\n")
  assert_eq(rows3[0].id, "A")
  let edge_tsv = @sheet.parse("id\tname\trole\n\tAlice\tSoftware\nB\tBob\t\n")
  assert_eq(edge_tsv[0].id, "")
  assert_eq(edge_tsv[1].role, "")
}

///|
test "quoted CSV commas and escaped quotes are decoded" {
  let rows = @sheet.parse(
    "id,name,role\nA,\"Doe, Jane\",\"Writing \"\"review\"\"\"\n",
  )
  assert_eq(rows[0].name, "Doe, Jane")
  assert_eq(rows[0].role, "Writing \"review\"")
}

///|
test "malformed shapes report their physical row" {
  expect_bad("id,name,role\nA,B\n", 2, "wrong_columns")
  expect_bad("id,name,role\n\nA,B,C,D\n", 3, "wrong_columns")
  expect_bad("id,name\nA,B\n", 1, "invalid_header")
  expect_bad("\nnot,id,role\nA,B,C\n", 2, "invalid_header")
}

///|
test "multiline cells and malformed quotes are rejected" {
  expect_bad("id,name,role\nA,\"Alice\nSmith\",Software\n", 2, "multiline_cell")
  expect_bad("id,name,role\nA,\"Alice,Software\n", 2, "multiline_cell")
  expect_bad("id,name,role\nA,Alice\"Smith,Software\n", 2, "malformed_csv")
  expect_bad("id,name,role\nA,\"Alice\"x,Software\n", 2, "malformed_csv")
  expect_bad("id,name,role\n\nA,\"Alice\"x,Software\n", 3, "malformed_csv")
}

///|
test "limits reject oversized input, cells, and row count" {
  expect_bad("x".repeat(1_048_577), 1, "input_too_large")
  expect_bad(
    "id,name,role\nA," + "x".repeat(4_097) + ",Software\n",
    2,
    "cell_too_large",
  )
  let mut many = "id,name,role\n"
  for i = 0; i < 10_001; i = i + 1 {
    many += "A,Name,Software\n"
  }
  expect_bad(many, 10_002, "too_many_rows")
}
