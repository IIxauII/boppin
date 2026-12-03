import BoppinKit
import SwiftUI

/// The first screen, as boppin.de's landing page: the wordmark, then the Paste box. A paste lands the Maker on
/// the bop's Bop page, never Auto-opened.
struct PasteScreen: View {
    @Bindable var box: PasteBox

    var body: some View {
        NavigationStack {
            VStack(spacing: 32) {
                Image("Wordmark")
                    .resizable()
                    .scaledToFit()
                    .frame(maxWidth: 220)
                    .foregroundStyle(.primary)
                    .accessibilityLabel(Boppin.name)
                    .accessibilityAddTraits(.isHeader)
                VStack(spacing: 16) {
                    PasteField(box: box)
                    if case .refused(let refusal) = box.state {
                        RefusalNote(refusal: refusal, canTryAgain: box.canTryAgain) {
                            Task { await box.tryAgain() }
                        }
                    }
                }
            }
            .padding(20)
            .frame(maxWidth: 600)
            .navigationDestination(isPresented: makerLanded) {
                if case .made(let bop) = box.state {
                    BopPage(bop: bop, maker: true)
                }
            }
        }
    }

    private var makerLanded: Binding<Bool> {
        Binding(
            get: { if case .made = box.state { true } else { false } },
            set: { if !$0 { box.leftBopPage() } }
        )
    }
}

/// boppin.de's `.field`: the box, with "bopping" in it while a paste converts.
private struct PasteField: View {
    @Bindable var box: PasteBox

    var body: some View {
        HStack(spacing: 8) {
            TextField(String(localized: Texts.pasteBoxPlaceholder), text: $box.text)
                .font(.system(size: 17))
                .frame(minHeight: 52)
                .padding(.leading, 14)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .submitLabel(.go)
                .onSubmit { Task { await box.submit() } }
                .onChange(of: box.text) { old, new in
                    Task { await box.changed(from: old, to: new) }
                }
            if box.state == .bopping {
                Text(Texts.pasteBoxBopping)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(.secondary)
                    .padding(.trailing, 14)
                    .accessibilityAddTraits(.updatesFrequently)
            }
        }
        .padding(6)
        .background(RoundedRectangle(cornerRadius: 16).fill(Color.primary.opacity(0.04)))
        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Color.primary.opacity(0.12)))
    }
}

/// boppin.de's `.error` under the box, with Try again only where trying again can help.
private struct RefusalNote: View {
    let refusal: Refusal
    let canTryAgain: Bool
    let tryAgain: () -> Void

    var body: some View {
        let said = Texts.says(refusal)
        VStack(spacing: 12) {
            Text(said)
                .font(.system(size: 15))
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
            if canTryAgain {
                Button(action: tryAgain) {
                    Text(Texts.tryAgain)
                        .font(.system(size: 15, weight: .medium))
                        .padding(.horizontal, 20)
                        .frame(minHeight: 48)
                        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.primary.opacity(0.28)))
                }
                .foregroundStyle(.primary)
            }
        }
        .padding(.vertical, 12)
        .padding(.horizontal, 16)
        .frame(maxWidth: .infinity)
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.primary))
        .onAppear { AccessibilityNotification.Announcement(said).post() }
    }
}
