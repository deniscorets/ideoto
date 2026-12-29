import AppKit

/// An empty strip along the top edge that moves the window, as a title bar does.
final class DragStrip: NSView {
    weak var below: NSView?
    override func mouseDown(with event: NSEvent) {
        if event.clickCount == 2 { window?.performZoom(nil) } else { window?.performDrag(with: event) }
    }
    override func scrollWheel(with event: NSEvent) { below?.scrollWheel(with: event) }
}

@MainActor final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, NSMenuItemValidation, NSMenuDelegate {
    let servers = Servers(), updates = Updates()
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1180, height: 800), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
    let strip = DragStrip()
    let serverMenu = NSMenu(title: "Сервер")
    private(set) var page: Page?

    func applicationDidFinishLaunching(_ notification: Notification) {
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        window.minSize = NSSize(width: 860, height: 560)
        window.delegate = self
        window.center()
        window.setFrameAutosaveName("main")
        window.contentView = NSView()
        buildMenu()
        connect(servers.current)
        window.makeKeyAndOrderFront(nil)
        #if !SELFTEST
        NSApp.activate()
        #endif
        look()
        Timer.scheduledTimer(withTimeInterval: 3600, repeats: true) { _ in MainActor.assumeIsolated { Main.app.look() } }
    }

    // MARK: Updates

    private func look() {
        Task { if await updates.look(), let next = updates.next { page?.run(.news(next.version)) } }
    }
    @objc func checkUpdates() {
        Task {
            let alert = NSAlert()
            do {
                try await updates.check()
                alert.messageText = updates.next.map { "Вышла версия \($0.version)" } ?? "У вас последняя версия"
                alert.informativeText = "Сейчас установлена \(updates.version)."
                if updates.next != nil { alert.addButton(withTitle: "Обновить"); alert.addButton(withTitle: "Позже") }
            } catch { alert.messageText = error.localizedDescription }
            window.makeKeyAndOrderFront(nil)
            guard await alert.beginSheetModal(for: window) == .alertFirstButtonReturn, updates.next != nil else { return }
            do { try await update() } catch {
                let alert = NSAlert()
                alert.messageText = error.localizedDescription
                await alert.beginSheetModal(for: window)
            }
        }
    }
    /// Everything is ready before the page is asked to save and leave.
    func update() async throws {
        let app = try await updates.fetch()
        guard await leave() else { return }
        try updates.swap(app)
        page?.close()
        page = nil
        NSApp.terminate(nil)
    }

    // MARK: Servers

    /// Shows the workspace of a server, or the choice of one.
    func connect(_ server: Server?) {
        if let server { servers.use(server) }
        window.title = server.map { "Ideoto: " + $0.name } ?? "Ideoto"
        page?.close()
        let page = Page(server), root = window.contentView!
        self.page = page
        page.onAsk = { [weak self] in await self?.answer($0) ?? [:] }
        root.subviews.forEach { $0.removeFromSuperview() }
        for (v, height) in [(page.view, nil), (strip, 28.0)] {
            v.translatesAutoresizingMaskIntoConstraints = false
            root.addSubview(v)
            NSLayoutConstraint.activate([v.leadingAnchor.constraint(equalTo: root.leadingAnchor), v.trailingAnchor.constraint(equalTo: root.trailingAnchor), v.topAnchor.constraint(equalTo: root.topAnchor),
                                         height.map { v.heightAnchor.constraint(equalToConstant: $0) } ?? v.bottomAnchor.constraint(equalTo: root.bottomAnchor)])
        }
        strip.below = page.view
        window.makeFirstResponder(page.view)
    }
    /// What the page asks for. Choosing another server replaces the page itself.
    private func answer(_ message: [String: String]) async -> [String: Any] {
        var problem: String?
        let named = servers.all.first { $0.id.uuidString == message["id"] }
        switch message["do"] {
        case "add":
            do {
                let server = servers.add(try await findServer(message["address"] ?? ""))
                if await leave() { connect(server) }
            } catch { problem = error.localizedDescription }
        case "pick":
            if let named, await leave() { connect(named) }
        case "remove":
            if let named {
                servers.remove(named)
                if named == page?.server { connect(nil) }
            }
        case "check":
            do { try await updates.check() } catch { problem = error.localizedDescription }
        case "update":
            do { try await update() } catch { problem = error.localizedDescription }
        default: break
        }
        var state: [String: Any] = ["version": updates.version, "servers": servers.all.map { ["id": $0.id.uuidString, "name": $0.name] }]
        state["current"] = servers.current?.id.uuidString
        state["problem"] = problem
        state["next"] = updates.next?.version
        return state
    }

    // MARK: Saving before leaving

    /// Saves the last edits, and asks what to do if that is impossible.
    private func leave() async -> Bool {
        guard let page, let server = page.server, servers.all.contains(server), !(await page.flush()) else { return true }
        let alert = NSAlert()
        alert.messageText = "Последние изменения не сохранены"
        alert.informativeText = "Нет связи с сервером \(server.name). Если продолжить, они пропадут."
        alert.addButton(withTitle: "Остаться")
        alert.addButton(withTitle: "Продолжить").hasDestructiveAction = true
        return await alert.beginSheetModal(for: window) == .alertSecondButtonReturn
    }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard page?.server != nil else { return .terminateNow }
        Task {
            let ok = await leave()
            if !ok { window.makeKeyAndOrderFront(nil) }
            NSApp.reply(toApplicationShouldTerminate: ok)
        }
        return .terminateLater
    }
    // Closing hides the window, the page saves its edits by itself then.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if !hasVisibleWindows { window.makeKeyAndOrderFront(nil) }
        return true
    }
    func applicationDidBecomeActive(_ notification: Notification) { page?.wake(); look() }

    // MARK: Menu

    private func buildMenu() {
        let main = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem], menu: NSMenu? = nil) -> NSMenu {
            let menu = menu ?? NSMenu(title: title), top = NSMenuItem()
            items.forEach(menu.addItem)
            top.submenu = menu
            main.addItem(top)
            return menu
        }
        func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command, tag: Int = 0) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
            i.keyEquivalentModifierMask = mods
            i.tag = tag
            return i
        }
        let line = NSMenuItem.separator
        _ = add("Ideoto", [
            item("О программе Ideoto", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), item("Проверить обновления…", #selector(checkUpdates)), line(),
            item("Настройки…", #selector(goSettings), ","), line(),
            item("Скрыть Ideoto", #selector(NSApplication.hide(_:)), "h"), item("Скрыть остальные", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), item("Показать все", #selector(NSApplication.unhideAllApplications(_:))), line(),
            item("Завершить Ideoto", #selector(NSApplication.terminate(_:)), "q"),
        ])
        _ = add("Файл", [item("Новая запись", #selector(newEntry), "n"), item("Новая заметка", #selector(newMemo), "n", [.command, .shift]), line(), item("Закрыть окно", #selector(NSWindow.performClose(_:)), "w")])
        _ = add("Правка", [
            item("Отменить", Selector(("undo:")), "z"), item("Повторить", Selector(("redo:")), "z", [.command, .shift]), line(),
            item("Вырезать", #selector(NSText.cut(_:)), "x"), item("Скопировать", #selector(NSText.copy(_:)), "c"), item("Вставить", #selector(NSText.paste(_:)), "v"), item("Вставить без оформления", #selector(NSTextView.pasteAsPlainText(_:)), "v", [.command, .option, .shift]), item("Выбрать все", #selector(NSText.selectAll(_:)), "a"), line(),
            item("Найти", #selector(find), "f"),
        ])
        _ = add("Вид", Self.lists.enumerated().map { item($1, #selector(goList(_:)), "\($0 + 1)", tag: $0) } + [
            line(), item("Назад", #selector(back), "["), item("Обновить", #selector(reload), "r"), line(),
            item("Обычный размер", #selector(zoomReset), "0"), item("Крупнее", #selector(zoomIn), "+"), item("Мельче", #selector(zoomOut), "-"), line(),
            item("Во весь экран", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        serverMenu.delegate = self
        _ = add("Сервер", [], menu: serverMenu)
        menuNeedsUpdate(serverMenu)
        NSApp.windowsMenu = add("Окно", [item("Свернуть", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Увеличить", #selector(NSWindow.performZoom(_:)))])
        NSApp.mainMenu = main
    }
    static let lists = ["Обзор", "Сроки", "В работе", "Правки", "В планах", "Идеи", "Когда-нибудь", "Готово", "Заметки"]

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        for server in servers.all {
            let i = menu.addItem(withTitle: server.name, action: #selector(pickServer(_:)), keyEquivalent: "")
            i.representedObject = server.id
            i.state = server == servers.current ? .on : .off
        }
        if !servers.all.isEmpty { menu.addItem(.separator()) }
        menu.addItem(withTitle: "Серверы…", action: #selector(showServers), keyEquivalent: "s").keyEquivalentModifierMask = [.command, .shift]
    }
    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        if item.action == #selector(checkUpdates) || item.action == #selector(pickServer(_:)) || item.action == #selector(showServers) { return window.attachedSheet == nil }
        guard let page, page.server != nil else { return false }
        return item.action != #selector(back) || page.view.canGoBack
    }
    private func run(_ command: Page.Command) {
        window.makeKeyAndOrderFront(nil)
        page?.run(command)
    }
    @objc func pickServer(_ item: NSMenuItem) {
        guard let server = servers.all.first(where: { $0.id == item.representedObject as? UUID }) else { return }
        window.makeKeyAndOrderFront(nil)
        if page?.server == server { return }
        Task { if await leave() { connect(server) } }
    }
    @objc func showServers() { run(.servers) }
    @objc func newEntry() { run(.entry) }
    @objc func newMemo() { run(.memo) }
    @objc func find() { run(.search) }
    @objc func goSettings() { run(.go("Настройки")) }
    @objc func goList(_ item: NSMenuItem) { run(.go(Self.lists[item.tag])) }
    @objc func back() { page?.view.goBack() }
    @objc func reload() { Task { if let page, await page.flush() { page.load() } } }
    @objc func zoomIn() { page?.zoom(0.1) }
    @objc func zoomOut() { page?.zoom(-0.1) }
    @objc func zoomReset() { page?.zoom(nil) }
}

@main struct Main {
    @MainActor static let app = App()
    @MainActor static func main() {
        NSApplication.shared.setActivationPolicy(.regular)
        NSApp.delegate = app
        #if SELFTEST
        SelfTest.start(app)
        #endif
        NSApp.run()
    }
}
