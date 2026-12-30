///|
/// Status and feedback text for effects that complete in the browser.
fn Locale::message(self : Locale, key : String) -> String {
  if !self.en {
    return key
  }
  match key {
    "离线" => "Offline"
    "本机演练 · 不发信" => "Rehearsal · No email"
    "在线协作" => "Online"
    "本地草稿" => "Local draft"
    "ContribCheck · 署名与贡献协作" =>
      "ContribCheck · Authorship and contributions"
    "当前为离线模式" => "Offline mode"
    "无法连接服务" => "Cannot connect to the server"
    "未修改" => "No changes saved"
    "回执含个人资料，请私下传回。" =>
      "Return the response privately. It contains your contact details."
    "无法生成个人页" => "Unable to generate the review page"
    "已生成个人页，内含本人信息，仅发给该作者。" =>
      "Share this private page only with its author."
    "通用征集页已生成，可分发同一个文件。" =>
      "Share the same ballot with everyone."
    "已复制" => "Copied"
    "已选中，请手动复制" => "Selected. Copy manually."
    "，待全员确认" => " · Awaiting approvals"
    "本机尚无项目" => "No saved projects"
    "采集已停止，所有链接已失效" =>
      "Collection stopped. All links are invalid."
    "已复制，请仅私发给 " => "Copied. Share only with "
    "请手动复制选中的链接" => "Copy the selected link manually"
    "已生成新链接" => "New link created"
    "原链接已失效" => "Link revoked"
    "本机项目已删除" => "Project deleted"
    "已保存本地副本。在线管理另需管理凭证。" =>
      "Copy saved. Keep the owner key separately."
    "已保存本地文件，含团队资料，请妥善保管" =>
      "Project saved. Keep the file private."
    "尚未完成确认" => "Review is incomplete"
    "已开启，管理凭证请单独保存" =>
      "Review started. Keep the owner key private."
    "已同步最新进度" => "Progress updated"
    "在线项目已删除，本地副本尚未保存" =>
      "Project deleted from server. Local copy unsaved."
    "已撤销访问" => "Access revoked"
    "邮件已提交给发信服务" => "Email submitted"
    "已创建专属链接，7 天内有效" =>
      "Private link created. Valid for 7 days."
    "已提交邮件 " => "Emails submitted · "
    "文件超过 7 MB" => "File exceeds 7 MB"
    "已导入，请核对来源和版本" =>
      "Imported. Check the source and version."
    "请选择此服务的管理凭证" =>
      "Select the owner key for this service"
    "收到更新，进度已刷新" => "Progress updated"
    "暂时无法同步，请刷新进度" => "Sync failed. Refresh progress."
    _ => key
  }
}
