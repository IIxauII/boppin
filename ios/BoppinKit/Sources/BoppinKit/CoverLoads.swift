import Foundation
import Observation

#if canImport(ImageIO)
import CoreGraphics
import ImageIO
#endif
#if canImport(UIKit)
import UIKit
#endif

@MainActor @Observable
public final class CoverLoads<Picture: Sendable> {
    public static var defaultLimit: Int { 64 }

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
    public static let maxBytes = ShareCard.maxCoverBytes
    public static let maxPixelSize = 600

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
        guard data.count <= maxBytes else { return nil }
        if let image = downsample(data, maxPixelSize: maxPixelSize) {
            return UIImage(cgImage: image)
        }
        return UIImage(data: data)
    }
    #endif
}
