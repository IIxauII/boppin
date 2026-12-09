import BoppinKit
import SwiftUI
import UIKit

/// PROTOTYPE for #254, never merged. Open in boppin: a full-screen, see-through action that hands the shared
/// text to the boppin app, which treats it like a paste. The shared address says which way a run goes:
/// `way=nothing` shows nothing and ends whatever the open call answers, `way=card` shows a card saying boppin
/// is opening, `way=late` shows nothing unless the open call says it failed; `open=nowhere` opens an address
/// no app takes, so the call fails. `way=bopwhole` and `way=boplink` are way C: the card makes the bop in the
/// music app, then the boppin app is opened with the whole answer, or with the bop's share ID alone to read again.
final class AppViewController: UIViewController {
    private let loaded = Date()
    private let stage = OpeningStage()
    private var shared: String?
    private var waiting = false
    private var asked = 0
    private var appeared = false
    /// Way C: what the made bop adds to the address the boppin app is opened with; nil until the bop is made.
    private var handing: [URLQueryItem]?

    override func viewDidLoad() {
        super.viewDidLoad()
        Prototype.mark("action-loaded", at: loaded)
        view.backgroundColor = .clear
        view.isOpaque = false

        let card = UIHostingController(rootView: OpeningCard(
            stage: stage,
            tryAgain: { [weak self] in self?.tryAgain() },
            close: { [weak self] in self?.close() }
        ))
        addChild(card)
        card.view.backgroundColor = .clear
        card.view.isOpaque = false
        card.view.frame = view.bounds
        card.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(card.view)
        card.didMove(toParent: self)

        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        SharedText.read(items) { shared in
            Task { @MainActor in self.read(shared) }
        }
    }

    // The way to UIApplication leads through the window, which the view is in from here on.
    override func viewIsAppearing(_ animated: Bool) {
        super.viewIsAppearing(animated)
        openTheBoppinApp()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        Prototype.mark("action-appeared")
        appeared = true
        openTheBoppinApp()
        foundNoApplication()
    }

    private func foundNoApplication() {
        guard appeared, asked == 0, shared != nil, !makesBopFirst || handing != nil else { return }
        Prototype.mark("action-found-no-application")
        answered(false)
    }

    private var makesBopFirst: Bool {
        way == "bopwhole" || way == "boplink"
    }

    private var way: String {
        guard let shared, let found = shared.range(of: "way=[a-z]+", options: .regularExpression) else { return "nothing" }
        return String(shared[found].dropFirst(4))
    }

    private func read(_ shared: String) {
        self.shared = shared
        if way == "card" {
            stage.face = .opening
            Prototype.mark("card-says-opening")
        }
        if makesBopFirst {
            stage.face = .bopping
            Prototype.mark("card-says-bopping")
            Task { await self.makeTheBop(from: shared) }
            return
        }
        openTheBoppinApp()
    }

