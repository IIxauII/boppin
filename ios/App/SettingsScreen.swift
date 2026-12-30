import BoppinKit
import SwiftUI
import UIKit

/// Links out open in the browser: an in-app browser would cost the boppin app its 4+ rating.
struct SettingsScreen: View {
    @Environment(SavedMusicApp.self) private var saved
    @Environment(Catching.self) private var catching
    @State private var list: MusicAppsList
    @State private var openLinksIn = false
    @State private var linksFromOtherMusicApps = false
    @State private var howToShare = false

    init(list: MusicAppsList = MusicAppsList(api: BoppinAPI(base: BuildSettings.main.apiBase))) {
        _list = State(initialValue: list)
    }

    var body: some View {
        List {
            Section {
                // Not a NavigationLink, whose press a List shows its own way, whatever its button style.
                Button {
                    openLinksIn = true
                } label: {
                    SettingsRow(
                        label: Texts.changeMenuLabel,
                        value: saved.name.map { Text(verbatim: $0) } ?? Text(Texts.askEachTime), mark: .leadsOn)
                }
                .greyWhilePressed()
                Button {
                    linksFromOtherMusicApps = true
                } label: {
                    SettingsRow(
                        label: Texts.catchingTitle,
                        value: Text(Texts.catching(isOn: catching.isOn(openingIn: saved.musicApp))), mark: .leadsOn)
                }
                .greyWhilePressed()
            }
            Section {
                Button {
                    howToShare = true
                } label: {
                    SettingsRow(label: Texts.howToShare)
                }
                .greyWhilePressed()
            }
            Section {
                LinkOut(destination: Boppin.privacy, label: Texts.privacyLink)
                LinkOut(destination: Boppin.sourceCode, label: Texts.sourceCode)
                SettingsRow(label: Texts.version, value: Text(verbatim: BuildSettings.main.version))
                    .accessibilityElement(children: .combine)
            }
        }
        .scrollContentBackground(.hidden)
        .background { PaperGrain().ignoresSafeArea() }
        // As on boppin.de.
        .titledForVoiceOverAlone(Texts.settings)
        // Not `.task`, which opening Open links in would cancel.
        .onAppear {
            guard list.reads == 0 else { return }
            Task { await list.load(telling: saved) }
        }
        .navigationDestination(isPresented: $openLinksIn) { MusicAppPicker(list: list) }
        .navigationDestination(isPresented: $linksFromOtherMusicApps) { CatchingSetup() }
        .howToShare(isPresented: $howToShare)
    }
}

extension View {
    /// The principal item takes the title's place with a heading only VoiceOver reads, and the title still names the
    /// screen in the back button's menu on the next one.
    func titledForVoiceOverAlone(_ title: LocalizedStringResource) -> some View {
        navigationTitle(Text(title))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    Color.clear
                        .frame(width: 1, height: 1)
                        .accessibilityElement()
                        .accessibilityLabel(Text(title))
                        .accessibilityAddTraits(.isHeader)
                }
                .sharedBackgroundVisibility(.hidden)
            }
    }

    fileprivate func greyWhilePressed() -> some View {
        modifier(GreyWhilePressed())
    }
}

private struct GreyWhilePressed: ViewModifier {
    @State private var pressed = false

    func body(content: Content) -> some View {
        content
            .buttonStyle(ListRowStyle(pressed: $pressed))
            .listRowBackground(pressed ? PressedGround() : nil)
    }
}

private struct ListRowStyle: ButtonStyle {
    @Binding var pressed: Bool

    /// Over the insets a List puts around the label, as the whole row takes the tap by itself only with the List's own
    /// button style; the row's cell takes no touch past its edge.
    private static let reach: CGFloat = 20

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(Look.Colours.fg)
            .contentShape(Rectangle().inset(by: -Self.reach))
            .onChange(of: configuration.isPressed) { _, isPressed in pressed = isPressed }
    }
}

/// The grey is see-through, and a row's own background takes the place of the List's, so both are drawn.
private struct PressedGround: View {
    var body: some View {
        Color(uiColor: .secondarySystemGroupedBackground).overlay { Look.Colours.pressedRow }
    }
}

private struct SettingsRow: View {
    enum Mark {
        case leadsOn, leadsOut
    }

    let label: LocalizedStringResource
    var value: Text?
    var mark: Mark?
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        // Side by side, at the largest text sizes neither has room for a whole word.
        let stacked = typeSize.isAccessibilitySize
        let layout = stacked ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout())
        HStack {
            layout {
                Text(label)
                    .foregroundStyle(.primary)
                    .fixedSize(horizontal: false, vertical: true)
                if !stacked { Spacer() }
                value
                    .foregroundStyle(.muted)
                    .layoutPriority(1)
            }
            if stacked { Spacer() }
            shown(mark)
                .accessibilityHidden(true)
        }
        .scaledFont(size: 17, relativeTo: .body)
    }

    @ViewBuilder private func shown(_ mark: Mark?) -> some View {
        switch mark {
        case .leadsOn?:
            Image(systemName: "chevron.forward")
                .scaledFont(size: 14, weight: .semibold, relativeTo: .body)
                .foregroundStyle(Color(uiColor: .tertiaryLabel))
        case .leadsOut?:
            Image(systemName: "arrow.up.right").foregroundStyle(.muted)
        case nil:
            EmptyView()
        }
    }
}

private struct LinkOut: View {
    let destination: URL
    let label: LocalizedStringResource

    var body: some View {
        Link(destination: destination) {
            SettingsRow(label: label, mark: .leadsOut)
        }
        .greyWhilePressed()
    }
}

/// Open links in with no Settings under it, for a person sent here to pick a music app.
struct OpenLinksInScreen: View {
    @Environment(SavedMusicApp.self) private var saved
    @State private var list = MusicAppsList(api: BoppinAPI(base: BuildSettings.main.apiBase))

    var body: some View {
        MusicAppPicker(list: list)
            .navigationBarTitleDisplayMode(.inline)
            .task { await list.load(telling: saved) }
    }
}

struct MusicAppPicker: View {
    let list: MusicAppsList
    @Environment(SavedMusicApp.self) private var saved
    @Environment(\.dismiss) private var dismiss
    @Environment(\.locale) private var locale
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
                                MusicAppMark(
                                    id: musicApp.id, name: musicApp.name, size: min(mark, MusicAppMark.largest))
                                Text(verbatim: musicApp.name)
                            }
                        }
                    }
                case .failure?:
                    VStack(alignment: .leading, spacing: Look.Measures.tryAgainGap) {
                        if let reason = list.reason {
                            Text(Texts.says(reason, locale: locale, withHint: false))
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        if list.canTryAgain {
                            Button {
                                Task { await list.load(telling: saved) }
                            } label: {
                                Text(Texts.tryAgain).frame(minHeight: Look.Measures.tryAgain)
                            }
                        }
                    }
                    .scaledFont(size: Look.Measures.tryAgainText, relativeTo: .subheadline)
                    .padding(.vertical, 4)
                case nil:
                    ProgressView().frame(maxWidth: .infinity)
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background { PaperGrain().ignoresSafeArea() }
        .navigationTitle(Text(Texts.changeMenuLabel))
    }

    private func row(chosen: Bool, choose: @escaping @MainActor () -> Void, @ViewBuilder label: () -> some View)
        -> some View
    {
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
        }
        .accessibilityAddTraits(chosen ? .isSelected : [])
        .greyWhilePressed()
    }
}
