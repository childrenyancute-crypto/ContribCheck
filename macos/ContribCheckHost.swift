import AppKit
import Foundation

private let workspaceURL = URL(string: "http://127.0.0.1:4180/")!

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var statusItem: NSStatusItem!
    private var child: Process?
    private var startupFinished = false
    private var stopping = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        installStatusItem()
        startOrOpenWorkspace()
    }

    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        stopChild()
    }

    private func installStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem.button?.title = "CC"

        let menu = NSMenu(title: "ContribCheck")
        let open = NSMenuItem(title: "打开工作台", action: #selector(openWorkspace), keyEquivalent: "o")
        open.target = self
        menu.addItem(open)
        menu.addItem(.separator())
        let quit = NSMenuItem(title: "退出 ContribCheck", action: #selector(quit), keyEquivalent: "q")
        quit.target = self
        menu.addItem(quit)
        statusItem.menu = menu
    }

    private func startOrOpenWorkspace() {
        probeReady { [weak self] ready in
            guard let self else { return }
            if ready {
                self.startupFinished = true
                self.openWorkspace()
                return
            }
            self.launchHost()
        }
    }

    private func launchHost() {
        let workspace = Bundle.main.bundleURL
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .appendingPathComponent("ContribCheck", isDirectory: true)
        let node = URL(fileURLWithPath: "/opt/homebrew/bin/node")
        let host = workspace.appendingPathComponent("server/host.mjs")
        guard FileManager.default.isExecutableFile(atPath: node.path),
              FileManager.default.fileExists(atPath: host.path) else {
            showFailure("找不到 ContribCheck 或 Node.js。请确认应用位于 MoonBit准备 文件夹，并已安装 Node.js。")
            return
        }

        let process = Process()
        process.executableURL = node
        process.arguments = [host.path]
        process.currentDirectoryURL = workspace
        process.standardInput = FileHandle.nullDevice
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        process.terminationHandler = { [weak self] process in
            guard let self, !self.stopping, !self.startupFinished else { return }
            DispatchQueue.main.async {
                self.showFailure("本机服务意外停止。请重新打开 ContribCheck。")
            }
        }

        do {
            try process.run()
            child = process
            waitForReady(remaining: 40)
        } catch {
            showFailure("无法启动本机服务。请确认 Node.js 可以正常运行。")
        }
    }

    private func waitForReady(remaining: Int) {
        probeReady { [weak self] ready in
            guard let self else { return }
            if ready {
                self.startupFinished = true
                self.openWorkspace()
                return
            }
            guard remaining > 1, self.child?.isRunning == true else {
                self.stopChild()
                self.showFailure("本机服务启动超时。请重新打开 ContribCheck。")
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                self.waitForReady(remaining: remaining - 1)
            }
        }
    }

    private func probeReady(completion: @escaping (Bool) -> Void) {
        var request = URLRequest(url: workspaceURL.appendingPathComponent("ready"))
        request.httpMethod = "GET"
        request.timeoutInterval = 2
        URLSession.shared.dataTask(with: request) { data, response, _ in
            let ready = (response as? HTTPURLResponse)?.statusCode == 200
                && String(data: data ?? Data(), encoding: .utf8) == "ContribCheck-host-v1"
            DispatchQueue.main.async {
                completion(ready)
            }
        }.resume()
    }

    @objc private func openWorkspace() {
        NSWorkspace.shared.open(workspaceURL)
    }

    @objc private func quit() {
        NSApplication.shared.terminate(nil)
    }

    private func stopChild() {
        guard let child, child.isRunning else { return }
        child.terminate()
    }

    private func showFailure(_ message: String) {
        startupFinished = true
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = "ContribCheck 无法启动"
        alert.informativeText = message
        alert.addButton(withTitle: "确定")
        alert.runModal()
    }
}

let application = NSApplication.shared
application.setActivationPolicy(.accessory)
let delegate = AppDelegate()
application.delegate = delegate
application.run()
