// The iOS boppin app's look: ios/BoppinKit/Sources/BoppinKit/Look.swift, in BoppinKit so the Share card has it too.
import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES, type ColourName } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import {
  type Colour,
  type Curve,
  type Rgba,
  type Ring,
  type Role,
  type SheenStop,
  type Value,
  valueFor,
} from "../src/values.ts";
import { ABOUT, declared, doc, header } from "./common.ts";

export const SWIFT_LOOK = "ios/BoppinKit/Sources/BoppinKit/Look.swift";

export const GRAIN_IMAGE_SET = "PaperGrain";

function typed(value: Value): string {
  const n = valueFor(value, "ios");
  switch (value.kind) {
    case "length":
    case "text":
      return `CGFloat = ${n}`;
    case "count":
      return `Int = ${n}`;
    case "time":
      return `Double = ${n / 1000}`;
    default:
      return `Double = ${n}`;
  }
}

const constants = (entries: Readonly<Record<string, Value>>) =>
  declared(entries, "ios", "        ", "///", (name, value) => `public static let ${name}: ${typed(value)}`);

const ring = ({ fadeIn, from, to, fadeOut }: Ring) =>
  `Ring(fadeIn: ${fadeIn}, from: ${from}, to: ${to}, fadeOut: ${fadeOut})`;

const rgba = ({ r, g, b, a }: Rgba) => `(${r}, ${g}, ${b}, ${a})`;

function colour(name: string, about: string, light: Rgba, dark: Rgba): string[] {
  return [
    ...doc(about, "        ", "///"),
    `        public static var ${name}: Color { adaptive(${rgba(light)}, ${rgba(dark)}) }`,
  ];
}

function measuresAndTimes(): string[] {
  return [
    "    /// Sizes in points, text sizes in points at the default text size, shares as fractions.",
    "    public enum Measures {",
    ...constants(MEASURES),
    "    }",
    "",
    "    /// Times in seconds.",
    "    public enum Times {",
    ...constants(TIMES),
    "    }",
    "",
  ];
}

function rules(): string[] {
  return [...doc(ABOUT.rules("seconds"), "    ", "///"), "    public enum Rules {", ...constants(RULES), "    }", ""];
}

function curves(): string[] {
  return [
    "    /// A cubic Bézier from (0, 0) to (1, 1) by two control points: how far a move is at each moment of its time.",
    "    public struct Curve: Equatable, Sendable {",
    "        public let x1: Double",
    "        public let y1: Double",
    "        public let x2: Double",
    "        public let y2: Double",
    "",
    "        /// A move along the curve in `duration` seconds.",
    "        public func animation(duration: Double) -> Animation {",
    "            .timingCurve(x1, y1, x2, y2, duration: duration)",
    "        }",
    "    }",
    "",
    ...doc(`${ABOUT.curves}.`, "    ", "///"),
    "    public enum Curves {",
    ...Object.entries(CURVES).flatMap(([name, { about, x1, y1, x2, y2 }]: readonly [string, Curve]) => [
      ...doc(about, "        ", "///"),
      `        public static let ${name} = Curve(x1: ${x1}, y1: ${y1}, x2: ${x2}, y2: ${y2})`,
    ]),
    "    }",
    "",
  ];
}

function record(): string[] {
  return [
    ...doc(ABOUT.record, "    ", "///"),
    "    public enum Record {",
    "        /// A ring of the record: plain inside `fadeIn`, whole from `from` to `to`, gone after `fadeOut`. boppin.de",
    "        /// draws the fades; a boppin app draws `from` to `to`.",
    "        public struct Ring: Equatable, Sendable {",
    "            public let fadeIn: Double",
    "            public let from: Double",
    "            public let to: Double",
    "            public let fadeOut: Double",
    "        }",
    "",
    "        /// A stop of the sheen: `location` a fraction of its turn, a grey from 0 to 1 at an opacity.",
    "        public struct SheenStop: Equatable, Sendable {",
    "            public let location: Double",
    "            public let white: Double",
    "            public let opacity: Double",
    "        }",
    "",
    ...doc(ABOUT.grooveBands, "        ", "///"),
    `        public static let grooveBands: [Ring] = [${RECORD.grooveBands.map(ring).join(", ")}]`,
    ...doc(ABOUT.sheenRing, "        ", "///"),
    `        public static let sheenRing = ${ring(RECORD.sheenRing)}`,
    ...doc(ABOUT.sheenStops, "        ", "///"),
    "        public static let sheenStops: [SheenStop] = [",
    ...RECORD.sheenStops.map(
      (stop: SheenStop) =>
        `            SheenStop(location: ${stop.at}, white: ${stop.grey} / 255, opacity: ${stop.a}),`,
    ),
    "        ]",
    ...constants(RECORD.values),
    "    }",
    "",
  ];
}

function sleeveAndGrain(): string[] {
  return [
    ...doc(`${ABOUT.emptySleeve}.`, "    ", "///"),
    "    public enum EmptySleeve {",
    ...constants(EMPTY_SLEEVE),
    "    }",
    "",
    ...doc(ABOUT.grain(`the image set ${GRAIN_IMAGE_SET}`, "points"), "    ", "///"),
    "    public enum Grain {",
    `        public static let imageName = "${GRAIN_IMAGE_SET}"`,
    ...constants(GRAIN.values),
    "    }",
  ];
}

/** An extension, as the package also builds where there is no UIKit. */
function colours(): string[] {
  return [
    "#if canImport(UIKit)",
    "extension Look {",
    "    /// The colours, each in light and dark as the system's appearance picks.",
    "    public enum Colours {",
    ...Object.entries(COLOURS).flatMap(([name, each]: readonly [string, Colour]) =>
      colour(name, each.about, each.light, each.dark),
    ),
    ...Object.entries(ROLES).flatMap(([name, role]: readonly [string, Role<ColourName>]) =>
      role.light === role.dark
        ? [...doc(role.about, "        ", "///"), `        public static var ${name}: Color { ${role.light} }`]
        : colour(
            name,
            `${role.about} ${role.light} in light, ${role.dark} in dark.`,
            COLOURS[role.light].light,
            COLOURS[role.dark].dark,
          ),
    ),
    ...colour("grain", GRAIN.ink.about, GRAIN.ink.light, GRAIN.ink.dark),
    "",
    "        /// Channels from 0 to 255, opacity from 0 to 1.",
    "        private static func adaptive(",
    "            _ light: (Double, Double, Double, Double),",
    "            _ dark: (Double, Double, Double, Double)",
    "        ) -> Color {",
    "            Color(uiColor: UIColor { traits in",
    "                let c = traits.userInterfaceStyle == .dark ? dark : light",
    "                return UIColor(red: c.0 / 255, green: c.1 / 255, blue: c.2 / 255, alpha: c.3)",
    "            })",
    "        }",
    "    }",
    "}",
    "#endif",
  ];
}

export function swiftLook(): string {
  const lines = [
    header("//"),
    "// swift-format-ignore-file",
    "",
    "import SwiftUI",
    "#if canImport(UIKit)",
    "import UIKit",
    "#endif",
    "",
    ...doc(
      "boppin's look, the same as boppin.de's and the Android boppin app's. The colours are in Look.Colours, where UIKit is.",
      "",
      "///",
    ),
    "public enum Look {",
    ...measuresAndTimes(),
    ...curves(),
    ...rules(),
    ...record(),
    ...sleeveAndGrain(),
    "}",
    "",
    ...colours(),
  ];
  return `${lines.join("\n")}\n`;
}
