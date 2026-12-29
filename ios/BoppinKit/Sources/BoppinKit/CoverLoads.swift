import Foundation
import Observation
import Synchronization

#if canImport(ImageIO)
import CoreGraphics
import ImageIO
#endif
#if canImport(UIKit)
import UIKit
#endif

@MainActor @Observable
public final class CoverLoads<Picture: Sendable> {
    private var pictures: [URL: Picture] = [:]
    @ObservationIgnored private var order: [URL] = []
    private var loading: [URL: CoverTries.Place] = [:]
    private var failed: [URL: CoverTries.Place] = [:]
    @ObservationIgnored private let limit: Int
    @ObservationIgnored private let fetch: @Sendable (URL) async throws -> Picture
    @ObservationIgnored private let sleep: ShareCard.Sleep

    public init(
        limit: Int = 64,
        fetch: @escaping @Sendable (URL) async throws -> Picture,
        sleep: @escaping ShareCard.Sleep = { try await Task.sleep(for: $0) }
    ) {
        self.limit = max(1, limit)
        self.fetch = fetch
        self.sleep = sleep
    }

    public func picture(_ url: URL) -> Picture? {
        guard let picture = pictures[url] else { return nil }
        touch(url)
        return picture
    }

    public func shows(_ url: URL?, for place: CoverTries.Place) -> CoverTries.Shows {
        guard let url else { return CoverTries.shows(place, address: false, loaded: false, failed: false) }
        return CoverTries.shows(
            place, address: true, loaded: pictures[url] != nil, failed: failed[url] != nil && loading[url] == nil)
    }

    public func load(_ url: URL, for place: CoverTries.Place) {
        guard pictures[url] == nil else { return }
        if let trying = loading[url] {
            if CoverTries.tries(place) > CoverTries.tries(trying) { loading[url] = place }
            return
        }
        if let tried = failed[url], CoverTries.tries(tried) >= CoverTries.tries(place) { return }
        loading[url] = place
        Task {
            let picture = await CoverTries.load(
                url, tries: { loading[url].map(CoverTries.tries) ?? 0 }, fetch: fetch, sleep: sleep)
            if let picture {
                store(picture, for: url)
            } else {
                failed[url] = loading[url]
            }
            loading[url] = nil
        }
    }

    public func loadAnew(_ url: URL, for place: CoverTries.Place) {
        failed[url] = nil
        load(url, for: place)
    }

    public func clear() {
        pictures.removeAll()
        order.removeAll()
        failed.removeAll()
    }

    private func touch(_ url: URL) {
        if let index = order.firstIndex(of: url) {
            order.remove(at: index)
        }
        order.append(url)
    }

    private func store(_ picture: Picture, for url: URL) {
        pictures[url] = picture
        touch(url)
        while order.count > limit {
            let oldest = order.removeFirst()
            pictures[oldest] = nil
        }
    }
}

public enum CoverImage {
    public static let maxBytes = 5 * 1024 * 1024
    public static let maxPixelSize = 600

    /// Streams with a byte cap and rejects non-HTTPS redirects so a cover cannot exhaust the Share entry's memory.
    public static func download(
        from url: URL,
        session: URLSession = .shared,
        maxBytes: Int = Self.maxBytes
    ) async throws -> Data {
        guard url.isHTTPS else { throw URLError(.badURL) }
        let delegate = CoverDownloadDelegate(maxBytes: maxBytes)
        let task = session.dataTask(with: URLRequest(url: url))
        task.delegate = delegate
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                delegate.start(task, continuation: continuation)
            }
        } onCancel: {
            delegate.cancel(task)
        }
    }

    #if canImport(ImageIO)
    public static func downsample(_ data: Data, maxPixelSize: Int = Self.maxPixelSize) -> CGImage? {
        guard data.count <= maxBytes, maxPixelSize > 0 else { return nil }
        let options: [CFString: Any] = [kCGImageSourceShouldCache: false]
        guard let source = CGImageSourceCreateWithData(data as CFData, options as CFDictionary) else { return nil }
        let thumbnailOptions: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixelSize,
        ]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, thumbnailOptions as CFDictionary)
    }
    #endif

    #if canImport(UIKit)
    public static func decode(_ data: Data, maxPixelSize: Int = Self.maxPixelSize) -> UIImage? {
        downsample(data, maxPixelSize: maxPixelSize).map(UIImage.init(cgImage:))
    }
    #endif
}

private final class CoverDownloadDelegate: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    private struct State {
        var data = Data()
        var continuation: CheckedContinuation<Data, any Error>?
        var cancelled = false
        var redirects = 0
    }

    private let maxBytes: Int
    private let maxRedirects = 5
    private let state = Mutex(State())

    init(maxBytes: Int) {
        self.maxBytes = maxBytes
    }

    func start(_ task: URLSessionDataTask, continuation: CheckedContinuation<Data, any Error>) {
        let alreadyCancelled = state.withLock { state -> Bool in
            if state.cancelled { return true }
            state.continuation = continuation
            return false
        }
        if alreadyCancelled {
            continuation.resume(throwing: CancellationError())
        } else {
            task.resume()
        }
    }

    func cancel(_ task: URLSessionDataTask) {
        let continuation = state.withLock { state -> CheckedContinuation<Data, any Error>? in
            state.cancelled = true
            defer { state.continuation = nil }
            return state.continuation
        }
        task.cancel()
        continuation?.resume(throwing: CancellationError())
    }

    private func finish(with result: Result<Data, any Error>) {
        let continuation = state.withLock { state -> CheckedContinuation<Data, any Error>? in
            defer { state.continuation = nil }
            return state.continuation
        }
        continuation?.resume(with: result)
    }

    func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest,
        completionHandler: @escaping @Sendable (URLRequest?) -> Void
    ) {
        guard let target = request.url, target.isHTTPS else {
            finish(with: .failure(URLError(.badURL)))
            task.cancel()
            completionHandler(nil)
            return
        }
        let tooMany = state.withLock { state -> Bool in
            state.redirects += 1
            return state.redirects > maxRedirects
        }
        if tooMany {
            finish(with: .failure(URLError(.httpTooManyRedirects)))
            task.cancel()
            completionHandler(nil)
            return
        }
        completionHandler(request)
    }

    func urlSession(
        _ session: URLSession,
        dataTask: URLSessionDataTask,
        didReceive response: URLResponse,
        completionHandler: @escaping @Sendable (URLSession.ResponseDisposition) -> Void
    ) {
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            finish(with: .failure(URLError(.badServerResponse)))
            completionHandler(.cancel)
            return
        }
        if response.expectedContentLength > Int64(maxBytes) {
            finish(with: .failure(URLError(.dataLengthExceedsMaximum)))
            completionHandler(.cancel)
            return
        }
        completionHandler(.allow)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        let exceeded = state.withLock { state -> Bool in
            guard state.continuation != nil else { return false }
            if state.data.count + data.count > maxBytes {
                state.data.removeAll(keepingCapacity: false)
                return true
            }
            state.data.append(data)
            return false
        }
        if exceeded {
            finish(with: .failure(URLError(.dataLengthExceedsMaximum)))
            dataTask.cancel()
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: (any Error)?) {
        if let error {
            finish(with: .failure(error))
        } else {
            let body = state.withLock { state -> Data in
                defer { state.data = Data() }
                return state.data
            }
            finish(with: .success(body))
        }
    }
}