    /// Way C. The request is the boppin app's own (`BoppinAPI.makeBop`), written out to keep the answer's bytes.
    private func makeTheBop(from shared: String) async {
        await Prototype.hold(for: shared)
        Prototype.mark("bop-asked")
        var request = URLRequest(url: BuildSettings.main.apiBase.appending(path: "api/v1/bops"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(Boppin.userAgent, forHTTPHeaderField: "User-Agent")
        request.httpBody = try? JSONEncoder().encode(["text": shared])
        var answer: BopAnswer?
        var bytes = Data()
        if let (data, _) = try? await URLSession.shared.data(for: request) {
            bytes = data
            answer = try? JSONDecoder().decode(BopAnswer.self, from: data)
        }
        Prototype.mark("bop-answered")
        guard let answer else {
            stage.face = .noBop
            Prototype.mark("card-says-no-bop")
            return
        }
        if way == "bopwhole" {
            handing = [URLQueryItem(name: "bop", value: String(decoding: bytes, as: UTF8.self))]
        } else {
            handing = [URLQueryItem(name: "id", value: answer.bop.id)]
        }
        openTheBoppinApp()
        foundNoApplication()
    }

    /// As Firefox's "Open in Firefox" does: up the responder chain to UIApplication, and `open`.
    private func openTheBoppinApp(again: Bool = false) {
        guard again || asked == 0, let shared, let application = theApplication() else { return }
        if makesBopFirst, handing == nil { return }
        let scheme = shared.contains("open=nowhere") ? "boppin-nowhere" : Prototype.scheme
        guard let link = Prototype.openingLink(shared: shared, loaded: loaded, scheme: scheme, handing: handing ?? []) else { return }
        asked += 1
        waiting = true
        let ask = asked
        Prototype.mark("action-opens-app")
        // By the selector's name: Xcode 27.2 refuses to build an extension without APPLICATION_EXTENSION_API_ONLY,
        // and with it `open` is unavailable to Swift.
        let selector = NSSelectorFromString("openURL:options:completionHandler:")
        guard application.responds(to: selector), let method = application.method(for: selector) else {
            Prototype.mark("action-found-no-open")
            answered(false)
            return
        }
        typealias Answered = @convention(block) @Sendable (Bool) -> Void
        typealias Open = @convention(c) (AnyObject, Selector, NSURL, NSDictionary, Answered?) -> Void
        let heard: Answered = { opened in
            Prototype.mark(opened ? "action-opened-app" : "action-could-not-open-app")
            Task { @MainActor in self.answered(opened) }
        }
        unsafeBitCast(method, to: Open.self)(application, selector, link as NSURL, NSDictionary(), heard)
        if shared.contains("end=atonce") {
            // As the throwaway build for #235 did, and Firefox does: ended without waiting for the answer.
            waiting = false
            extensionContext?.completeRequest(returningItems: nil)
            return
        }
        Task {
            try? await Task.sleep(for: .seconds(5))
            if self.waiting, self.asked == ask {
                Prototype.mark("action-heard-nothing")
                self.answered(false)
            }
        }
    }

    private func answered(_ opened: Bool) {
        guard waiting || asked == 0 else { return }
        waiting = false
        if opened {
            extensionContext?.completeRequest(returningItems: nil)
        } else if way == "nothing" {
            Prototype.mark("action-ends-saying-nothing")
            extensionContext?.completeRequest(returningItems: nil)
        } else {
            stage.face = .couldNotOpen
            Prototype.mark("card-says-could-not-open")
        }
    }

    private func tryAgain() {
        Prototype.mark("try-again")
        openTheBoppinApp(again: true)
    }

    private func close() {
        Prototype.mark("close")
        extensionContext?.completeRequest(returningItems: nil)
    }

    private func theApplication() -> UIApplication? {
        var responder: UIResponder? = self
        while let current = responder {
            if let application = current as? UIApplication { return application }
            responder = current.next
        }
        return nil
    }
}

@MainActor @Observable
final class OpeningStage {
    enum Face {
        case nothing
        case opening
        case bopping
        case couldNotOpen
        case noBop
    }

    var face = Face.nothing
}

/// A rough stand-in for the Share card: its place, size and a quarter black behind it, not its exact drawing.
struct OpeningCard: View {
    let stage: OpeningStage
    let tryAgain: () -> Void
    let close: () -> Void

    var body: some View {
        ZStack(alignment: .bottom) {
            if stage.face != .nothing {
                Color.black.opacity(0.25)
                    .ignoresSafeArea()
                    .transition(.opacity)
                card
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 38))
                    .padding(10)
                    .transition(.move(edge: .bottom))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
        .ignoresSafeArea(edges: .bottom)
        .animation(.easeOut(duration: 0.2), value: stage.face)
    }

    @ViewBuilder private var card: some View {
        if stage.face == .opening || stage.face == .bopping {
            HStack(spacing: 16) {
                TurningRecord(playing: true)
                    .frame(width: 56, height: 56)
                Text(stage.face == .bopping ? "bopping" : "Opening boppin")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Color(white: 0.43))
                Spacer()
            }
            .padding(20)
        } else {
            VStack(alignment: .leading, spacing: 20) {
                Text(stage.face == .noBop ? "No bop for this." : "boppin didn't open. Open the boppin app and paste the link there.")
                    .font(.system(size: 17))
                    .foregroundStyle(Color.black)
                    .frame(maxWidth: .infinity, alignment: .leading)
                HStack(spacing: 10) {
                    if stage.face != .noBop {
                        Button(action: tryAgain) {
                            Text("Try again")
                                .font(.system(size: 15, weight: .medium))
                                .foregroundStyle(Color.white)
                                .frame(maxWidth: .infinity, minHeight: 48)
                                .background(Color.black, in: RoundedRectangle(cornerRadius: 12))
                        }
                        .accessibilityIdentifier("card-try-again")
                    }
                    Button(action: close) {
                        Text("Close")
                            .font(.system(size: 15, weight: .medium))
                            .foregroundStyle(Color.black)
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.black.opacity(0.28)))
                    }
                    .accessibilityIdentifier("card-close")
                }
            }
            .padding(22)
        }
    }
}
