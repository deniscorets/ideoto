import Foundation
import UniformTypeIdentifiers
import WebKit

/// Serves the page: its files come from the app itself, and everything under /api from the chosen server.
/// The sign-in stays here and is never visible to the page.
@MainActor final class Backend: NSObject, WKURLSchemeHandler, URLSessionTaskDelegate {
    static let scheme = "ideoto", home = URL(string: "ideoto://app/")!
    private let server: Server?
    private let session: URLSession
    private var running: [ObjectIdentifier: Task<Void, Never>] = [:]

    init(_ server: Server?) {
        self.server = server
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 20
        config.urlCache = nil
        config.httpAdditionalHeaders = ["User-Agent": "Ideoto (Macintosh)"]
        for cookie in server.map({ Self.saved($0.id) }) ?? [] { config.httpCookieStorage?.setCookie(cookie) }
        session = URLSession(configuration: config)
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let id = ObjectIdentifier(task)
        running[id] = Task {
            do {
                let (data, response) = try await answer(task.request)
                // The page may have given up waiting; a stopped task must not be touched.
                guard running.removeValue(forKey: id) != nil else { return }
                task.didReceive(response)
                task.didReceive(data)
                task.didFinish()
            } catch {
                guard running.removeValue(forKey: id) != nil else { return }
                task.didFailWithError(error)
            }
        }
    }
    // The request to the server goes on: a save must arrive even if the page is closing.
    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) { running[ObjectIdentifier(task)] = nil }

    private func answer(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let url = request.url!
        return url.path.hasPrefix("/api/") ? try await ask(request, url) : try file(url)
    }

    // MARK: The server

    private func ask(_ request: URLRequest, _ url: URL) async throws -> (Data, HTTPURLResponse) {
        guard let server else { throw URLError(.cannotFindHost) }
        var parts = URLComponents(url: server.url, resolvingAgainstBaseURL: true)!
        parts.percentEncodedPath = url.path(percentEncoded: true)
        parts.percentEncodedQuery = url.query(percentEncoded: true)
        var out = URLRequest(url: parts.url!)
        out.httpMethod = request.httpMethod
        for name in ["Content-Type", "Accept", "If-None-Match"] { out.setValue(request.value(forHTTPHeaderField: name), forHTTPHeaderField: name) }
        out.setValue(server.origin, forHTTPHeaderField: "Origin")
        out.httpBody = request.httpBody ?? request.httpBodyStream.map(Self.read)
        let (data, response) = try await session.data(for: out, delegate: self)
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        var headers: [String: String] = [:]
        for name in ["Content-Type", "ETag", "Retry-After", "X-Retry-After"] { headers[name] = http.value(forHTTPHeaderField: name) }
        if http.value(forHTTPHeaderField: "Set-Cookie") != nil { save(server) }
        return (data, HTTPURLResponse(url: url, statusCode: http.statusCode, httpVersion: "HTTP/1.1", headerFields: headers)!)
    }
    /// Never carries the sign-in to another address.
    nonisolated func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest) async -> URLRequest? { nil }

    private static func read(_ stream: InputStream) -> Data {
        var data = Data(), buffer = [UInt8](repeating: 0, count: 65536)
        stream.open()
        defer { stream.close() }
        while case let n = stream.read(&buffer, maxLength: buffer.count), n > 0 { data.append(buffer, count: n) }
        return data
    }

    // MARK: The sign-in, one file per server that only this user can read

    private static func path(_ id: UUID) -> URL {
        let folder = URL.applicationSupportDirectory.appending(path: Bundle.main.bundleIdentifier ?? "ideoto", directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        return folder.appending(path: id.uuidString + ".plist")
    }
    private static func saved(_ id: UUID) -> [HTTPCookie] {
        guard let data = try? Data(contentsOf: path(id)), let list = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [[String: Any]] else { return [] }
        return list.compactMap { HTTPCookie(properties: Dictionary(uniqueKeysWithValues: $0.map { (HTTPCookiePropertyKey($0), $1) })) }
    }
    private func save(_ server: Server) {
        let list = (session.configuration.httpCookieStorage?.cookies ?? []).map { Dictionary(uniqueKeysWithValues: ($0.properties ?? [:]).map { ($0.rawValue, $1) }) }
        guard let data = try? PropertyListSerialization.data(fromPropertyList: list, format: .binary, options: 0) else { return }
        let path = Self.path(server.id)
        if !FileManager.default.fileExists(atPath: path.path) { FileManager.default.createFile(atPath: path.path, contents: nil, attributes: [.posixPermissions: 0o600]) }
        // Written in place, so the file keeps its access rights.
        try? data.write(to: path)
    }
    static func forget(_ id: UUID) { try? FileManager.default.removeItem(at: path(id)) }

    // MARK: Files of the page

    private func file(_ url: URL) throws -> (Data, HTTPURLResponse) {
        let root = Bundle.main.resourceURL!.appending(path: "web", directoryHint: .isDirectory).standardizedFileURL
        var path = root.appending(path: url.path).standardizedFileURL
        // Addresses like /login are the page itself.
        if path.pathExtension.isEmpty { path = root.appending(path: "index.html") }
        guard path.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: path) else { throw URLError(.fileDoesNotExist) }
        let type = path.pathExtension == "js" ? "text/javascript" : UTType(filenameExtension: path.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        var headers = ["Content-Type": type.hasPrefix("text/") ? type + "; charset=utf-8" : type]
        if type == "text/html" { headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'" }
        return (data, HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
    }
}
