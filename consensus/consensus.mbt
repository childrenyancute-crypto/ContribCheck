///|
/// A contributor in the proposed author order.
#derive(@json.ToJson, @json.FromJson, Eq)
pub(all) struct Author {
  id : String
  given : String
  family : String
  sortKey : String
}

///|
/// A response attached to one exact order and contribution version.
#derive(@json.ToJson, @json.FromJson, Eq)
pub(all) struct Response {
  id : String
  orderVersion : Int32
  creditVersion : Int32
  order : String
  credit : String
}

///|
/// JSON input for the order and confirmation consensus calculation.
#derive(@json.ToJson, @json.FromJson, Eq)
pub(all) struct Input {
  authors : Array[Author]
  proposals : Array[Array[String]]
  orderVersion : Int32
  creditVersion : Int32
  responses : Array[Response]
}

///|
/// One anonymous order proposal and its frequency.
#derive(@json.ToJson, @json.FromJson, Debug, Eq)
pub(all) struct Choice {
  ids : Array[String]
  count : Int32
}

///|
/// The effective response for one author at the current versions.
#derive(@json.ToJson, @json.FromJson, Debug, Eq)
pub(all) struct State {
  id : String
  order : String
  credit : String
}

///|
/// A deterministic summary. `unanimous` is true only when every author has
/// explicitly answered yes to both current-version questions.
#derive(@json.ToJson, @json.FromJson, Debug, Eq)
pub(all) struct Evaluation {
  error : String
  alphabetical : Array[String]
  choices : Array[Choice]
  orderYes : Int32
  creditYes : Int32
  complete : Int32
  unanimous : Bool
  states : Array[State]
}

///|
priv struct IndexedAuthor {
  author : Author
  index : Int32
}

///|
fn empty_evaluation(error : String) -> Evaluation {
  {
    error,
    alphabetical: [],
    choices: [],
    orderYes: 0,
    creditYes: 0,
    complete: 0,
    unanimous: false,
    states: [],
  }
}

///|
fn output(value : Evaluation) -> String {
  @json.to_json(value).stringify()
}

///|
fn lower_trim(value : String) -> String {
  value.trim().to_owned().to_lower()
}

///|
fn compare_text(left : String, right : String) -> Int32 {
  left.to_lower().lexical_compare(right.to_lower())
}

///|
fn compare_ids(left : Array[String], right : Array[String]) -> Int32 {
  let length = if left.length() < right.length() {
    left.length()
  } else {
    right.length()
  }
  for i = 0; i < length; i = i + 1 {
    let order = left[i].lexical_compare(right[i])
    if order != 0 {
      return order
    }
  }
  left.length() - right.length()
}

///|
fn valid_vote(value : String) -> Bool {
  value == "yes" || value == "no" || value == "pending"
}

///|
fn author_sort_key(author : Author) -> String {
  let explicit = lower_trim(author.sortKey)
  if explicit != "" {
    explicit
  } else {
    lower_trim(author.family)
  }
}

///|
fn compare_author(left : IndexedAuthor, right : IndexedAuthor) -> Int32 {
  let key_order = compare_text(
    author_sort_key(left.author),
    author_sort_key(right.author),
  )
  if key_order != 0 {
    return key_order
  }
  let given_order = compare_text(left.author.given, right.author.given)
  if given_order != 0 {
    return given_order
  }
  left.index - right.index
}

///|
fn valid_author(author : Author) -> Bool {
  // A single-name author is valid. Store that name in `family`.
  author.id.trim() != "" && author.family.trim() != ""
}

///|
fn author_ids(authors : Array[Author]) -> Array[String] {
  authors.map(author => author.id)
}

///|
fn has_id(ids : Array[String], id : String) -> Bool {
  ids.any(value => value == id)
}

///|
fn validate_proposal(
  proposal : Array[String],
  id_set : Map[String, Bool],
  expected_count : Int32,
) -> String? {
  if proposal.length() != expected_count {
    return Some("proposal must contain every author exactly once")
  }
  let seen : Map[String, Bool] = Map([])
  for id in proposal {
    if id_set.get(id) is None {
      return Some("proposal contains an unknown author id")
    }
    if seen.get(id) is Some(_) {
      return Some("proposal contains a duplicate author id")
    }
    seen[id] = true
  }
  if seen.length() != expected_count {
    return Some("proposal is missing an author id")
  }
  None
}

