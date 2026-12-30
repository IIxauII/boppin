import BoppinKit
import SwiftUI

struct CatchingSetup: View {
    @Environment(SavedMusicApp.self) private var saved
    @Environment(Catching.self) private var catching

    var body: some View {
        List {
            Section { CatchingSwitch() }
            if saved.musicApp != nil {
                Section {
                    ForEach(Array(catching.steps.enumerated()), id: \.offset) { place, step in
                        SetupStep(number: place + 1, isDone: step.isDone, shows: shows(step.what))
                    }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background { PaperGrain().ignoresSafeArea() }
        .titledForVoiceOverAlone(Texts.catchingTitle)
    }

    private func shows(_ step: Catching.Step.What) -> SetupStep.Shows {
        switch step {
        case .turnOnTheExtension:
            SetupStep.Shows(
                title: Texts.catchingTurnOn, how: Texts.catchingTurnOnPath, button: Texts.catchingOpenSettings,
                showsSafariPageMenu: false, action: openSettings)
        case .allowEverySite, .allowTheOtherSites:
            SetupStep.Shows(
                title: Texts.catchingAllowSites, how: Texts.catchingAllowSitesHow, button: Texts.catchingOpenASong,
                showsSafariPageMenu: true,
                action: step == .allowEverySite ? SafariExtension.openASong : SafariExtension.openASongOnAnotherSite)
        }
    }

    private func openSettings() {
        Task { await SafariExtension.openSettings() }
    }
}

private struct CatchingSwitch: View {
    @Environment(SavedMusicApp.self) private var saved
    @Environment(Catching.self) private var catching
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.locale) private var locale

    var body: some View {
        let works = catching.canBeSwitched(openingIn: saved.musicApp)
        Toggle(isOn: Binding(get: { catching.isOn(openingIn: saved.musicApp) }, set: { catching.turn(on: $0) })) {
            VStack(alignment: .leading, spacing: 4) {
                Text(Texts.catchingTitle)
                    .asTitle()
                    .foregroundStyle(works ? Look.Colours.fg : Look.Colours.muted)
                Text(verbatim: Texts.catchingWhat(openingIn: saved.musicApp, locale: locale))
                    .asLine()
            }
        }
        // iOS draws the knob white, which wouldn't show on the dark look's white.
        .tint(colorScheme == .dark ? Look.Colours.muted : Look.Colours.fg)
        .disabled(!works)
    }
}

private struct SetupStep: View {
    struct Shows {
        let title: LocalizedStringResource
        let how: LocalizedStringResource
        let button: LocalizedStringResource
        let showsSafariPageMenu: Bool
        let action: () -> Void
    }

    let number: Int
    let isDone: Bool
    let shows: Shows
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.locale) private var locale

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
                        .asTitle()
                        .accessibilityLabel(
                            Text(verbatim: "\(number). \(Texts.localized(shows.title, locale: locale))")
                        )
                        .accessibilityValue(isDone ? Text(Texts.done) : Text(verbatim: ""))
                    if !isDone {
                        Text(shows.how)
                            .asLine()
                            // VoiceOver would read each > of a path aloud.
                            .accessibilityLabel(
                                Text(
                                    verbatim: Texts.localized(shows.how, locale: locale).replacing(" > ", with: ", "))
                            )
                    }
                }
                .accessibilityElement(children: .combine)
                if !isDone {
                    if shows.showsSafariPageMenu {
                        SafariPageMenuPicture()
                    }
                    // Without a style of its own, a List gives the button's tap to the whole row.
                    OutlinedButton(label: shows.button, action: shows.action).buttonStyle(.plain)
                }
            }
            .padding(.top, 3)
        }
        .padding(.vertical, 6)
        // Else it starts at the row's first text, which is the number while a step is open.
        .alignmentGuide(.listRowSeparatorLeading) { $0[.leading] }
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

extension View {
    fileprivate func asTitle() -> some View {
        scaledFont(size: 17, relativeTo: .body).fixedSize(horizontal: false, vertical: true)
    }

    fileprivate func asLine() -> some View {
        scaledFont(size: 15, relativeTo: .subheadline)
            .foregroundStyle(.muted)
            .fixedSize(horizontal: false, vertical: true)
    }
}
