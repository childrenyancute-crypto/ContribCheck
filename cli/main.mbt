///|
/// Common entry point for web and shell clients. Never evaluates input as code.
#export_name("checkContributions")
pub fn check_contributions(input : String) -> String {
  @json.to_json(@cc.check(input)).stringify()
}

///|
/// Compare two rounds of an agreed contributor roster.
#export_name("compareDrafts")
pub fn compare_drafts(before : String, after : String) -> String {
  @json.to_json(@cc.compare_drafts(before, after)).stringify()
}