///|
fn alphabetical_order(authors : Array[Author]) -> Array[String] {
  let indexed : Array[IndexedAuthor] = []
  for i = 0; i < authors.length(); i = i + 1 {
    indexed.push({ author: authors[i], index: i, })
  }
  indexed.sort_by(compare_author)
  indexed.map(item => item.author.id)
}

///|
fn choices_for(proposals : Array[Array[String]]) -> Array[Choice] {
  let choices : Array[Choice] = []
  let choice_indexes : Map[String, Int32] = Map([])
  for proposal in proposals {
    let key = proposal_key(proposal)
    let mut found = -1
    match choice_indexes.get(key) {
      Some(index) => found = index
      None => ()
    }
    if found < 0 {
      choice_indexes[key] = choices.length()
      choices.push({ ids: proposal, count: 1, })
    } else {
      let choice = choices[found]
      choices[found] = { ids: choice.ids, count: choice.count + 1, }
    }
  }
  choices.sort_by((left, right) => {
    let count_order = right.count - left.count
    if count_order != 0 {
      count_order
    } else {
      compare_ids(left.ids, right.ids)
    }
  })
  choices
}

///|
fn proposal_key(ids : Array[String]) -> String {
  let mut key = ""
  for id in ids {
    key += id.length().to_string() + ":" + id
  }
  key
}

///|
fn states_for(
  input : Input,
  author_ids : Array[String],
) -> (Array[State], Int32, Int32, Int32, Bool, String?) {
  let responses : Map[String, Response] = Map([])
  for response in input.responses {
    if !has_id(author_ids, response.id) {
      return (
        [],
        0,
        0,
        0,
        false,
        Some("response contains an unknown author id"),
      )
    }
    if responses.get(response.id) is Some(_) {
      return (
        [],
        0,
        0,
        0,
        false,
        Some("response contains a duplicate author id"),
      )
    }
    if !valid_vote(response.order) || !valid_vote(response.credit) {
      return ([], 0, 0, 0, false, Some("response contains an invalid vote"))
    }
    responses[response.id] = response
  }
  let states : Array[State] = []
  let mut order_yes : Int32 = 0
  let mut credit_yes : Int32 = 0
  let mut complete : Int32 = 0
  for id in author_ids {
    let order = match responses.get(id) {
      Some(response) if response.orderVersion == input.orderVersion =>
        response.order
      _ => "pending"
    }
    let credit = match responses.get(id) {
      Some(response) if response.creditVersion == input.creditVersion =>
        response.credit
      _ => "pending"
    }
    if order == "yes" {
      order_yes += 1
    }
    if credit == "yes" {
      credit_yes += 1
    }
    if order == "yes" && credit == "yes" {
      complete += 1
    }
    states.push({ id, order, credit, })
  }
  let unanimous = author_ids.length() > 0 && complete == author_ids.length()
  (states, order_yes, credit_yes, complete, unanimous, None)
}

///|
/// Calculate anonymous order proposals and current-version confirmations.
/// Invalid input is returned as a structured `error`, so a web client can
/// display a correction instead of crashing or treating an invalid proposal
/// as a vote.
pub fn evaluate(input : String) -> String {
  let parsed = @json.parse(input) catch {
    _ => return output(empty_evaluation("invalid JSON input"))
  }
  let value : Input = @json.from_json(parsed) catch {
    _ =>
      return output(
        empty_evaluation("JSON does not match the consensus input shape"),
      )
  }
  if value.authors.is_empty() {
    return output(empty_evaluation("at least one author is required"))
  }
  let ids = author_ids(value.authors)
  let id_set : Map[String, Bool] = Map([])
  for author in value.authors {
    if !valid_author(author) {
      return output(
        empty_evaluation(
          "each author needs an id and family name; given name may be empty",
        ),
      )
    }
    if id_set.get(author.id) is Some(_) {
      return output(empty_evaluation("author ids must be unique"))
    }
    id_set[author.id] = true
  }
  for proposal in value.proposals {
    match validate_proposal(proposal, id_set, ids.length()) {
      Some(error) => return output(empty_evaluation(error))
      None => ()
    }
  }
  let (states, order_yes, credit_yes, complete, unanimous, response_error) = states_for(
    value, ids,
  )
  match response_error {
    Some(error) => return output(empty_evaluation(error))
    None => ()
  }
  let alphabetical = if value.proposals.is_empty() {
    alphabetical_order(value.authors)
  } else {
    []
  }
  output({
    error: "",
    alphabetical,
    choices: choices_for(value.proposals),
    orderYes: order_yes,
    creditYes: credit_yes,
    complete,
    unanimous,
    states,
  })
}
