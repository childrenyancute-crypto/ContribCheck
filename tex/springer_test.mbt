///|
fn springer_test_authors() -> Array[@tex.Author] {
  [
    @tex.Author::{
      id: "p1",
      given: "Mei",
      family: "Lin",
      affiliations: ["Department of Physics, Example University"],
      email: "mei@example.org",
      orcid: "0000-0000-0000-0000",
      corresponding: false,
      equal: true,
      roles: ["Conceptualization"],
    },
    @tex.Author::{
      id: "p2",
      given: "Rui",
      family: "Chen",
      affiliations: [
        "Department of Physics, Example University", "Center for Photonics, Example Institute",
      ],
      email: "r@example.org",
      orcid: "",
      corresponding: false,
      equal: true,
      roles: ["Software"],
    },
    @tex.Author::{
      id: "p3",
      given: "Alex",
      family: "Wu",
      affiliations: ["Center for Photonics, Example Institute"],
      email: "alex@example.org",
      orcid: "",
      corresponding: true,
      equal: false,
      roles: ["Validation"],
    },
  ]
}

///|
test "Springer block keeps order, equal notes and only corresponding email" {
  let block = @tex.springer_block(springer_test_authors())
  assert_true(block.contains("\\author[1]{\\fnm{Mei} \\sur{Lin}}"))
  assert_true(block.contains("\\author[1,2]{\\fnm{Rui} \\sur{Chen}}"))
  assert_true(block.contains("\\author*[2]{\\fnm{Alex} \\sur{Wu}}"))
  assert_true(block.contains("\\email{alex@example.org}"))
  assert_true(!block.contains("mei@example.org"))
  assert_true(!block.contains("r@example.org"))
  assert_eq(
    block.split("\\equalcont{These authors contributed equally.}").count() - 1,
    2,
  )
  assert_eq(block.split("\\affil[1]{").count() - 1, 1)
  assert_true(block.contains("\\affil*[2]"))
  assert_true(
    block.contains("\\orgname{Center for Photonics, Example Institute}"),
  )
}

///|
test "Springer main includes CJK compiler hint only when needed" {
  let block = @tex.springer_block(springer_test_authors())
  let english = @tex.springer_main(
    "Optical response", block, "\\section*{Author contributions}",
  )
  assert_true(english.contains("\\documentclass[pdflatex,sn-basic]{sn-jnl}"))
  assert_true(!english.contains("\\usepackage{xeCJK}"))
  let chinese = @tex.springer_main(
    "二维光学响应", block, "\\section*{作者贡献}",
  )
  assert_true(chinese.contains("\\usepackage{xeCJK}"))
  assert_true(chinese.contains("\\setCJKmainfont{FandolSong-Regular.otf}"))
}
