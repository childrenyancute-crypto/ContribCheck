///|
/// Common entry point for web and shell clients. Never evaluates input as code.
#export_name("checkContributions")
pub fn check_contributions(input : String) -> String {
  @json.to_json(@cc.check(input)).stringify()
}
