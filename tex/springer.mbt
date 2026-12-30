///|
/// Render an author block for the Springer Nature sn-jnl template.
///
/// The star marks a corresponding author, equalcont marks each author who
/// shares equal contribution, and only corresponding authors' public emails
/// are emitted. Affiliation order follows the first appearance in the record.
pub fn springer_block(authors : Array[Author]) -> String {
  let (indices, affiliations) = affiliation_data(authors)
  let corresponding_affiliation : Int32? = {
    let mut found : Int32? = None
    for author in authors {
      if author.corresponding {
        let own = author_affiliations(author, indices)
        if found is None && !own.is_empty() {
          found = Some(own[0])
        }
      }
    }
    found
  }
  let lines : Array[String] = []
  for author in authors {
    let refs = author_affiliations(author, indices)
      .map(index => index.to_string())
      .join(",")
    let star = if author.corresponding { "*" } else { "" }
    let given = clean(author.given)
    let family = clean(author.family)
    let name = if given.is_empty() {
      "\\sur{" + tex_escape(family) + "}"
    } else if family.is_empty() {
      "\\fnm{" + tex_escape(given) + "}"
    } else if has_cjk(family) && has_cjk(given) {
      "\\sur{" + tex_escape(family) + "}\\fnm{" + tex_escape(given) + "}"
    } else {
      "\\fnm{" + tex_escape(given) + "} \\sur{" + tex_escape(family) + "}"
    }
    lines.push("\\author" + star + "[" + refs + "]{" + name + "}")
    if author.corresponding && !clean(author.email).is_empty() {
      lines.push("\\email{" + tex_escape(clean(author.email)) + "}")
    }
    if author.equal {
      lines.push("\\equalcont{These authors contributed equally.}")
    }
  }
  for i = 0; i < affiliations.length(); i = i + 1 {
    let index = (i + 1).to_int()
    let star = match corresponding_affiliation {
      Some(primary) if primary == index => "*"
      _ => ""
    }
    lines.push(
      "\\affil" +
      star +
      "[" +
      index.to_string() +
      "]{\\orgname{" +
      tex_escape(affiliations[i]) +
      "}}",
    )
  }
  lines.join("\n")
}

///|
/// Build a compact, self-contained Springer Nature manuscript shell.
///
/// The title is already escaped by the caller. The contribution block is
/// inserted after the title page and can contain the project's standard
/// CRediT section.
pub fn springer_main(
  title : String,
  block : String,
  contributions : String,
) -> String {
  let cjk = cjk_preamble(title + block + contributions)
  "\\documentclass[pdflatex,sn-basic]{sn-jnl}\n" +
  // sn-jnl registers \allowdisplaybreaks at begin-document; amsmath
  // provides that command even when the generated manuscript has no math.
  "\\usepackage{amsmath,amssymb,amsfonts}\n" +
  cjk +
  "\\begin{document}\n" +
  "\\title[" +
  title +
  "]{" +
  title +
  "}\n" +
  block +
  "\n\\abstract{Author information and contributions require final team review.}\n" +
  "\\maketitle\n\n" +
  contributions +
  "\n\\end{document}\n"
}
