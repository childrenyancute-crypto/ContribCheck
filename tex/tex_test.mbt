///|
fn sample(template : String) -> String {
  "{\"template\":\"" +
  template +
  "\",\"title\":\"Optical response of coupled resonators\",\"authors\":[{\"id\":\"p1\",\"given\":\"Mei\",\"family\":\"Lin\",\"affiliations\":[\"Department of Physics, Example University\"],\"email\":\"mei@example.org\",\"orcid\":\"0000-0000-0000-0000\",\"corresponding\":false,\"equal\":true,\"roles\":[\"Conceptualization\",\"Writing – original draft\"]},{\"id\":\"p2\",\"given\":\"Rui\",\"family\":\"Chen\",\"affiliations\":[\"Department of Physics, Example University\",\"Center for Photonics, Example Institute\",\"Department of Physics, Example University\"],\"email\":\"r@example.org\",\"orcid\":\"\",\"corresponding\":false,\"equal\":true,\"roles\":[\"Software\",\"数据整理\"]},{\"id\":\"p3\",\"given\":\"Alex\",\"family\":\"Wu\",\"affiliations\":[\"Center for Photonics, Example Institute\"],\"email\":\"alex@example.org\",\"orcid\":\"\",\"corresponding\":true,\"equal\":false,\"roles\":[\"Validation\",\"Software\"]}]}"
}

///|
fn parse_rendered(value : String) -> @tex.Rendered {
  let json = try! @json.parse(value)
  try! @json.from_json(json)
}

///|
fn occurrences(value : String, needle : String) -> Int32 {
  value.split(needle).count() - 1
}

///|
test "render revtex keeps order, deduplicates affiliations, and only exposes corresponding email" {
  let output = parse_rendered(@tex.render(sample("revtex")))
  assert_eq(output.error, "")
  assert_true(output.authors.contains("\\author{Mei Lin}"))
  assert_true(output.authors.contains("\\author{Rui Chen}"))
  assert_true(output.authors.contains("\\author{Alex Wu}"))
  assert_eq(
    occurrences(
      output.authors,
      "\\affiliation{Department of Physics, Example University}",
    ),
    2,
  )
  assert_eq(
    occurrences(
      output.authors,
      "\\affiliation{Center for Photonics, Example Institute}",
    ),
    2,
  )
  assert_true(output.authors.contains("\\email{alex@example.org}"))
  assert_true(!output.authors.contains("mei@example.org"))
  assert_eq(
    occurrences(output.authors, "\\thanks{These authors contributed equally.}"),
    2,
  )
  let after_email = output.authors.split("\\email{alex@example.org}").to_array()
  assert_true(after_email[1].contains("\\affiliation{Center for Photonics"))
  assert_true(output.contributions.contains("Data curation"))
  assert_true(output.main.contains("\\documentclass"))
}

///|
test "render elsevier escapes special characters and emits equal marker" {
  let input = sample("elsevier").replace(
    old="Optical response of coupled resonators",
    new="A & B_10%",
  )
  let output = parse_rendered(@tex.render(input))
  assert_eq(output.error, "")
  assert_true(output.main.contains("A \\& B\\_10\\%"))
  assert_true(output.authors.contains("\\ead{alex@example.org}"))
  assert_true(!output.authors.contains("mei@example.org"))
  assert_true(output.authors.contains("\\fntext[equal]"))
  assert_true(output.authors.contains("\\address[inst1]"))
}

///|
test "article keeps equal and corresponding notes inside each author" {
  let output = parse_rendered(@tex.render(sample("article")))
  assert_eq(output.error, "")
  assert_true(
    output.authors.contains(
      "\\author[1]{Mei Lin\\thanks{These authors contributed equally.}}",
    ),
  )
  assert_true(
    output.authors.contains("\\thanks{Corresponding author: alex@example.org}"),
  )
}

///|
test "CJK content opts into XeLaTeX while English stays pdfLaTeX-compatible" {
  let english = parse_rendered(@tex.render(sample("revtex")))
  assert_true(!english.main.contains("\\usepackage{xeCJK}"))
  let chinese = sample("revtex").replace(
    old="Optical response of coupled resonators",
    new="二维光学响应",
  )
  let output = parse_rendered(@tex.render(chinese))
  assert_true(output.main.contains("\\usepackage{xeCJK}"))
  assert_true(output.main.contains("\\setCJKmainfont{FandolSong-Regular.otf}"))
  assert_true(output.main.contains("compile this output with XeLaTeX"))
}

///|
test "malformed JSON and unknown templates return bounded errors" {
  let bad = parse_rendered(@tex.render("{"))
  assert_true(bad.error != "")
  let unknown = parse_rendered(@tex.render(sample("other")))
  assert_true(unknown.error.contains("template"))
}
