import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import { type Rgba, type Ring, type SheenStop, type Value, valueFor } from "../src/values.ts";
import { header, type NamedColour, type NamedCurve, type NamedRole, type NamedValue, type Values } from "./common.ts";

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

const constants = (entries: Values) =>
  Object.entries(entries).map(([name, value]: NamedValue) => `        public static let ${name}: ${typed(value)}`);

const ring = ({ fadeIn, from, to, fadeOut }: Ring) =>
  `Ring(fadeIn: ${fadeIn}, from: ${from}, to: ${to}, fadeOut: ${fadeOut})`;

const rgba = ({ r, g, b, a }: Rgba) => `(${r}, ${g}, ${b}, ${a})`;

const colour = (name: string, light: Rgba, dark: Rgba) =>
  `        public static var ${name}: Color { adaptive(${rgba(light)}, ${rgba(dark)}) }`;

function measuresAndTimes(): string[] {
  return [
    "    /// Sizes in points, text sizes in points at the default text size.",
    "    public enum Measures {",
    ...constants(MEASURES),
    "    }",
    "",
    "    /// In seconds.",
    "    public enum Times {",
    ...constants(TIMES),
    "    }",
    "",
  ];
}

function rules(): string[] {
  return [
    "    /// Times in seconds, speeds in turns a minute.",
    "    public enum Rules {",
    ...constants(RULES),
    "    }",
    "",
  ];
}

function curves(): string[] {
  return [
    "    public struct Curve: Equatable, Sendable {",
    "        public let x1: Double",
    "        public let y1: Double",
    "        public let x2: Double",
    "        public let y2: Double",
    "",
    "        public func animation(duration: Double) -> Animation {",
    "            .timingCurve(x1, y1, x2, y2, duration: duration)",
    "        }",
    "    }",
    "",
    "    public enum Curves {",
    ...Object.entries(CURVES).map(
      ([name, { x1, y1, x2, y2 }]: NamedCurve) =>
        `        public static let ${name} = Curve(x1: ${x1}, y1: ${y1}, x2: ${x2}, y2: ${y2})`,
    ),
    "    }",
    "",
  ];
}

function record(): string[] {
  return [
    "    /// Rings in shares of the radius, lengths in points, times in s, sheenStart in degrees, scratchLength in radians.",
    "    public enum Record {",
    "        public struct Ring: Equatable, Sendable {",
    "            public let fadeIn: Double",
    "            public let from: Double",
    "            public let to: Double",
    "            public let fadeOut: Double",
    "        }",
    "",
    "        public struct SheenStop: Equatable, Sendable {",
    "            public let location: Double",
    "            public let white: Double",
    "            public let opacity: Double",
    "        }",
    "",
    `        public static let grooveBands: [Ring] = [${RECORD.grooveBands.map(ring).join(", ")}]`,
    `        public static let sheenRing = ${ring(RECORD.sheenRing)}`,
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
    "    /// Diameters in shares of the sleeve's side.",
    "    public enum EmptySleeve {",
    ...constants(EMPTY_SLEEVE),
    "    }",
    "",
    "    public enum Grain {",
    `        public static let imageName = "${GRAIN_IMAGE_SET}"`,
    ...constants(GRAIN.values),
    "    }",
  ];
}

function colours(): string[] {
  return [
    "#if canImport(UIKit)",
    "extension Look {",
    "    public enum Colours {",
    ...Object.entries(COLOURS).map(([name, each]: NamedColour) => colour(name, each.light, each.dark)),
    ...Object.entries(ROLES).map(([name, role]: NamedRole) =>
      role.light === role.dark
        ? `        public static var ${name}: Color { ${role.light} }`
        : colour(name, COLOURS[role.light].light, COLOURS[role.dark].dark),
    ),
    colour("grain", GRAIN.ink.light, GRAIN.ink.dark),
    "",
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
