import AppIntents
import SwiftUI
import WidgetKit

// PROTOTYPE for #386, never merged: three controls for Control Center, one per intent in `PrototypeIntents/`.

@main
struct ProtoControlsBundle: WidgetBundle {
    var body: some Widget {
        ProtoOpenControl()
        ProtoForwardControl()
        ProtoBackgroundControl()
    }
}

struct ProtoOpenControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "boppin.proto.open") {
            ControlWidgetButton(action: ProtoOpenURLIntent()) {
                Label("Proto open", systemImage: "arrow.up.forward.app")
            }
        }
        .displayName("Proto open")
        .description("Hands iOS an OpenURLIntent.")
    }
}

struct ProtoForwardControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "boppin.proto.forward") {
            ControlWidgetButton(action: ProtoDynamicIntent()) {
                Label("Proto forward", systemImage: "arrow.up.to.line")
            }
        }
        .displayName("Proto forward")
        .description("Comes forward when it must.")
    }
}

struct ProtoBackgroundControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "boppin.proto.background") {
            ControlWidgetButton(action: ProtoBackgroundIntent()) {
                Label("Proto background", systemImage: "moon")
            }
        }
        .displayName("Proto background")
        .description("Stays in the background.")
    }
}
