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

///|
#export_name("renderTex")
pub fn render_tex(input : String) -> String {
  @tex.render(input)
}

///|
#export_name("evaluateOrder")
pub fn evaluate_order(input : String) -> String {
  @consensus.evaluate(input)
}

///|
#export_name("localizeMessage")
pub fn localize_message(text : String, lang : String) -> String {
  @checker_ui.localize(text, lang)
}

///|
#export_name("checkerView")
pub fn checker_view(input : String) -> String {
  @checker_ui.render(input)
}

///|
#export_name("reviewView")
pub fn review_view(input : String) -> String {
  @review_ui.render(input)
}

///|
#export_name("uiAction")
pub fn ui_action(input : String) -> String {
  @review_ui.action(input)
}

///|
#export_name("ownerView")
pub fn owner_view(input : String) -> String {
  @owner_ui.render(input)
}

///|
#export_name("projectCommand")
pub fn project_command(input : String) -> String {
  @project.command(input)
}
