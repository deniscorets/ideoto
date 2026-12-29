// Updates the app from a feed of its own. Built in only with FLAGS="-D SELFTEST" EXTRA=test/UpdateTest.swift.
import AppKit

@MainActor enum SelfTest {
    static func start(_ app: App) {
        let log = Bundle.main.object(forInfoDictionaryKey: "IdeotoReleases") as! String
        func say(_ text: String) async { var r = URLRequest(url: URL(string: log)!.deletingLastPathComponent().appending(path: "say/" + text)); r.timeoutInterval = 3; _ = try? await URLSession.shared.data(for: r) }
        Task {
            for _ in 0..<3 {
                do {
                    try await app.updates.check()
                    await say(app.updates.version + " sees " + (app.updates.next?.version ?? "nothing"))
                    try await app.update()
                } catch { await say(error.localizedDescription) }
            }
        }
    }
}
