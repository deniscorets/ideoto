import Foundation
import WebKit

struct Server: Codable, Identifiable, Equatable {
    /// Also names the storage that belongs to this server.
    let id: UUID
    let url: URL

    var name: String { url.host()! + (url.port.map { ":\($0)" } ?? "") }
    var origin: String { "\(url.scheme!)://\(name)" }
}

/// The servers this Mac knows and the one in use.
@MainActor final class Servers {
    private(set) var all: [Server] { didSet { store() } }
    private(set) var current: Server? { didSet { store() } }
    private let defaults = UserDefaults.standard

    init() {
        let saved = defaults.data(forKey: "servers").flatMap { try? JSONDecoder().decode([Server].self, from: $0) } ?? []
        all = saved
        current = saved.first { $0.id.uuidString == defaults.string(forKey: "current") }
    }
    private func store() {
        defaults.set(try? JSONEncoder().encode(all), forKey: "servers")
        defaults.set(current?.id.uuidString, forKey: "current")
    }
    func use(_ server: Server) { current = server }
    func add(_ url: URL) -> Server {
        if let known = all.first(where: { $0.url == url }) { return known }
        all.append(Server(id: UUID(), url: url))
        return all.last!
    }
    /// Forgets the address and the sign-in. Nothing changes on the server.
    func remove(_ server: Server) {
        all.removeAll { $0 == server }
        if current == server { current = nil }
        Backend.forget(server.id)
        // The storage is in use until the page is gone.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { WKWebsiteDataStore.remove(forIdentifier: server.id) { _ in } }
    }
}

struct Problem: LocalizedError {
    let errorDescription: String?
    init(_ text: String) { errorDescription = text }
}

/// Finds Ideoto at the typed address. Without a scheme https is tried first, then http.
func findServer(_ typed: String) async throws -> URL {
    let text = typed.trimmingCharacters(in: .whitespacesAndNewlines)
    let bases = text.contains("://") ? [text] : ["https://" + text, "http://" + text]
    var problem = Problem("Проверьте адрес. Например: ideoto.example.com")
    for (i, base) in bases.enumerated() {
        guard let url = URL(string: base), ["http", "https"].contains(url.scheme?.lowercased()), url.host()?.isEmpty == false else { throw problem }
        do { return try await probe(url) } catch let e as Problem {
            // What https said matters more than a refusal of plain http.
            if i == 0 { problem = e }
        }
    }
    throw problem
}

private func probe(_ url: URL) async throws -> URL {
    struct Answer: Decodable { let app: String?, name: String? }
    // Servers before 0.1.9 have no /api/setup and are recognised by the description of their site.
    for path in ["/api/setup", "/manifest.webmanifest"] {
        let request = URLRequest(url: URL(string: path, relativeTo: url)!, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8)
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse, http.statusCode == 200, let answer = try? JSONDecoder().decode(Answer.self, from: data),
                  answer.app == "ideoto" || answer.name == "Ideoto",
                  // The server may have sent us on, for example from http to https.
                  let found = http.url, var parts = URLComponents(url: found, resolvingAgainstBaseURL: true) else { continue }
            (parts.path, parts.query, parts.fragment, parts.user, parts.password) = ("", nil, nil, nil, nil)
            return parts.url!
        } catch let e as URLError {
            throw Problem(explain(e))
        }
    }
    throw Problem("По этому адресу отвечает не Ideoto")
}

func explain(_ error: Error) -> String {
    switch (error as? URLError)?.code {
    case .notConnectedToInternet: "Нет подключения к сети"
    case .cannotFindHost, .dnsLookupFailed: "Такой адрес не найден"
    case .timedOut: "Сервер не отвечает"
    case .cannotConnectToHost, .networkConnectionLost: "Не удалось подключиться к серверу"
    case .serverCertificateUntrusted, .serverCertificateHasBadDate, .serverCertificateNotYetValid, .serverCertificateHasUnknownRoot: "Mac не доверяет сертификату этого сервера"
    case .secureConnectionFailed: "Не удалось установить защищённое соединение"
    case .appTransportSecurityRequiresSecureConnection: "Без https можно подключаться только к серверам в домашней сети"
    default: "Не удалось подключиться к серверу"
    }
}
