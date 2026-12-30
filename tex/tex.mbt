///|
#derive(@json.FromJson)
pub(all) struct Author {
  id : String
  given : String
  family : String
  affiliations : Array[String]
  email : String
  orcid : String
  corresponding : Bool
  equal : Bool
  roles : Array[String]
}

///|
#derive(@json.FromJson)
pub(all) struct Request {
  template : String
  title : String
  authors : Array[Author]
}

///|
#derive(@json.ToJson, @json.FromJson)
pub(all) struct Rendered {
  authors : String
  contributions : String
  main : String
  error : String
}

///|
fn error_json(message : String) -> String {
  @json.to_json(Rendered::{
    authors: "",
    contributions: "",
    main: "",
    error: message,
  }).stringify()
}

///|
fn clean(value : String) -> String {
  value.trim().to_owned()
}

///|
fn tex_piece(ch : Char) -> String {
  match ch {
    '\\' => "\\textbackslash{}"
    '&' => "\\&"
    '%' => "\\%"
    '$' => "\\$"
    '#' => "\\#"
    '_' => "\\_"
    '{' => "\\{"
    '}' => "\\}"
    '~' => "\\textasciitilde{}"
    '^' => "\\textasciicircum{}"
    _ => ch.to_string()
  }
}

///|
fn tex_escape(value : String) -> String {
  value.to_array().map(tex_piece).join("")
}

///|
fn has_cjk(value : String) -> Bool {
  for ch in value.to_array() {
    let code = ch.to_int()
    if code >= 0x3400 && code <= 0x9FFF {
      return true
    }
  }
  false
}

///|
fn cjk_preamble(value : String) -> String {
  if has_cjk(value) {
    "\\usepackage{xeCJK}\n\\IfFontExistsTF{FandolSong-Regular.otf}{\\setCJKmainfont{FandolSong-Regular.otf}}{\\setCJKmainfont{Songti SC}}\n% CJK text detected; compile this output with XeLaTeX. FandolSong-Regular is preferred when installed.\n"
  } else {
    ""
  }
}

///|
fn display_name(author : Author) -> String {
  let given = clean(author.given)
  let family = clean(author.family)
  if given.is_empty() {
    if family.is_empty() {
      "Unnamed author"
    } else {
      family
    }
  } else if family.is_empty() {
    given
  } else if has_cjk(family) && has_cjk(given) {
    family + given
  } else {
    given + " " + family
  }
}

///|
fn role_label(value : String) -> String {
  match @roles.resolve(value) {
    Some(role) => role.label
    None => clean(value)
  }
}

///|
fn role_text(author : Author) -> String {
  let roles = author.roles.map(role_label).filter(role => !role.is_empty())
  if roles.is_empty() {
    "Contribution to be confirmed"
  } else {
    roles.join(", ")
  }
}

///|
fn affiliation_data(
  authors : Array[Author],
) -> (Map[String, Int32], Array[String]) {
  let indices : Map[String, Int32] = Map([])
  let values : Array[String] = []
  for author in authors {
    for raw in author.affiliations {
      let value = clean(raw)
      if !value.is_empty() && indices.get(value) is None {
        indices[value] = values.length().to_int() + 1
        values.push(value)
      }
    }
  }
  (indices, values)
}

///|
fn author_affiliations(
  author : Author,
  indices : Map[String, Int32],
) -> Array[Int32] {
  let seen : Map[String, Bool] = Map([])
  let result : Array[Int32] = []
  for raw in author.affiliations {
    let value = clean(raw)
    guard value != "" else { continue }
    guard seen.get(value) is None else { continue }
    guard indices.get(value) is Some(index) else { continue }
    seen[value] = true
    result.push(index)
  }
  result
}

///|
fn revtex_authors(
  authors : Array[Author],
  indices : Map[String, Int32],
) -> String {
  let result : Array[String] = []
  for author in authors {
    result.push("\\author{" + tex_escape(display_name(author)) + "}")
    if author.equal {
      result.push("\\thanks{These authors contributed equally.}")
    }
    if author.corresponding && !clean(author.email).is_empty() {
      result.push("\\email{" + tex_escape(clean(author.email)) + "}")
    }
    for index in author_affiliations(author, indices) {
      result.push(
        "\\affiliation{" + tex_escape(affiliation_for(index, indices)) + "}",
      )
    }
  }
  result.join("\n")
}

