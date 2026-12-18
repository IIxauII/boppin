// The Android boppin app's look: android/app/src/main/kotlin/de/boppin/Look.kt.
import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES, type ColourName } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import {
  type Colour,
  type Curve,
  grey,
  type Rgba,
  type Ring,
  type Role,
  type SheenStop,
  type Value,
  valueFor,
} from "../src/values.ts";
import { ABOUT, declared, doc, header } from "./common.ts";

export const KOTLIN_LOOK = "android/app/src/main/kotlin/de/boppin/Look.kt";

/** The paper grain's drawable, in drawable/ and drawable-night/. */
export const GRAIN_DRAWABLE = "paper_grain";

const float = (n: number) => `${n}f`;
const double = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));

function literal(value: Value): string {
  const n = valueFor(value, "android");
  switch (value.kind) {
    case "length":
      return `${n}.dp`;
    case "text":
      return `${n}.sp`;
    case "count":
    case "time":
      return String(n);
    case "share":
    case "angle":
      return float(n);
    case "number":
      return double(n);
    default:
      return value.kind satisfies never;
  }
}

const constants = (entries: Readonly<Record<string, Value>>) =>
  declared(entries, "android", "        ", "/**", (name, value) => `val ${name} = ${literal(value)}`);

const ring = ({ fadeIn, from, to, fadeOut }: Ring) =>
  `Ring(${[fadeIn, from, to, fadeOut].map((number) => float(number)).join(", ")})`;

function color({ r, g, b, a }: Rgba): string {
  const opaque = `Color(0xFF${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0").toUpperCase()).join("")})`;
  if (a === 1) return opaque;
  if (a === 0 && r === 0 && g === 0 && b === 0) return "Color(0x00000000)";
  return `${opaque}.copy(alpha = ${float(a)})`;
}

function palette(mode: "light" | "dark"): string[] {
  return [
    `            val ${mode} =`,
    "                Colours(",
    ...Object.entries(COLOURS).map(
      ([name, each]: readonly [string, Colour]) => `                    ${name} = ${color(each[mode])},`,
    ),
    `                    grain = ${color(GRAIN.ink[mode])},`,
    `                    isDark = ${mode === "dark"},`,
    "                )",
  ];
}

function colours(): string[] {
  return [
    "    /** The colours in light or in dark: [current] picks by the system's theme. */",
    "    class Colours private constructor(",
    ...Object.entries(COLOURS).flatMap(([name, each]: readonly [string, Colour]) => [
      ...doc(each.about, "        ", "/**"),
      `        val ${name}: Color,`,
    ]),
    ...doc(GRAIN.ink.about, "        ", "/**"),
    "        val grain: Color,",
    "        private val isDark: Boolean,",
    "    ) {",
    ...Object.entries(ROLES).flatMap(([name, role]: readonly [string, Role<ColourName>]) => [
      ...doc(role.about, "        ", "/**"),
      role.light === role.dark
        ? `        val ${name}: Color get() = ${role.light}`
        : `        val ${name}: Color get() = if (isDark) ${role.dark} else ${role.light}`,
    ]),
    "",
    "        companion object {",
    ...palette("light"),
    ...palette("dark"),
    "",
    "            /** The system's theme's colours. */",
    "            val current: Colours",
    "                @Composable get() = if (isSystemInDarkTheme()) dark else light",
    "        }",
    "    }",
    "",
  ];
}

function measuresAndTimes(): string[] {
  return [
    "    /** Sizes in dp, text sizes in sp, shares as fractions. */",
    "    object Measures {",
    ...constants(MEASURES),
    "    }",
    "",
    "    /** Times in milliseconds. */",
    "    object Times {",
    ...constants(TIMES),
    "    }",
    "",
  ];
}

function curves(): string[] {
  return [
    ...doc(`${ABOUT.curves}.`, "    ", "/**"),
    "    object Curves {",
    ...Object.entries(CURVES).flatMap(([name, { about, x1, y1, x2, y2 }]: readonly [string, Curve]) => [
      ...doc(about, "        ", "/**"),
      `        val ${name} = CubicBezierEasing(${[x1, y1, x2, y2].map((number) => float(number)).join(", ")})`,
    ]),
    "    }",
    "",
  ];
}

function rules(): string[] {
  return [...doc(ABOUT.rules("milliseconds"), "    ", "/**"), "    object Rules {", ...constants(RULES), "    }", ""];
}

function record(): string[] {
  return [
    ...doc(ABOUT.record, "    ", "/**"),
    "    object Record {",
    "        /**",
    "         * A ring of the record: plain inside [fadeIn], whole from [from] to [to], gone after [fadeOut]. boppin.de draws",
    "         * the fades; a boppin app draws [from] to [to].",
    "         */",
    "        data class Ring(val fadeIn: Float, val from: Float, val to: Float, val fadeOut: Float)",
    "",
    "        /** A stop of the sheen: [at] a fraction of its turn. */",
    "        data class SheenStop(val at: Float, val color: Color)",
    "",
    ...doc(ABOUT.grooveBands, "        ", "/**"),
    "        val grooveBands =",
    "            listOf(",
    ...RECORD.grooveBands.map((band: Ring) => `                ${ring(band)},`),
    "            )",
    "",
    ...doc(ABOUT.sheenRing, "        ", "/**"),
    `        val sheenRing = ${ring(RECORD.sheenRing)}`,
    "",
    ...doc(ABOUT.sheenStops, "        ", "/**"),
    "        val sheenStops =",
    "            listOf(",
    ...RECORD.sheenStops.map(
      (stop: SheenStop) => `                SheenStop(${float(stop.at)}, ${color(grey(stop.grey, stop.a))}),`,
    ),
    "            )",
    "",
    ...constants(RECORD.values),
    "    }",
    "",
  ];
}

function sleeveAndGrain(): string[] {
  return [
    ...doc(`${ABOUT.emptySleeve}.`, "    ", "/**"),
    "    object EmptySleeve {",
    ...constants(EMPTY_SLEEVE),
    "    }",
    "",
    ...doc(ABOUT.grain(`R.drawable.${GRAIN_DRAWABLE}`, "dp"), "    ", "/**"),
    "    object Grain {",
    `        val drawable = R.drawable.${GRAIN_DRAWABLE}`,
    ...constants(GRAIN.values),
    "    }",
  ];
}

export function kotlinLook(): string {
  const lines = [
    header("//"),
    "package de.boppin",
    "",
    "import androidx.compose.animation.core.CubicBezierEasing",
    "import androidx.compose.foundation.isSystemInDarkTheme",
    "import androidx.compose.runtime.Composable",
    "import androidx.compose.ui.graphics.Color",
    "import androidx.compose.ui.unit.dp",
    "import androidx.compose.ui.unit.sp",
    "",
    "/** boppin's look, the same as boppin.de's and the iOS boppin app's. */",
    "object Look {",
    ...colours(),
    ...measuresAndTimes(),
    ...curves(),
    ...rules(),
    ...record(),
    ...sleeveAndGrain(),
    "}",
  ];
  return `${lines.join("\n")}\n`;
}
