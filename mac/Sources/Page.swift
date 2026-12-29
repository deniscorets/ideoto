import AppKit
import WebKit

/// The interface of Ideoto with the data of one server, or the choice of a server if there is none yet.
@MainActor final class Page: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandlerWithReply {
    let server: Server?
    let view: WKWebView
    /// Answers what the page asks about servers.
    var onAsk: ([String: String]) async -> [String: Any] = { _ in [:] }

    init(_ server: Server?) {
        self.server = server
        let config = WKWebViewConfiguration()
        config.websiteDataStore = server.map { WKWebsiteDataStore(forIdentifier: $0.id) } ?? .nonPersistent()
        config.setURLSchemeHandler(Backend(server), forURLScheme: Backend.scheme)
        view = WKWebView(frame: .zero, configuration: config)
        super.init()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "app")
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsBackForwardNavigationGestures = true
        view.underPageBackgroundColor = .windowBackgroundColor
        let zoom = UserDefaults.standard.double(forKey: "zoom")
        view.pageZoom = zoom == 0 ? 1 : zoom
        load()
    }
    func load() { view.load(URLRequest(url: Backend.home)) }
    /// The view keeps its message handler, and with it this object, until told otherwise.
    func close() { view.configuration.userContentController.removeAllScriptMessageHandlers() }
    func zoom(_ by: Double?) {
        view.pageZoom = by.map { min(2, max(0.7, view.pageZoom + $0)) } ?? 1
        UserDefaults.standard.set(view.pageZoom, forKey: "zoom")
    }

    // MARK: Commands from the menu

    enum Command { case go(String), entry, memo, search, servers, news(String) }
    func run(_ command: Command) {
        if case .news = command {} else { view.window?.makeFirstResponder(view) }
        let (kind, name) = switch command {
        case .go(let name): ("go", name)
        case .entry: ("entry", "")
        case .memo: ("memo", "")
        case .search: ("search", "")
        case .servers: ("servers", "")
        case .news(let version): ("news", version)
        }
        view.callAsyncJavaScript("await window.ideoto?.run(kind, name)", arguments: ["kind": kind, "name": name], in: nil, in: .page) { _ in }
    }
    /// Asks for changes from other devices at once.
    func wake() { view.evaluateJavaScript("dispatchEvent(new Event('focus')); 0") }

    /// Sends the last edits. False if they could not be saved.
    func flush() async -> Bool {
        await withCheckedContinuation { done in
            var open = true
            let finish = { (ok: Bool) in if open { open = false; done.resume(returning: ok) } }
            view.callAsyncJavaScript("return await window.ideoto?.flush() ?? true", arguments: [:], in: nil, in: .page) { finish(((try? $0.get()) as? Bool) ?? true) }
            // A page that hangs must not keep the app open.
            DispatchQueue.main.asyncAfter(deadline: .now() + 7) { finish(false) }
        }
    }

    // MARK: Navigation

    private func openOutside(_ url: URL?) {
        if let url, ["http", "https", "mailto"].contains(url.scheme?.lowercased()) { NSWorkspace.shared.open(url) }
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        if action.shouldPerformDownload { return .download }
        guard let url = action.request.url, url.scheme != Backend.scheme, url.scheme != "about" else { return .allow }
        if action.navigationType == .linkActivated { openOutside(url) }
        return .cancel
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        (await onAsk(message.body as? [String: String] ?? [:]), nil)
    }

    // MARK: Links in new windows, dialogs and files

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        openOutside(action.request.url)
        return nil
    }
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: view.window!) { completionHandler($0 == .OK ? panel.urls : nil) }
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping @MainActor (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        let save = { (answer: NSApplication.ModalResponse) in
            guard answer == .OK, let url = panel.url else { return completionHandler(nil) }
            // The panel has already asked about replacing, but a download never writes over a file.
            if FileManager.default.fileExists(atPath: url.path) { try? FileManager.default.trashItem(at: url, resultingItemURL: nil) }
            completionHandler(url)
        }
        if let test = Self.testDownload { return completionHandler(test.appending(path: suggestedFilename)) }
        panel.beginSheetModal(for: view.window!, completionHandler: save)
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        let alert = NSAlert()
        alert.messageText = "Не удалось сохранить файл"
        alert.informativeText = error.localizedDescription
        if let window = view.window { alert.beginSheetModal(for: window) }
    }
    /// Set by the self-test, which cannot answer a panel.
    static var testDownload: URL?
}
