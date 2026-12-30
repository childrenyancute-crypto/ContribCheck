///|
/// One contributor-role assignment read from a CSV or TSV row.
///
/// `line` is the one-based physical input line. `id`, `name`, and `role` are
/// trimmed but intentionally not required to be non-empty. Checking whether
/// an assignment is complete belongs to the validation layer above this
/// format reader.
#derive(Eq, @debug.Debug)
pub(all) struct Row {
  line : Int32
  id : String
  name : String
  role : String
}

///|
/// A source-table error. The line is one-based. Codes are stable for callers
/// and deliberately short so a CLI can display them without parsing prose.
pub(all) suberror SheetError {
  BadSheet(Int32, String)
}

///|
const MAX_INPUT_LENGTH : Int32 = 1_048_576

///|
const MAX_ROWS : Int32 = 10_000

///|
const MAX_CELL_LENGTH : Int32 = 4_096

///|
priv enum ScanIssue {
  MultilineCell(Int32)
  MalformedCsv(Int32)
}

///|
fn empty_physical_line(line : String) -> Bool {
  line == "" || line == "\r"
}

///|
fn first_data_line(input : String) -> String? {
  for line in input.split("\n").to_array() {
    let owned = line.to_owned()
    if !empty_physical_line(owned) {
      return Some(owned)
    }
  }
  None
}

///|
fn choose_delimiter(input : String) -> Char {
  match first_data_line(input) {
    Some(line) if line.contains("\t") => '\t'
    _ => ','
  }
}

///|
/// Scan quotes before handing the input to the standard CSV decoder. The
/// decoder supports quoted newlines, while this format intentionally rejects
/// them so that every returned row has one unambiguous physical line number.
/// The same scan gives a useful line for malformed quote errors.
fn scan(input : String, delimiter : Char) -> ScanIssue? {
  let mut line : Int32 = 1
  let mut index : Int32 = 0
  let mut in_quote = false
  let mut at_field_start = true
  let mut after_quote = false
  let length = input.length()
  while index < length {
    let code = input.code_unit_at(index).to_int()
    if code == 34 {
      if in_quote {
        if index + 1 < length && input.code_unit_at(index + 1).to_int() == 34 {
          index += 2
          continue
        }
        in_quote = false
        after_quote = true
        at_field_start = false
      } else if at_field_start {
        in_quote = true
      } else {
        return Some(ScanIssue::MalformedCsv(line))
      }
    } else if code == 10 {
      if in_quote {
        return Some(ScanIssue::MultilineCell(line))
      }
      line += 1
      at_field_start = true
      after_quote = false
    } else if !in_quote {
      if code == delimiter.to_int() {
        at_field_start = true
        after_quote = false
      } else if after_quote &&
        code == 13 &&
        index + 1 < length &&
        input.code_unit_at(index + 1).to_int() == 10 {
        ()
      } else if after_quote {
        return Some(ScanIssue::MalformedCsv(line))
      } else {
        at_field_start = false
      }
    }
    index += 1
  }
  if in_quote {
    Some(ScanIssue::MalformedCsv(line))
  } else {
    None
  }
}

///|
fn strip_bom(value : String) -> String {
  if value.length() > 0 && value.code_unit_at(0).to_int() == 0xFEFF {
    value[1:].to_owned()
  } else {
    value
  }
}

///|
fn header_name(value : String) -> String {
  strip_bom(value).trim().to_owned().to_lower()
}

///|
fn valid_header(fields : Array[String]) -> Bool {
  if fields.length() != 3 {
    return false
  }
  let first = header_name(fields[0])
  let second = header_name(fields[1])
  let third = header_name(fields[2])
  (first == "id" && second == "name" && third == "role") ||
  (first == "作者编号" && second == "姓名" && third == "角色") ||
  (first == "编号" && second == "姓名" && third == "角色")
}

///|
fn strip_cr(value : String) -> String {
  if value.length() > 0 && value.code_unit_at(value.length() - 1).to_int() == 13 {
    value[:value.length() - 1].to_owned()
  } else {
    value
  }
}

///|
/// Parse a three-column contributor-role table.
///
/// Accepted headers are `id,name,role`, the tab-separated equivalent, and the
/// Chinese forms `作者编号,姓名,角色` and `编号,姓名,角色`. CSV quoting follows
/// the standard library's RFC 4180 decoder. Cells may be empty and are trimmed
/// for the returned row. A cell cannot contain a physical newline. Inputs are
/// bounded to 1,048,576 UTF-16 code units, 10,000 records, and 4,096 UTF-16 code units per cell.
pub fn parse(input : String) -> Array[Row] raise SheetError {
  if input.length() > MAX_INPUT_LENGTH {
    raise BadSheet(1, "input_too_large")
  }
  // Remove a UTF-16 BOM before quote scanning. Otherwise a quoted first
  // header cell would look like an unquoted BOM followed by a bare quote.
  let input = strip_bom(input)
  let delimiter = choose_delimiter(input)
  match scan(input, delimiter) {
    Some(ScanIssue::MultilineCell(line)) =>
      raise BadSheet(line, "multiline_cell")
    Some(ScanIssue::MalformedCsv(line)) => raise BadSheet(line, "malformed_csv")
    None => ()
  }
  let result : Array[Row] = []
  let mut line : Int32 = 1
  let mut header_seen = false
  let mut row_count : Int32 = 0
  for raw in input.split("\n").to_array() {
    let physical = raw.to_owned()
    if empty_physical_line(physical) {
      line += 1
      continue
    }
    let records = @csv.decode(
      strip_cr(physical),
      delimiter~,
      fields_per_record=Variable,
    ) catch {
      _ => raise BadSheet(line, "malformed_csv")
    }
    if records.length() != 1 {
      raise BadSheet(line, "malformed_csv")
    }
    let fields = records[0]
    if !header_seen {
      if !valid_header(fields) {
        raise BadSheet(line, "invalid_header")
      }
      header_seen = true
      line += 1
      continue
    }
    row_count += 1
    if row_count > MAX_ROWS {
      raise BadSheet(line, "too_many_rows")
    }
    if fields.length() != 3 {
      raise BadSheet(line, "wrong_columns")
    }
    if fields[0].length() > MAX_CELL_LENGTH ||
      fields[1].length() > MAX_CELL_LENGTH ||
      fields[2].length() > MAX_CELL_LENGTH {
      raise BadSheet(line, "cell_too_large")
    }
    result.push(Row::{
      line,
      id: fields[0].trim().to_owned(),
      name: fields[1].trim().to_owned(),
      role: fields[2].trim().to_owned(),
    })
    line += 1
  }
  if !header_seen {
    raise BadSheet(1, "missing_header")
  }
  result
}
