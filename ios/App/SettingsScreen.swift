import BoppinKit
import SwiftUI

/// Where boppin links open, and everything else in one place. Links out open in the browser, never in an in-app
/// browser, which would cost the boppin app its 4+ rating.
struct SettingsScreen: View {
    @Environment(SavedMusicApp.self) private var saved
    @State private var listed: Result<MusicApps, Refusal>?

    var body: some View {
        List {
            Section {
                NavigationLink {
                    MusicAppPicker(listed: listed, tryAgain: load)
                } label: {
                    HStack {
                        Text(Texts.changeMenuLabel)
                        Spacer()
                        savedName.foregroundStyle(.muted)
                    }
                    .scaledFont(size: 17, relativeTo: .body)
                }
            }
            Section {
                LinkOut(destination: BuildSettings.boppinDe.appending(path: "privacy"), label: Texts.privacyLink)
                LinkOut(destination: Boppin.sourceCode, label: Texts.sourceCode)
                HStack {
                    Text(Texts.version)
                    Spacer()
                    Text(verbatim: BuildSettings.main.version).foregroundStyle(.muted)
                }
                .scaledFont(size: 17, relativeTo: .body)
                .accessibilityElement(children: .combine)
            }
        }
        .navigationTitle(Text(Texts.settings))
        .task {
            if listed == nil { await load() }
        }
    }

    /// The saved music app's name from the Worker's list; until it is read, or without a connection, nothing.
    private var savedName: Text {
        guard let id = saved.id else { return Text(Texts.askEachTime) }
        let name = (try? listed?.get())?.musicApps.first { $0.id == id }?.name
        return Text(verbatim: name ?? "")
    }

    private func load() async {
        listed = await BoppinAPI(base: BuildSettings.main.apiBase).musicApps()
    }
}

/// A row that opens boppin.de or the repo in the browser, with the arrow that says it leaves the app.
private struct LinkOut: View {
    let destination: URL
    let label: LocalizedStringResource

    var body: some View {
        Link(destination: destination) {
            HStack {
                Text(label).foregroundStyle(.primary)
                Spacer()
                Image(systemName: "arrow.up.right").foregroundStyle(.muted).accessibilityHidden(true)
            }
            .scaledFont(size: 17, relativeTo: .body)
        }
    }
}

/// boppin.de's Change menu: Ask each time, then every music app in the Worker's order for the person's country. A
/// tap saves it, or clears it for Ask each time, and goes back to Settings.
struct MusicAppPicker: View {
    let listed: Result<MusicApps, Refusal>?
    let tryAgain: @MainActor () async -> Void
    @Environment(SavedMusicApp.self) private var saved
    @Environment(\.dismiss) private var dismiss
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = 24

    var body: some View {
        List {
            Section {
                row(chosen: saved.id == nil, choose: saved.clear) {
                    Text(Texts.askEachTime)
                }
                switch listed {
                case .success(let musicApps)?:
                    ForEach(musicApps.musicApps, id: \.id) { musicApp in
                        row(chosen: saved.id == musicApp.id, choose: { saved.save(musicApp.id) }) {
                            HStack(spacing: 14) {
                                MusicAppMark(id: musicApp.id, name: musicApp.name, size: min(mark, MusicAppMark.largest))
                                Text(verbatim: musicApp.name)
                            }
                        }
                    }
                case .failure(let refusal)?:
                    VStack(alignment: .leading, spacing: 12) {
                        Text(Texts.says(refusal, withHint: false))
                            .fixedSize(horizontal: false, vertical: true)
                        if refusal.canRetry {
                            Button {
                                Task { await tryAgain() }
                            } label: {
                                Text(Texts.tryAgain).frame(minHeight: 44)
                            }
                        }
                    }
                    .scaledFont(size: 15, relativeTo: .subheadline)
                    .padding(.vertical, 4)
                case nil:
                    ProgressView().frame(maxWidth: .infinity)
                }
            } footer: {
                Text(Texts.savedMusicAppKept)
                    .scaledFont(size: 13, relativeTo: .footnote)
                    .foregroundStyle(.muted)
            }
        }
        .navigationTitle(Text(Texts.changeMenuLabel))
    }

    private func row(chosen: Bool, choose: @escaping @MainActor () -> Void, @ViewBuilder label: () -> some View) -> some View {
        Button {
            choose()
            dismiss()
        } label: {
            HStack {
                label()
                Spacer()
                if chosen {
                    Image(systemName: "checkmark").fontWeight(.semibold).accessibilityHidden(true)
                }
            }
            .scaledFont(size: 17, relativeTo: .body)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .foregroundStyle(.primary)
        .accessibilityAddTraits(chosen ? .isSelected : [])
    }
}
