///|
fn extra_authors() -> Array[@tex.Author] {
  [
    @tex.Author::{
      id: "a",
      given: "Mei",
      family: "Lin",
      affiliations: ["Lab A", "Lab A"],
      email: "mei.private@example.org",
      orcid: "0000-0002-1825-0097",
      corresponding: false,
      equal: true,
      roles: ["Conceptualization"],
    },
    @tex.Author::{
      id: "b",
      given: "Rui",
      family: "Chen",
      affiliations: ["Lab A", "Lab B"],
      email: "rui.private@example.org",
      orcid: "",
      corresponding: false,
      equal: true,
      roles: ["Software"],
    },
    @tex.Author::{
      id: "c",
      given: "Alex",
      family: "Wu",
      affiliations: ["Lab B"],
      email: "alex.public@example.org",
      orcid: "",
      corresponding: true,
      equal: false,
      roles: ["Validation"],
    },
  ]
}

///|
test "IEEE block preserves order, marks equal contributors, deduplicates units, and hides private email" {
  let block = @tex.ieee_block(extra_authors())
  assert_true(
    block.contains(
      "\\IEEEauthorblockN{Mei Lin\\textsuperscript{EQ}\\IEEEauthorrefmark{1}, Rui Chen\\textsuperscript{EQ}\\IEEEauthorrefmark{1}\\IEEEauthorrefmark{2}, Alex Wu\\IEEEauthorrefmark{2}}",
    ),
  )
  assert_eq(block.split("\\IEEEauthorblockA").count() - 1, 2)
  assert_true(block.contains("Lab A"))
  assert_true(block.contains("Lab B"))
  assert_true(block.contains("These authors contributed equally"))
  assert_true(block.contains("alex.public@example.org"))
  assert_true(!block.contains("mei.private@example.org"))
  assert_true(!block.contains("rui.private@example.org"))
  assert_true(!block.contains("0000-0002-1825-0097"))
}

///|
test "AASTeX block keeps dual units and has one public corresponding contact" {
  let block = @tex.aas_block(extra_authors())
  assert_true(
    block.contains(
      "\\author{Mei Lin}\n\\altaffiliation{These authors contributed equally.}\n\\affiliation{Lab A}\n\\author{Rui Chen}",
    ),
  )
  assert_true(
    block.contains(
      "\\author{Rui Chen}\n\\altaffiliation{These authors contributed equally.}\n\\affiliation{Lab A}\n\\affiliation{Lab B}\n\\author{Alex Wu}",
    ),
  )
  assert_eq(block.split("\\affiliation{Lab A}").count() - 1, 2)
  assert_eq(block.split("\\affiliation{Lab B}").count() - 1, 2)
  assert_eq(block.split("\\email{").count() - 1, 1)
  assert_true(block.contains("\\correspondingauthor{Alex Wu}"))
  assert_true(block.contains("These authors contributed equally"))
  assert_true(!block.contains("private@example.org"))
  assert_true(!block.contains("0000-0002-1825-0097"))
}

///|
test "both main builders retain the escaped title and contribution fragment" {
  let title = "A \\& B\\_10\\%"
  let contribution = "\\section*{Author contributions}"
  let ieee = @tex.ieee_main(
    title,
    @tex.ieee_block(extra_authors()),
    contribution,
  )
  let aas = @tex.aas_main(title, @tex.aas_block(extra_authors()), contribution)
  assert_true(ieee.contains("\\documentclass[conference]{IEEEtran}"))
  assert_true(ieee.contains("\\IEEEoverridecommandlockouts"))
  assert_true(aas.contains("\\documentclass[twocolumn]{aastex631}"))
  assert_true(ieee.contains("\\title{" + title + "}"))
  assert_true(aas.contains("\\title{" + title + "}"))
  assert_true(ieee.contains(contribution))
  assert_true(aas.contains(contribution))
}

///|
test "both main builders add the CJK compiler preamble when needed" {
  let title = "二维响应"
  let ieee = @tex.ieee_main(title, @tex.ieee_block(extra_authors()), "")
  let aas = @tex.aas_main(title, @tex.aas_block(extra_authors()), "")
  assert_true(ieee.contains("\\usepackage{xeCJK}"))
  assert_true(aas.contains("\\usepackage{xeCJK}"))
}