///|
fn elsevier_authors(
  authors : Array[Author],
  indices : Map[String, Int32],
  affiliations : Array[String],
) -> String {
  let result : Array[String] = []
  for author in authors {
    let refs = author_affiliations(author, indices)
      .map(index => "inst" + index.to_string())
      .join(",")
    let marks = if author.equal { "\\fnref{equal}" } else { "" }
    let corresponding = if author.corresponding { "\\corref{cor1}" } else { "" }
    result.push(
      "\\author[" +
      refs +
      "]{" +
      tex_escape(display_name(author)) +
      marks +
      corresponding +
      "}",
    )
    if author.corresponding && !clean(author.email).is_empty() {
      result.push("\\ead{" + tex_escape(clean(author.email)) + "}")
    }
  }
  if authors.any(author => author.equal) {
    result.push("\\fntext[equal]{These authors contributed equally.}")
  }
  if authors.any(author => author.corresponding) {
    result.push("\\cortext[cor1]{Corresponding author}")
  }
  for i = 0; i < affiliations.length(); i = i + 1 {
    result.push(
      "\\address[inst" +
      (i + 1).to_string() +
      "]{" +
      tex_escape(affiliations[i]) +
      "}",
    )
  }
  result.join("\n")
}

///|
fn article_authors(
  authors : Array[Author],
  indices : Map[String, Int32],
) -> String {
  let result : Array[String] = []
  for author in authors {
    let equal_note = if author.equal {
      "\\thanks{These authors contributed equally.}"
    } else {
      ""
    }
    let corresponding_note = if author.corresponding &&
      !clean(author.email).is_empty() {
      "\\thanks{Corresponding author: " + tex_escape(clean(author.email)) + "}"
    } else {
      ""
    }
    result.push(
      "\\author[" +
      author_affiliations(author, indices)
      .map(index => index.to_string())
      .join(",") +
      "]{" +
      tex_escape(display_name(author)) +
      equal_note +
      corresponding_note +
      "}",
    )
  }
  let seen : Map[String, Bool] = Map([])
  for author in authors {
    for index in author_affiliations(author, indices) {
      let key = index.to_string()
      if seen.get(key) is None {
        result.push(
          "\\affil[" +
          key +
          "]{" +
          tex_escape(affiliation_for(index, indices)) +
          "}",
        )
        seen[key] = true
      }
    }
  }
  result.join("\n")
}

///|
fn contributions(authors : Array[Author]) -> String {
  let lines = authors.map(author => {
    "\\textbf{" +
    tex_escape(display_name(author)) +
    "}: " +
    tex_escape(role_text(author)) +
    ".\\\\"
  })
  "\\section*{Author contributions}\n\\noindent\n" + lines.join("\n")
}

///|
/// Render the approved author record into a journal template.
pub fn render(input : String) -> String {
  let parsed = @json.parse(input) catch {
    _ => return error_json("input is not valid JSON")
  }
  let request : Request = @json.from_json(parsed) catch {
    _ => return error_json("input does not match the author record format")
  }
  if request.authors.is_empty() {
    return error_json("authors must not be empty")
  }
  let title = tex_escape(clean(request.title))
  let (indices, affiliations) = affiliation_data(request.authors)
  let author_block = match request.template {
    "revtex" => revtex_authors(request.authors, indices)
    "elsevier" => elsevier_authors(request.authors, indices, affiliations)
    "springer" => springer_block(request.authors)
    "ieee" => ieee_block(request.authors)
    "aas" => aas_block(request.authors)
    "article" => article_authors(request.authors, indices)
    _ =>
      return error_json(
        "template must be revtex, elsevier, springer, ieee, aas, or article",
      )
  }
  let contribution_block = contributions(request.authors)
  let cjk = cjk_preamble(title + author_block + contribution_block)
  let main = match request.template {
    "springer" => springer_main(title, author_block, contribution_block)
    "ieee" => ieee_main(title, author_block, contribution_block)
    "aas" => aas_main(title, author_block, contribution_block)
    "revtex" =>
      "\\documentclass[aps,pra,reprint,superscriptaddress,nofootinbib]{revtex4-2}\n" +
      cjk +
      "\\begin{document}\n\\title{" +
      title +
      "}\n" +
      author_block +
      "\n\\begin{abstract}\nAuthor information and contributions require final team review.\n\\end{abstract}\n\\maketitle\n\n" +
      contribution_block +
      "\n\\end{document}\n"
    "elsevier" =>
      "\\documentclass[preprint,12pt]{elsarticle}\n" +
      cjk +
      "\\begin{document}\n\\begin{frontmatter}\n\\title{" +
      title +
      "}\n" +
      author_block +
      "\n\\end{frontmatter}\n\n" +
      contribution_block +
      "\n\\end{document}\n"
    _ =>
      "\\documentclass[11pt]{article}\n\\usepackage[T1]{fontenc}\n\\usepackage{authblk}\n" +
      cjk +
      "\\begin{document}\n\\title{" +
      title +
      "}\n" +
      author_block +
      "\n\\maketitle\n\n" +
      contribution_block +
      "\n\\end{document}\n"
  }
  @json.to_json(Rendered::{
    authors: if request.template == "ieee" {
      "\\author{\n" + author_block + "\n}"
    } else {
      author_block
    },
    contributions: contribution_block,
    main,
    error: "",
  }).stringify()
}

///|
fn affiliation_for(index : Int32, indices : Map[String, Int32]) -> String {
  for (key, value) in indices {
    if value == index {
      return key
    }
  }
  ""
}
