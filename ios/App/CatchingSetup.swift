import BoppinKit
import SwiftUI

/// Catching's setup page. A person reads "Links from other music apps", never Catching's name.
struct CatchingSetup: View {
    @Environment(SavedMusicApp.self) private var saved
    @Environment(Catching.self) private var catching
    @State private var openLinksIn = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                Text(verbatim: Texts.catchingWhat(openingIn: saved.musicApp))
                    .scaledFont(size: 17, relativeTo: .body)
                    .fixedSize(horizontal: false, vertical: true)
                ForEach(Array(catching.steps(openingIn: saved.musicApp).enumerated()), id: \.element.what) {
                    place, step in
                    SetupStep(number: place + 1, isDone: step.isDone, shows: shows(step.what))
                }
                Look.Colours.line.frame(height: 1)
                Text(Texts.catchingSafariWarning)
                    .scaledFont(size: 15, relativeTo: .subheadline)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(.horizontal, Look.Measures.columnPadding)
            .padding(.vertical, 20)
            .frame(maxWidth: Look.Measures.column, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background { PaperGrain().ignoresSafeArea() }
        .navigationTitle(Text(Texts.catchingTitle))
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(isPresented: $openLinksIn) { OpenLinksInScreen() }
    }

    private func shows(_ step: Catching.Step.What) -> SetupStep.Shows {
        switch step {
        case .pickAMusicApp:
            SetupStep.Shows(
                title: Texts.catchingPickMusicApp, how: Texts.catchingPickMusicAppWhy, button: Texts.changeMenuLabel
            ) { openLinksIn = true }
        case .turnOnTheExtension:
            SetupStep.Shows(
                title: Texts.catchingTurnOn, how: Texts.catchingTurnOnPath, button: Texts.catchingOpenSettings,
                action: openSettings)
        // Safari asks on a song's page only while no site is allowed there.
        case .allowEverySite where catching.onlySomeSites:
            SetupStep.Shows(
                title: Texts.catchingAllowSites, how: Texts.catchingAllowEverySite,
                button: Texts.catchingOpenSettings, action: openSettings)
        case .allowEverySite:
            SetupStep.Shows(
                title: Texts.catchingAllowSites, how: Texts.catchingAllowSitesHow, button: Texts.catchingOpenASong,
                action: SafariExtension.openASong)
        }
    }

    private func openSettings() {
        Task { await SafariExtension.openSettings() }
    }
}

private struct SetupStep: View {
    struct Shows {
        let title: LocalizedStringResource
        let how: LocalizedStringResource
        let button: LocalizedStringResource
        let action: () -> Void
    }

    let number: Int
    let isDone: Bool
    let shows: Shows
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        // Beside the mark, at the largest text sizes a long German word has no room on one line.
        let layout =
            typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 14))
        layout {
            StepMark(number: number, isDone: isDone)
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(shows.title)
                        .scaledFont(size: 17, weight: .semibold, relativeTo: .body)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityLabel(Text(verbatim: "\(number). \(String(localized: shows.title))"))
                        .accessibilityValue(isDone ? Text(Texts.done) : Text(verbatim: ""))
                    if !isDone {
                        Text(shows.how)
                            .scaledFont(size: 15, relativeTo: .subheadline)
                            .foregroundStyle(.muted)
                            .fixedSize(horizontal: false, vertical: true)
                            // VoiceOver would read each > of a path aloud.
                            .accessibilityLabel(
                                Text(verbatim: String(localized: shows.how).replacing(" > ", with: ", ")))
                    }
                }
                .accessibilityElement(children: .combine)
                if !isDone {
                    OutlinedButton(label: shows.button, action: shows.action)
                }
            }
            .padding(.top, 3)
        }
    }
}

private struct StepMark: View {
    let number: Int
    let isDone: Bool
    @ScaledMetric(relativeTo: .body) private var side: CGFloat = 30

    var body: some View {
        ZStack {
            if isDone {
                Circle().fill(Look.Colours.fg)
                Image(systemName: "checkmark")
                    .scaledFont(size: 14, weight: .semibold, relativeTo: .body)
                    .foregroundStyle(Look.Colours.bg)
            } else {
                Circle().strokeBorder(Look.Colours.fg, lineWidth: 1.5)
                Text(verbatim: "\(number)")
                    .scaledFont(size: 15, weight: .medium, relativeTo: .body)
            }
        }
        .frame(width: side, height: side)
        .accessibilityHidden(true)
    }
}
