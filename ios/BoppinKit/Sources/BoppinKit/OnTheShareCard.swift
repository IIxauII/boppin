import Foundation

/// What the Share card shows a wait and its end of.
@MainActor
public protocol OnTheShareCard: AnyObject {
    var refusal: Refusal? { get }
    /// For screen readers: the card shows none of the wait's words.
    var told: [PasteBox.Told] { get }
}

extension OnTheShareCard {
    public var canTryAgain: Bool {
        refusal?.canRetry ?? false
    }

    public func words(locale: Locale = .current) -> String? {
        refusal.flatMap { $0.isNoAnswer ? nil : ShareCard.says($0, locale: locale) }
    }
}
