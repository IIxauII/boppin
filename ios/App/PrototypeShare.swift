import BoppinKit
import SwiftUI
import UIKit

/// PROTOTYPE for #235, never merged. The boppin app's side of Share boppin link through the boppin app: the
/// action's address arrives, its text is treated like a paste, and the Bop page it lands on opens the share
/// sheet by itself with the short link alone.
@MainActor enum PrototypeShare {
    /// The boppin app's Paste box, telling the run's helper when the bop was asked for and answered.
    static func pasteBox() -> PasteBox {
        let api = BoppinAPI(base: BuildSettings.main.apiBase)
        return PasteBox(
            makeBop: { text in
                // PROTOTYPE for #254, way C: the action made the bop. Handed whole, it is shown with no request;
                // handed as its share ID, it is read again.
                if text.hasPrefix(Prototype.handedBop) {
                    let handed = Data(text.dropFirst(Prototype.handedBop.count).utf8)
                    guard let answer = try? JSONDecoder().decode(BopAnswer.self, from: handed) else {
                        return .refused(.notBoppinsAnswer)
                    }
                    return .made(answer.bop, looking: answer.looking)
                }
                if text.hasPrefix(Prototype.handedID) {
                    Prototype.mark("bop-read-asked")
                    let read = await api.readBop(String(text.dropFirst(Prototype.handedID.count)))
                    Prototype.mark("bop-read-answered")
                    switch read {
                    case .success(let answer): return .made(answer.bop, looking: answer.looking)
                    case .failure(let refusal): return .refused(refusal)
                    }
                }
                await Prototype.hold(for: text)
                Prototype.mark("bop-asked")
                let outcome = await api.makeBop(from: text)
                Prototype.mark("bop-answered")
                return outcome
            },
            suggest: { words in await api.suggestions(for: words) }
        )
    }

    static func take(_ link: URL, box: PasteBox) {
        guard let opened = Prototype.opened(link) else { return }
        if let loaded = opened.loaded { Prototype.mark("action-loaded-as-told", at: loaded) }
        if let asked = opened.opened { Prototype.mark("action-opens-app-as-told", at: asked) }
        Prototype.mark("app-took-link")
        let paste: String
        if let bop = opened.bop {
            paste = Prototype.handedBop + bop
        } else if let id = opened.id {
            paste = Prototype.handedID + id
        } else {
            paste = opened.shared
        }
        Task {
            await box.pick(paste)
            // Not from the Bop page's own appearing: a Bop page already showing is swapped for the new one, and
            // may never appear again.
            // PROTOTYPE for #254: Open in boppin lands on the Bop page and opens no share sheet.
            if box.state.made != nil {
                Prototype.mark("bop-made")
            } else {
                Prototype.mark("bop-refused")
            }
        }
    }

    /// Presents over whatever is in front, trying again while the window isn't there yet or is busy with another
    /// presentation, as it can be right after a launch.
    static func openTheShareSheet(with link: URL, triesLeft: Int = 60) {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        var top = scenes.compactMap { $0.keyWindow?.rootViewController }.first
        while let presented = top?.presentedViewController { top = presented }
        guard let front = top, front.view.window != nil, !front.isBeingDismissed else {
            if triesLeft > 0 {
                Task {
                    try? await Task.sleep(for: .milliseconds(50))
                    openTheShareSheet(with: link, triesLeft: triesLeft - 1)
                }
            } else {
                Prototype.mark("app-had-nothing-to-present-on")
            }
            return
        }
        let sheet = UIActivityViewController(activityItems: [link], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = front.view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: front.view.bounds.midX, y: front.view.bounds.midY, width: 0, height: 0)
        Prototype.mark("sheet-presenting")
        front.present(sheet, animated: true) {
            Prototype.mark("sheet-shown")
        }
        Task {
            try? await Task.sleep(for: .milliseconds(150))
            if front.presentedViewController !== sheet, triesLeft > 0 {
                Prototype.mark("sheet-not-presented-trying-again")
                openTheShareSheet(with: link, triesLeft: triesLeft - 1)
            }
        }
    }
}
