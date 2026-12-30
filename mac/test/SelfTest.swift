// Walks through the app by itself. Built in only with FLAGS="-D SELFTEST" EXTRA=test/SelfTest.swift.
import AppKit
import WebKit

@MainActor enum SelfTest {
    static let env = ProcessInfo.processInfo.environment, out = URL(filePath: env["OUT_DIR"]!)
    static var app: App!, step = "start", awake: NSObjectProtocol?, shown: WKWebView?
    static func start(_ app: App) {
        self.app = app
        Page.testDownload = out
        // Nothing is seen of the test and it does not take the keyboard from the person at this Mac.
        NSApplication.shared.setActivationPolicy(.accessory)
        app.window.alphaValue = 0
        app.window.ignoresMouseEvents = true
        // The system slows down apps without a window in sight.
        awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .latencyCritical], reason: "test")
        // A person at this Mac can touch the window while the test runs; that is worth knowing.
        NSEvent.addLocalMonitorForEvents(matching: [.keyDown, .leftMouseDown, .rightMouseDown]) { print("TOUCHED at \(step)"); return $0 }
        Task {
            try? await Task.sleep(for: .seconds(1))
            do { try await run(); print("APP DONE") } catch { print("STOPPED at \(step): \(error)")
                print((try? await js("let e = ''; try { await import(document.querySelector('script[src]').src) } catch (x) { e = String(x) } return [location.href, document.documentElement.outerHTML.slice(0, 900), e, (await fetch('/api/setup').then((r) => r.text(), String))].join('\\n')")) ?? "no answer")
                try? await shot("err") }
            exit(0)
        }
        Task { try? await Task.sleep(for: .seconds(75)); print("TIMEOUT at \(step)"); exit(1) }
    }
    static func ok(_ name: String, _ v: Bool) { print(v ? "ok  " : "FAIL", name) }
    static func pause(_ s: Double) async throws { try await Task.sleep(for: .seconds(s)) }
    static func js(_ code: String) async throws -> Any? {
        // A page in an invisible window would stop looking for news.
        let view = app.page!.view
        if view !== shown {
            shown = view
            view.setValue(false, forKey: "windowOcclusionDetectionEnabled")
            // Noticed when the window comes up again.
            app.window.orderOut(nil)
            app.window.orderFrontRegardless()
        }
        return try await app.page!.view.callAsyncJavaScript(code, arguments: [:], in: nil, contentWorld: .page)
    }
    /// Waits until the expression becomes true.
    static func until(_ what: String, _ seconds: Double = 8) async throws {
        for _ in 0..<Int(seconds * 10) {
            if (try? await js("return !!(\(what))")) as? Bool == true { return }
            try await pause(0.1)
        }
        throw Problem("not reached: " + what)
    }
    static func fill(_ selector: String, _ text: String) async throws {
        _ = try await js("const e = document.querySelector(`\(selector)`); e.focus(); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, `\(text)`); e.dispatchEvent(new Event('input', { bubbles: true }));")
    }
    static func click(_ name: String) async throws {
        try await until("[...document.querySelectorAll('button')].some((b) => (b.getAttribute('aria-label') ?? b.innerText).trim().startsWith(`\(name)`))")
        _ = try await js("[...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.innerText).trim().startsWith(`\(name)`)).click()")
    }
    static func shot(_ name: String) async throws {
        try await pause(0.6)
        let image = try await app.page!.view.takeSnapshot(configuration: nil)
        try NSBitmapImageRep(data: image.tiffRepresentation!)!.representation(using: .png, properties: [:])!.write(to: out.appending(path: "a-\(name).png"))
    }
    static func menu(_ title: String) -> Bool {
        for top in NSApp.mainMenu!.items { if let i = top.submenu!.items.firstIndex(where: { $0.title == title }) { top.submenu!.update(); top.submenu!.performActionForItem(at: i); return true } }
        return false
    }

    /// Another device: talks to the same server on its own.
    struct Other {
        let base: String, session = URLSession(configuration: .ephemeral)
        func send(_ path: String, _ body: Any? = nil) async throws -> (Any?, Int) {
            var r = URLRequest(url: URL(string: base + path)!)
            if let body { r.httpMethod = "POST"; r.httpBody = try JSONSerialization.data(withJSONObject: body); r.setValue("application/json", forHTTPHeaderField: "Content-Type"); r.setValue(base, forHTTPHeaderField: "Origin") }
            let (d, a) = try await session.data(for: r)
            return (try? JSONSerialization.jsonObject(with: d), (a as! HTTPURLResponse).statusCode)
        }
        func entries() async throws -> [[String: Any]] { ((try await send("/api/data").0 as? [String: Any])?["entries"] as? [[String: Any]]) ?? [] }
    }
    static func problem(_ address: String) async -> String { do { return "found " + (try await findServer(address)).absoluteString } catch { return error.localizedDescription } }

    static func run() async throws {
        let live = env["LIVE"]!, old = env["OLD"].flatMap { $0.isEmpty ? nil : $0 }
        step = "addresses"
        try await until("document.querySelector('#address')"); ok("first start asks for a server", true)
        try await shot("servers")
        for (a, want) in [("no-such-host.invalid", "Такой адрес не найден"), (env["ALIEN"]!, "По этому адресу отвечает не Ideoto"), ("localhost:9", "Не удалось подключиться к серверу"), ("  \(live)/login ", "found http://" + live)] { let got = await problem(a); ok("address \(a): \(got)", got == want) }

        step = "first account"
        try await fill("#address", "localhost:9"); try await click("Подключить"); try await until("document.body.innerText.includes('Не удалось подключиться к серверу')"); ok("a wrong address is explained", true)
        try await fill("#address", live); try await click("Подключить"); try await until("document.querySelector('#name')")
        ok("secure page, random ids work", try await js("return isSecureContext && crypto.randomUUID().length === 36") as? Bool == true)
        try await fill("#name", "Денис"); try await fill("#username", "tester"); try await fill("#password", "password-one")
        try await click("Создать аккаунт"); try await until("document.querySelector('[role=navigation]')")
        ok("signed in", true)
        let other = Other(base: "http://" + live)
        _ = try await other.send("/api/auth/sign-in/username", ["username": "tester", "password": "password-one"])
        let pid = UUID().uuidString.lowercased()
        func entry(_ id: String, _ title: String, _ text: String, _ status: String = "doing") -> [String: Any] { ["op": "entry", "value": ["id": id, "projectId": pid, "status": status, "section": "", "title": title, "text": text, "tags": ["ui"]] as [String: Any]] }

        step = "from another device"
        ok("the page takes itself for visible", try await js("return document.visibilityState") as? String == "visible")
        let id = UUID().uuidString.lowercased()
        _ = try await other.send("/api/data", [["op": "project", "value": ["id": pid, "name": "Радар", "about": "", "icon": "rocket", "color": "teal"]], entry(id, "Сеть", "первая")])
        let t = Date(); try await until("document.body.innerText.includes('Радар') && document.body.innerText.includes('Сеть')")
        ok(String(format: "news arrive by themselves in %.1f s", -t.timeIntervalSinceNow), true)
        try await click("Сеть"); try await until("document.querySelector('[aria-label=Описание]')")
        _ = try await other.send("/api/data", [entry(id, "Сеть", "вторая")])
        try await until("document.querySelector('[aria-label=Описание]').value === 'вторая'")
        ok("also into an open card", true)
        try await shot("card")

        step = "to another device"
        ok("menu: new record", menu("Новая запись")); try await until("document.querySelector('[aria-label=Название]')?.value === ''")
        try await pause(6)
        ok("an untitled record outlives syncing", try await js("return document.querySelector('[aria-label=Название]')?.value === ''") as? Bool == true)
        try await fill("[aria-label=Название]", "С Mac")
        ok("last edit is saved before leaving", await app.page!.flush())
        ok("other device has it", try await other.entries().contains { $0["title"] as? String == "С Mac" })

        step = "notes"
        ok("menu: new note", menu("Новая заметка")); try await until("document.querySelector('.cm-content') && document.querySelector('[role=toolbar] [aria-label=\"Полужирный\"]')")
        let bold = "document.querySelector('[role=toolbar] [aria-label=\"Полужирный\"]').click()", text = "document.querySelector('.cm-content').innerText.trim()"
        _ = try await js(bold); try await until("\(text) === '****'"); _ = try await js(bold); try await until("!\(text).includes('*')")
        ok("panel of a note, clear of the title bar", try await js("return getComputedStyle(document.querySelector('.memo-bar')).paddingTop") as? String == "30px")
        _ = try await js("const d = new DataTransfer(); d.setData('text/plain', '# План\\n```ts\\nconst a = 1;\\n```'); const e = document.querySelector('.cm-content'); e.focus(); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));")
        try await until("document.querySelector('.cm-code .hl-keyword')")
        try await click("Просмотр"); try await until("document.querySelector('.memo-view pre .hl-keyword')")
        ok("editor, colours and reading view", true)
        ok("own fonts", try await js("await document.fonts.ready; return ['Onest', 'JetBrains'].every((n) => [...document.fonts].some((f) => f.family.includes(n) && f.status === 'loaded'))") as? Bool == true)
        try await shot("note")

        step = "copying"
        ok("menu: planned", menu("В работе")); try await until("document.querySelector('[aria-label=\"Выбрать несколько\"]')")
        let board = NSPasteboard.general
        // Whatever the person had copied, pictures and files too, is put back.
        let before = (board.pasteboardItems ?? []).map { item in
            let copy = NSPasteboardItem()
            for type in item.types { if let data = item.data(forType: type) { copy.setData(data, forType: type) } }
            return copy
        }
        try await click("Выбрать несколько"); try await click("Все"); try await click("Копировать"); try await until("document.body.innerText.includes('Скопировано')")
        ok("chosen records are copied as a list", board.string(forType: .string)?.contains("- Сеть") == true)
        board.clearContents(); board.writeObjects(before)

        step = "picture in a record"
        ok("picture pasted into a record", try await js("""
          const rest = (n) => new Promise((k) => setTimeout(k, n));
          document.querySelector('main li[data-pick] button[aria-keyshortcuts]').click(); await rest(700);
          const c = document.createElement('canvas'); c.width = 640; c.height = 400; c.getContext('2d').fillRect(0, 0, 640, 400);
          const t = new DataTransfer(); t.items.add(new File([await new Promise((k) => c.toBlob(k, 'image/png'))], 'a.png', { type: 'image/png' }));
          document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: t, bubbles: true, cancelable: true }));
          for (let i = 0; i < 50; i++) { await rest(100); const i = document.querySelector('[aria-label="Открыть изображение 1"] img'); if (i?.naturalWidth) return i.naturalWidth === 640; }
          return 'no picture';
        """) as? Bool == true)
        try await js("dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))")

        step = "own colour"
        try await click("Радар"); try await click("Оформление"); try await until("document.querySelector('[aria-label=\"Свой цвет\"]')"); try await click("Свой цвет"); try await until("document.querySelector('[aria-label=\"Код цвета\"]')")
        try await fill("[aria-label=\"Код цвета\"]", "#c2410c"); try await click("Docker"); try await shot("look")
        ok("saved before leaving", await app.page!.flush())
        let looks = (try await other.send("/api/data").0 as? [String: Any])?["projects"] as? [[String: Any]]
        ok("own colour and a new icon reach the other device", looks?.first?["color"] as? String == "#c2410c" && looks?.first?["icon"] as? String == "docker")
        ok("and are shown", try await js("return getComputedStyle(document.querySelector('[role=slider][aria-label=\"Насыщенность и яркость\"] span')).backgroundColor") as? String == "rgb(194, 65, 12)")

        step = "due dates"
        ok("menu: in progress", menu("В работе")); try await click("Сеть"); _ = try await js("document.querySelector('[data-card] button[aria-label=\"Срок\"]').click()"); try await click("Завтра"); ok("date saved", await app.page!.flush())
        ok("date reaches the other device", try await other.entries().contains { $0["title"] as? String == "Сеть" && $0["due"] is String })
        ok("menu: dates", menu("Сроки")); try await until("document.querySelector('main h2')?.innerText.includes('Сроки') && document.querySelector('main').innerText.includes('завтра')"); try await shot("due")

        step = "files"
        ok("picture goes up and comes back", try await js("""
          const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').fillRect(0, 0, 64, 64);
          const r = await fetch('/api/files', { method: 'POST', body: await new Promise((k) => c.toBlob(k, 'image/jpeg')) });
          if (!r.ok) return 'status ' + r.status;
          const i = new Image(); i.src = (await r.json()).url; await i.decode(); return i.naturalWidth === 64;
        """) as? Bool == true)
        try await until("[...document.querySelectorAll('[data-sonner-toast]')].some((t) => t.innerText.includes('Вышла версия 9.9.9'))"); ok("news of a new version", true)
        ok("menu: settings", menu("Настройки…")); try await until("document.querySelector('section[aria-label=Приложение]')?.innerText.includes('Вышла версия 9.9.9')"); ok("new version in the settings", true); try await click("Экспорт"); try await pause(1.5)
        let files = try FileManager.default.contentsOfDirectory(at: out, includingPropertiesForKeys: nil).filter { $0.lastPathComponent.hasPrefix("ideoto-2") && $0.pathExtension == "json" }
        ok("export is saved as a file", files.count == 1 && (try? JSONSerialization.jsonObject(with: Data(contentsOf: files[0]))) != nil)
        try await shot("settings")

        step = "restart"
        app.connect(app.servers.current!); try await until("document.querySelector('[role=navigation]')")
        ok("stays signed in", true)
        let kept = URL.applicationSupportDirectory.appending(path: "\(Bundle.main.bundleIdentifier!)/\(app.servers.current!.id.uuidString).plist")
        ok("sign-in is readable only by this user", (try FileManager.default.attributesOfItem(atPath: kept.path)[.posixPermissions] as? Int) == 0o600)
        ok("the page cannot see the sign-in", try await js("return document.cookie === ''") as? Bool == true)

        if let old {
            step = "old server"
            ok("menu: settings", menu("Настройки…")); try await until("document.querySelector('section[aria-label=Сервер]')"); _ = try await js("document.querySelector('section[aria-label=Сервер] button').click()"); try await until("document.querySelector('#address')")
            try await click("Отмена"); try await until("!document.querySelector('#address')"); ok("cancel returns to the same place", try await js("return !!document.querySelector('section[aria-label=Сервер]') && !document.querySelector('#root').inert") as? Bool == true)
            ok("menu: servers", menu("Серверы…")); try await until("document.querySelector('#address')")
            try await fill("#address", old); try await click("Подключить"); try await until("document.querySelector('#username')"); try await shot("login")
            ok("another server has its own sign-in", app.servers.all.count == 2)
            try await fill("#username", "checker"); try await fill("#password", "check-pass-1"); try await click("Войти")
            try await until("document.querySelector('[role=navigation]')")
            ok("works with a 0.1.8 server", true)
            ok("menu: servers again", menu("Серверы…")); try await until("document.querySelectorAll('ul[aria-label=Серверы] li').length === 2"); try await shot("list"); NSApp.appearance = NSAppearance(named: .darkAqua); try await shot("dark"); NSApp.appearance = nil
            try await click("\(live)"); for _ in 0..<50 where app.page?.server?.name != live { try await pause(0.1) }; try await until("document.body.innerText.includes('Радар')"); ok("back to the first server, still signed in", true)
            ok("menu: servers", menu("Серверы…")); try await click("Убрать: \(old)"); try await until("document.querySelector('[role=alertdialog]')"); _ = try await js("[...document.querySelectorAll('[role=alertdialog] button')].at(-1).click()")
            try await until("document.querySelectorAll('ul[aria-label=Серверы] li').length === 1"); ok("a server can be removed", app.servers.all.count == 1); try await click("Отмена")
        }

        step = "lost connection"
        try await click("Сеть"); try await until("document.querySelector('[aria-label=Описание]')")
        FileManager.default.createFile(atPath: out.appending(path: "stop-server").path, contents: nil); try await pause(2)
        try await fill("[aria-label=Описание]", "без связи")
        ok("unsaved edits are noticed", await app.page!.flush() == false)
        FileManager.default.createFile(atPath: out.appending(path: "start-server").path, contents: nil)
        for _ in 0..<100 { if (try? await other.entries())?.contains(where: { $0["text"] as? String == "без связи" }) == true { break }; try await pause(0.2) }
        ok("and are sent when the connection is back", try await other.entries().contains { $0["text"] as? String == "без связи" })
        app.connect(app.servers.add(URL(string: "http://localhost:9")!)); try await until("document.body.innerText.includes('Сервер не отвечает')"); ok("a dead server is explained", true); try await shot("trouble")
    }
}
