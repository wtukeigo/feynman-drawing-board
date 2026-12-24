import Cocoa
import UniformTypeIdentifiers
import WebKit

final class Studio: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private var window: NSWindow!
    private let web: WKWebView = {
        let configuration = WKWebViewConfiguration()
        Language.shared.connect(configuration)
        return WKWebView(frame: .zero, configuration: configuration)
    }()
    private let server = Process()
    private let studio = Bundle.main.resourceURL!.appendingPathComponent("studio")

    func applicationDidFinishLaunching(_ notification: Notification) {
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1200, height: 800),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Feynman Drawing Board"
        window.contentView = web
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        web.navigationDelegate = self
        web.uiDelegate = self
        // Node.js is optional: without it the page opens directly and exports .tex only.
        let places = ProcessInfo.processInfo.environment["FEYNMAN_DRAWING_BOARD_NODE"].map { [$0] }
            ?? ["/opt/homebrew/bin/node", "/usr/local/bin/node"]
        guard let node = places.first(where: FileManager.default.isExecutableFile) else { return openPage() }
        let pipe = Pipe()
        server.standardOutput = pipe
        server.executableURL = URL(fileURLWithPath: node)
        server.arguments = [studio.appendingPathComponent("server.mjs").path, "--port", "0"]
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = "/opt/homebrew/bin:/Library/TeX/texbin:/usr/local/bin:/usr/bin:/bin"
        server.environment = env
        do {
            try server.run()
            DispatchQueue.global().async {
                var buffer = Data()
                while !buffer.contains(10) {
                    let part = pipe.fileHandleForReading.availableData
                    if part.isEmpty { break }
                    buffer.append(part)
                }
                let line = String(decoding: buffer, as: UTF8.self).components(separatedBy: "\n")[0]
                DispatchQueue.main.async {
                    guard let link = line.split(separator: " ").last, let url = URL(string: String(link)),
                          url.host == "127.0.0.1", url.port != nil else {
                        return self.openPage()
                    }
                    self.web.load(URLRequest(url: url))
                }
            }
        } catch { openPage() }
    }

    private func openPage() {
        web.loadFileURL(studio.appendingPathComponent("index.html"), allowingReadAccessTo: studio)
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.shouldPerformDownload ? .download : .allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping @MainActor @Sendable (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.url : nil)
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        if server.isRunning { server.terminate() }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
@MainActor func setMenu() {
    let menu = NSMenu()
    let main = NSMenu()
    main.addItem(withTitle: tr("quit"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    menu.addItem(withTitle: "Feynman Drawing Board", action: nil, keyEquivalent: "").submenu = main
    let edit = NSMenu(title: tr("edit"))
    menu.addItem(withTitle: tr("edit"), action: nil, keyEquivalent: "").submenu = edit
    for (key, action, shortcut) in [("copy", "copy:", "c"), ("paste", "paste:", "v"), ("cut", "cut:", "x"), ("selectAll", "selectAll:", "a")] {
        edit.addItem(withTitle: tr(key), action: Selector(action), keyEquivalent: shortcut)
    }
    app.mainMenu = menu
}
setMenu()
Language.shared.onChange = { setMenu() }
let delegate = Studio()
app.delegate = delegate
app.run()
