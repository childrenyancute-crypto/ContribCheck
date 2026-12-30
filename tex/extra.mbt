///|
/// Render an IEEEtran author block.
///
/// This is the contents of IEEEtran's outer `\\author{...}` command; callers
/// may paste it directly between that command's braces. `ieee_main` supplies
/// the outer command for a complete document. Equal contributors receive a
/// visible superscript `EQ` marker and a single note. Only the explicitly
/// corresponding author's public email is emitted.
pub fn ieee_block(authors : Array[Author]) -> String {
  let (indices, affiliations) = affiliation_data(authors)
  let names : Array[String] = []
  let equal_names : Array[String] = []
  for author in authors {
    let marks = author_affiliations(author, indices)
      .map(index => "\\IEEEauthorrefmark{" + index.to_string() + "}")
      .join("")
    let equal_mark = if author.equal { "\\textsuperscript{EQ}" } else { "" }
    let name = tex_escape(display_name(author))
    names.push(name + equal_mark + marks)
    if author.equal {
      equal_names.push(name)
    }
  }
  let result : Array[String] = []
  result.push("\\IEEEauthorblockN{" + names.join(", ") + "}")
  for i = 0; i < affiliations.length(); i = i + 1 {
    result.push(
      "\\IEEEauthorblockA{\\IEEEauthorrefmark{" +
      (i + 1).to_string() +
      "}\\textit{" +
      tex_escape(affiliations[i]) +
      "}}",
    )
  }
  if !equal_names.is_empty() {
    result.push(
      "\\thanks{\\textsuperscript{EQ} These authors contributed equally: " +
      equal_names.join(", ") +
      ".}",
    )
  }
  for author in authors {
    if author.corresponding && !clean(author.email).is_empty() {
      result.push(
        "\\thanks{Corresponding author: " +
        tex_escape(clean(author.email)) +
        "}",
      )
    }
  }
  result.join("\n")
}

///|
/// Render an AASTeX 6.31 author block. AASTeX indexes duplicate affiliations
/// itself, so each author can retain the original affiliation order.
pub fn aas_block(authors : Array[Author]) -> String {
  let (indices, affiliations) = affiliation_data(authors)
  let result : Array[String] = []
  for author in authors {
    result.push("\\author{" + tex_escape(display_name(author)) + "}")
    if author.equal {
      result.push("\\altaffiliation{These authors contributed equally.}")
    }
    for index in author_affiliations(author, indices) {
      let affiliation = affiliations[index.to_int() - 1]
      result.push("\\affiliation{" + tex_escape(affiliation) + "}")
    }
  }
  for author in authors {
    if author.corresponding {
      result.push(
        "\\correspondingauthor{" + tex_escape(display_name(author)) + "}",
      )
      if !clean(author.email).is_empty() {
        result.push("\\email{" + tex_escape(clean(author.email)) + "}")
      }
    }
  }
  result.join("\n")
}

///|
/// Produce a compact, self-contained IEEEtran demonstration manuscript.
pub fn ieee_main(
  title : String,
  block : String,
  contributions : String,
) -> String {
  let cjk = cjk_preamble(title + block + contributions)
  "\\documentclass[conference]{IEEEtran}\n" +
  "\\IEEEoverridecommandlockouts\n" +
  "\\usepackage[T1]{fontenc}\n" +
  cjk +
  "\\begin{document}\n" +
  "\\title{" +
  title +
  "}\n" +
  "\\author{\n" +
  block +
  "\n}\n" +
  "\\maketitle\n" +
  "\\begin{abstract}\nAuthor information and contributions require final team review.\n\\end{abstract}\n" +
  contributions +
  "\n\\end{document}\n"
}

///|
/// Produce a compact, self-contained AASTeX 6.31 demonstration manuscript.
pub fn aas_main(
  title : String,
  block : String,
  contributions : String,
) -> String {
  let cjk = cjk_preamble(title + block + contributions)
  "\\documentclass[twocolumn]{aastex631}\n" +
  cjk +
  "\\begin{document}\n" +
  "\\title{" +
  title +
  "}\n" +
  block +
  "\n\\begin{abstract}\nAuthor information and contributions require final team review.\n\\end{abstract}\n" +
  contributions +
  "\n\\end{document}\n"
}
