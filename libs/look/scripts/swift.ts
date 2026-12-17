// The iOS boppin app's look: ios/BoppinKit/Sources/BoppinKit/Look.swift, in BoppinKit so the Share card has it too.
import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES, type ColourName } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import type { Rgba, Value } from "../src/values.ts";
import { about, doc, header } from "./common.ts";

export const SWIFT_LOOK = "ios/BoppinKit/Sources/BoppinKit/Look.swift";

/** The name of the paper grain's image set in the app's asset catalog. */
export const GRAIN_IMAGE_SET = "PaperGrain";

function own(value: Value): number {
  const number = typeof value.value === "number" ? value.value : value.value.ios;
  if (typeof number !== "number") throw new Error(`the iOS boppin app has no number for ${value.about}`);
  return number;
}

function constant(name: string, value: Value, indent: string): string[] {
  const n = own(value);
  const typed = ((): string => {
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
  })();
  return [...doc(about(value, "ios"), indent, "///"), `${indent}public static let ${name}: ${typed}`];
}

function constants(entries: Record<string, Value>, indent: string): string[] {
  return Object.entries(entries).flatMap(([name, value]) => constant(name, value, indent));
}

const rgba = ({ r, g, b, a }: Rgba) => `(${r}, ${g}, ${b}, ${a})`;

function colour(name: string, about: string, light: Rgba, dark: Rgba): string[] {
  return [...doc(about, "        ", "///"), `        public static var ${name}: Color { adaptive(${rgba(light)}, ${rgba(dark)}) }`];
}

export function swiftLook(): string {
  const ring = (each: { fadeIn: number; from: number; to: number; fadeOut: number }) =>
    `Ring(fadeIn: ${each.fadeIn}, from: ${each.from}, to: ${each.to}, fadeOut: ${each.fadeOut})`;
  const lines = [
    header("//"),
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
    "    /// Sizes in points, text sizes in points at the default text size, shares as fractions.",
    "    public enum Measures {",
    ...constants(MEASURES, "        "),
    "    }",
    "",
    "    /// Times in seconds.",
    "    public enum Times {",
    ...constants(TIMES, "        "),
    "    }",
    "",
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
    "    /// The curves the moves follow.",
    "    public enum Curves {",
    ...Object.entries(CURVES).flatMap(([name, { about, x1, y1, x2, y2 }]) => [
      ...doc(about, "        ", "///"),
      `        public static let ${name} = Curve(x1: ${x1}, y1: ${y1}, x2: ${x2}, y2: ${y2})`,
    ]),
    "    }",
    "",
    "    /// The numbers the rule cases pin: times in seconds, turns a minute.",
    "    public enum Rules {",
    ...constants(RULES, "        "),
    "    }",
    "",
    "    /// The turning record: fractions of its radius unless a value says otherwise.",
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
    "        /// Where the grooves show; the vinyl between them is plain.",
    `        public static let grooveBands: [Ring] = [${RECORD.grooveBands.map(ring).join(", ")}]`,
    "        /// The ring the sheen shows in.",
    `        public static let sheenRing = ${ring(RECORD.sheenRing)}`,
    "        /// The sheen's stops around its turn, clear before the first and after the last.",
    "        public static let sheenStops: [SheenStop] = [",
    ...RECORD.sheenStops.map((stop) => `            SheenStop(location: ${stop.at}, white: ${stop.grey} / 255, opacity: ${stop.a}),`),
    "        ]",
    ...constants(RECORD.values, "        "),
    "    }",
    "",
    "    /// The record drawn where a sleeve has no cover: diameters as shares of the sleeve's side.",
    "    public enum EmptySleeve {",
    ...constants(EMPTY_SLEEVE, "        "),
    "    }",
    "",
    ...doc(
      `The paper grain behind every screen: the image set ${GRAIN_IMAGE_SET}, a tile the script draws in light and dark, repeated at its size in points.`,
      "    ",
      "///",
    ),
    "    public enum Grain {",
    `        public static let imageName = "${GRAIN_IMAGE_SET}"`,
    ...constants(GRAIN.values, "        "),
    "    }",
    "}",
    "",
    "#if canImport(UIKit)",
    "extension Look {",
    "    /// The colours, each in light and dark as the system's appearance picks.",
    "    public enum Colours {",
    ...Object.entries(COLOURS).flatMap(([name, each]) => colour(name, each.about, each.light, each.dark)),
    ...Object.entries(ROLES).flatMap(([name, role]) =>
      role.light === role.dark
        ? [...doc(role.about, "        ", "///"), `        public static var ${name}: Color { ${role.light} }`]
        : colour(name, `${role.about} ${role.light} in light, ${role.dark} in dark.`, COLOURS[role.light as ColourName].light, COLOURS[role.dark as ColourName].dark),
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
  return `${lines.join("\n")}\n`;
}
