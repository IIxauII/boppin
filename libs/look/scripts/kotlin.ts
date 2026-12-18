import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import { grey, type Rgba, type Ring, type SheenStop, type Value, valueFor } from "../src/values.ts";
import { header, type NamedColour, type NamedCurve, type NamedRole, type NamedValue, type Values } from "./common.ts";

export const KOTLIN_LOOK = "android/app/src/main/kotlin/de/boppin/Look.kt";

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

const constants = (entries: Values) =>
  Object.entries(entries).map(([name, value]: NamedValue) => `        val ${name} = ${literal(value)}`);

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
      ([name, each]: NamedColour) => `                    ${name} = ${color(each[mode])},`,
    ),
    `                    grain = ${color(GRAIN.ink[mode])},`,
    `                    isDark = ${mode === "dark"},`,
    "                )",
  ];
}

function colours(): string[] {
  return [
    "    class Colours private constructor(",
    ...Object.keys(COLOURS).map((name) => `        val ${name}: Color,`),
    "        val grain: Color,",
    "        private val isDark: Boolean,",
    "    ) {",
    ...Object.entries(ROLES).map(([name, role]: NamedRole) =>
      role.light === role.dark
        ? `        val ${name}: Color get() = ${role.light}`
        : `        val ${name}: Color get() = if (isDark) ${role.dark} else ${role.light}`,
    ),
    "",
    "        companion object {",
    ...palette("light"),
    ...palette("dark"),
    "",
    "            val current: Colours",
    "                @Composable get() = if (isSystemInDarkTheme()) dark else light",
    "        }",
    "    }",
    "",
  ];
}

function measuresAndTimes(): string[] {
  return [
    "    object Measures {",
    ...constants(MEASURES),
    "    }",
    "",
    "    /** In milliseconds. */",
    "    object Times {",
    ...constants(TIMES),
    "    }",
    "",
  ];
}

function curves(): string[] {
  return [
    "    object Curves {",
    ...Object.entries(CURVES).map(
      ([name, { x1, y1, x2, y2 }]: NamedCurve) =>
        `        val ${name} = CubicBezierEasing(${[x1, y1, x2, y2].map((number) => float(number)).join(", ")})`,
    ),
    "    }",
    "",
  ];
}

function rules(): string[] {
  return [
    "    /** Times in milliseconds, speeds in turns a minute. */",
    "    object Rules {",
    ...constants(RULES),
    "    }",
    "",
  ];
}

function record(): string[] {
  return [
    "    /** Rings in shares of the radius, times in ms, sheenStart in degrees, scratchLength in radians. */",
    "    object Record {",
    "        data class Ring(val fadeIn: Float, val from: Float, val to: Float, val fadeOut: Float)",
    "",
    "        data class SheenStop(val at: Float, val color: Color)",
    "",
    "        val grooveBands =",
    "            listOf(",
    ...RECORD.grooveBands.map((band: Ring) => `                ${ring(band)},`),
    "            )",
    "",
    `        val sheenRing = ${ring(RECORD.sheenRing)}`,
    "",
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
    "    /** Diameters in shares of the sleeve's side. */",
    "    object EmptySleeve {",
    ...constants(EMPTY_SLEEVE),
    "    }",
    "",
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
