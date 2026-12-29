import AppKit
import CryptoKit

/// New versions of the app from the releases on GitHub.
@MainActor final class Updates {
    struct Release { let version: String, zip: URL, digest: String }
    private struct Feed: Decodable {
        struct Asset: Decodable { let name: String, digest: String?, browser_download_url: URL }
        let tag_name: String, assets: [Asset]
    }
    let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
    private(set) var next: Release?
    private var checked = Date.distantPast
    private let feed = (Bundle.main.object(forInfoDictionaryKey: "IdeotoReleases") as? String).flatMap(URL.init(string:))
    private let session = URLSession(configuration: .ephemeral)

    /// Looks for a newer version. Without an address of releases there is nothing to look at.
    func check() async throws {
        guard let feed else { return }
        checked = .now
        var request = URLRequest(url: feed, timeoutInterval: 20)
        request.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        guard let (data, answer) = try? await session.data(for: request) else { throw Problem("Нет связи с GitHub") }
        guard (answer as? HTTPURLResponse)?.statusCode == 200, let found = try? JSONDecoder().decode(Feed.self, from: data) else { throw Problem("GitHub не отдал список версий, попробуйте позже") }
        let version = found.tag_name.trimmingCharacters(in: CharacterSet(charactersIn: "v"))
        guard version.compare(self.version, options: .numeric) == .orderedDescending, let zip = found.assets.first(where: { $0.name == "Ideoto.zip" }), let digest = zip.digest else { return next = nil }
        next = Release(version: version, zip: zip.browser_download_url, digest: digest)
    }
    /// The same a few times a day, without a word if it fails. True if there is something new.
    func look() async -> Bool {
        guard checked.timeIntervalSinceNow < -6 * 3600 else { return false }
        let before = next?.version
        try? await check()
        return next != nil && next?.version != before
    }

    /// Downloads the new version and checks that it is whole and is this same app.
    func fetch() async throws -> URL {
        guard let next else { throw Problem("Новой версии нет") }
        guard let folder = try? FileManager.default.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: Bundle.main.bundleURL, create: true) else { throw Self.blocked }
        guard let (file, answer) = try? await session.download(from: next.zip), (answer as? HTTPURLResponse)?.statusCode == 200, let data = try? Data(contentsOf: file) else { throw Problem("Не удалось скачать новую версию") }
        guard "sha256:" + SHA256.hash(data: data).map({ String(format: "%02x", $0) }).joined() == next.digest else { throw Problem("Новая версия скачалась с ошибкой, попробуйте ещё раз") }
        let app = folder.appending(path: "Ideoto.app")
        guard await run("/usr/bin/ditto", "-x", "-k", file.path, folder.path), await run("/usr/bin/codesign", "--verify", "--strict", "--deep", app.path),
              let info = NSDictionary(contentsOf: app.appending(path: "Contents/Info.plist")), info["CFBundleIdentifier"] as? String == Bundle.main.bundleIdentifier, info["CFBundleShortVersionString"] as? String == next.version
        else { throw Problem("Новая версия повреждена, обновление отменено") }
        return app
    }
    /// Puts the new version in place of this one. It opens as soon as this one quits.
    func swap(_ app: URL) throws {
        let here = Bundle.main.bundleURL
        do { _ = try FileManager.default.replaceItemAt(here, withItemAt: app) } catch { throw Self.blocked }
        let opener = Process()
        opener.executableURL = URL(filePath: "/bin/sh")
        // For a moment after it quits the system still takes the old one for running and refuses to open the new one, so once is not enough.
        opener.arguments = ["-c", "while kill -0 \"$1\" 2>/dev/null; do sleep 0.1; done; for i in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5; open \"$2\" && exit; done", "sh", String(getpid()), here.path]
        try? opener.run()
    }
    private static let blocked = Problem("Не удалось заменить приложение. Перенесите Ideoto в «Программы» и попробуйте ещё раз")

    private func run(_ tool: String, _ arguments: String...) async -> Bool {
        await withCheckedContinuation { done in
            let p = Process()
            p.executableURL = URL(filePath: tool)
            p.arguments = arguments
            p.standardError = FileHandle.nullDevice
            p.terminationHandler = { done.resume(returning: $0.terminationStatus == 0) }
            do { try p.run() } catch { p.terminationHandler = nil; done.resume(returning: false) }
        }
    }
}
