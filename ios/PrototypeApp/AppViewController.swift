import BoppinKit
import UIKit

/// PROTOTYPE for #235, never merged. Share boppin link through the boppin app: a full-screen action that shows
/// nothing, hands the shared text to the boppin app and ends. The boppin app makes the bop, lands on its Bop
/// page and opens the share sheet there by itself (`App/PrototypeShare.swift`).
final class AppViewController: UIViewController {
    private let loaded = Date()
    private var shared: String?
    private var opened = false

    override func viewDidLoad() {
        super.viewDidLoad()
        Prototype.mark("action-loaded", at: loaded)
        view.backgroundColor = .clear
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
        openTheBoppinApp()
        if !opened, shared != nil {
            Prototype.mark("action-found-no-application")
            extensionContext?.completeRequest(returningItems: nil)
        }
    }

    private func read(_ shared: String) {
        self.shared = shared
        openTheBoppinApp()
    }

    /// As Firefox's "Open in Firefox" does: up the responder chain to UIApplication, `open`, and done at once.
    private func openTheBoppinApp() {
        guard !opened, let shared = shared, let application = theApplication(),
              let link = Prototype.openingLink(shared: shared, loaded: loaded) else { return }
        opened = true
        Prototype.mark("action-opens-app")
        application.open(link, options: [:]) { answered in
            Prototype.mark(answered ? "action-opened-app" : "action-could-not-open-app")
        }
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
