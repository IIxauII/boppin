import BoppinKit
import SwiftUI

/// Where boppin links open, and everything else in one place. Links out open in the browser, never in an in-app
/// browser, which would cost the boppin app its 4+ rating.
struct SettingsScreen: View {
    @Environment(SavedMusicApp.self) private var saved
    // A new screen each time Settings opens, so each opening reads the list anew.
    @State private var list = MusicAppsList(api: BoppinAPI(base: BuildSettings.main.apiBase))
    @State private var howToShare = false

    var body: some View {
        List {
            Section {
                NavigationLink {
                    MusicAppPicker(list: list)
                } label: {
                    SettingsRow(Texts.changeMenuLabel) {
                        if let name = saved.name {
                            Text(verbatim: name)
                        } else {
                            Text(Texts.askEachTime)
                        }
                    }
                }
            }
            Section {
                Button {
                    howToShare = true
                } label: {
                    SettingsRow(Texts.howToShare) { EmptyView() }
                }
                .tint(.primary)
            }
            Section {
                LinkOut(destination: Boppin.privacy, label: Texts.privacyLink)
                LinkOut(destination: Boppin.sourceCode, label: Texts.sourceCode)
                SettingsRow(Texts.version) {
                    Text(verbatim: BuildSettings.main.version)
                }
                .accessibilityElement(children: .combine)
            }
        }
        .scrollContentBackground(.hidden)
        .background { PaperGrain().ignoresSafeArea() }
        // No title in sight, as on boppin.de, whose heading only a screen reader hears. The principal item takes the
        // title's place in the bar, holding nothing to see but a heading VoiceOver reads there; the title itself
        // still names the screen in the back button's menu on Open links in.
        .navigationTitle(Text(Texts.settings))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .principal) {
                Color.clear
                    .frame(width: 1, height: 1)
                    .accessibilityElement()
                    .accessibilityLabel(Text(Texts.settings))
                    .accessibilityAddTraits(.isHeader)
            }
            .sharedBackgroundVisibility(.hidden)
        }
        // Once for the screen, not again on coming back from Open links in, which shows the same list; in a task of its
        // own, which opening Open links in doesn't cancel.
        .onAppear {
            guard list.reads == 0 else { return }
            Task { await list.load() }
        }
        .tellsSavedMusicApp(list)
        .howToShare(isPresented: $howToShare)
    }
}

extension View {
    /// Tells the Saved music app each list of music apps read: it counts only while the list holds it.
    func tellsSavedMusicApp(_ list: MusicAppsList) -> some View {
        modifier(TellsSavedMusicApp(list: list))
    }
}

private struct TellsSavedMusicApp: ViewModifier {
    let list: MusicAppsList
    @Environment(SavedMusicApp.self) private var saved

    func body(content: Content) -> some View {
        content.onChange(of: list.listed) { _, listed in
            if case .success(let musicApps)? = listed { saved.listed(musicApps) }
        }
    }
}

private struct SettingsRow<Value: View>: View {
    let label: LocalizedStringResource
    let value: Value

    init(_ label: LocalizedStringResource, @ViewBuilder value: () -> Value) {
        self.label = label
        self.value = value()
    }

    var body: some View {
        HStack {
            Text(label).foregroundStyle(.primary)
            Spacer()
            value.foregroundStyle(.muted)
        }
        .scaledFont(size: 17, relativeTo: .body)
    }
}

private struct LinkOut: View {
    let destination: URL
    let label: LocalizedStringResource

    var body: some View {
        Link(destination: destination) {
            SettingsRow(label) {
                Image(systemName: "arrow.up.right").accessibilityHidden(true)
            }
        }
        // A List tints a link's text with the accent colour over its own style; the system blue on white fails the
        // contrast audit.
        .tint(.primary)
    }
}

/// boppin.de's Change menu: Ask each time, then every music app in the Worker's order for the person's country. A
/// tap saves it, or clears it for Ask each time, and goes back to Settings.
struct MusicAppPicker: View {
    let list: MusicAppsList
    @Environment(SavedMusicApp.self) private var saved
    @Environment(\.dismiss) private var dismiss
    @ScaledMetric(relativeTo: .body) private var mark: CGFloat = Look.Measures.musicAppMark

    var body: some View {
        List {
            Section {
                row(chosen: saved.id == nil, choose: saved.clear) {
                    Text(Texts.askEachTime)
                }
                switch list.listed {
                case .success(let musicApps)?:
                    ForEach(musicApps.musicApps, id: \.id) { musicApp in
                        row(chosen: saved.id == musicApp.id, choose: { saved.save(musicApp) }) {
                            HStack(spacing: Look.Measures.musicAppGap) {
                                MusicAppMark(id: musicApp.id, name: musicApp.name, size: min(mark, MusicAppMark.largest))
                                Text(verbatim: musicApp.name)
                            }
                        }
                    }
                case .failure?:
                    // With no answer, Try again alone.
                    VStack(alignment: .leading, spacing: Look.Measures.tryAgainGap) {
                        if let reason = list.reason {
                            Text(Texts.says(reason, withHint: false))
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        if list.canTryAgain {
                            Button {
                                Task { await list.load() }
                            } label: {
                                Text(Texts.tryAgain).frame(minHeight: Look.Measures.tryAgain)
                            }
                        }
                    }
                    .scaledFont(size: Look.Measures.tryAgainText, relativeTo: .subheadline)
                    .padding(.vertical, 4)
                case nil:
                    // Being read, after Try again too.
                    ProgressView().frame(maxWidth: .infinity)
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background { PaperGrain().ignoresSafeArea() }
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
