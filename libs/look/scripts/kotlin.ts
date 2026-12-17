// The Android boppin app's look: android/app/src/main/kotlin/de/boppin/Look.kt.
import { COLOURS, CURVES, EMPTY_SLEEVE, GRAIN, MEASURES, RECORD, ROLES, TIMES } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import type { Rgba, Value } from "../src/values.ts";
import { about, doc, header } from "./common.ts";

export const KOTLIN_LOOK = "android/app/src/main/kotlin/de/boppin/Look.kt";

/** The paper grain's drawable, in drawable/ and drawable-night/. */
export const GRAIN_DRAWABLE = "paper_grain";

function own(value: Value): number {
  const number = typeof value.value === "number" ? value.value : value.value.android;
  if (typeof number !== "number") throw new Error(`the Android boppin app has no number for ${value.about}`);
  return number;
}

const float = (n: number) => `${n}f`;
const double = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));

function constant(name: string, value: Value, indent: string): string[] {
  const n = own(value);
  const literal = ((): string => {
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
    }
  })();
  return [...doc(about(value, "android"), indent, "/**"), `${indent}val ${name} = ${literal}`];
}

function constants(entries: Record<string, Value>, indent: string): string[] {
  return Object.entries(entries).flatMap(([name, value]) => constant(name, value, indent));
}

export function color({ r, g, b, a }: Rgba): string {
  const opaque = `Color(0xFF${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0").toUpperCase()).join("")})`;
  if (a === 1) return opaque;
  if (a === 0 && r === 0 && g === 0 && b === 0) return "Color(0x00000000)";
  return `${opaque}.copy(alpha = ${float(a)})`;
}

function palette(mode: "light" | "dark"): string[] {
  return [
    `            val ${mode} =`,
    "                Colours(",
    ...Object.entries(COLOURS).map(([name, each]) => `                    ${name} = ${color(each[mode])},`),
    `                    grain = ${color(GRAIN.ink[mode])},`,
    `                    isDark = ${mode === "dark"},`,
    "                )",
  ];
}

export function kotlinLook(): string {
  const ring = (each: { fadeIn: number; from: number; to: number; fadeOut: number }) =>
    `Ring(${float(each.fadeIn)}, ${float(each.from)}, ${float(each.to)}, ${float(each.fadeOut)})`;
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
    "    /** The colours in light or in dark: [current] picks by the system's theme. */",
    "    class Colours private constructor(",
    ...Object.entries(COLOURS).flatMap(([name, each]) => [...doc(each.about, "        ", "/**"), `        val ${name}: Color,`]),
    ...doc(GRAIN.ink.about, "        ", "/**"),
    "        val grain: Color,",
    "        private val isDark: Boolean,",
    "    ) {",
    ...Object.entries(ROLES).flatMap(([name, role]) => [
      ...doc(role.about, "        ", "/**"),
      role.light === role.dark ? `        val ${name}: Color get() = ${role.light}` : `        val ${name}: Color get() = if (isDark) ${role.dark} else ${role.light}`,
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
    "    /** Sizes in dp, text sizes in sp, shares as fractions. */",
    "    object Measures {",
    ...constants(MEASURES, "        "),
    "    }",
    "",
    "    /** Times in milliseconds. */",
    "    object Times {",
    ...constants(TIMES, "        "),
    "    }",
    "",
    "    /** The curves the moves follow. */",
    "    object Curves {",
    ...Object.entries(CURVES).flatMap(([name, { about, x1, y1, x2, y2 }]) => [
      ...doc(about, "        ", "/**"),
      `        val ${name} = CubicBezierEasing(${[x1, y1, x2, y2].map(float).join(", ")})`,
    ]),
    "    }",
    "",
    "    /** The numbers the rule cases pin: times in milliseconds, turns a minute. */",
    "    object Rules {",
    ...constants(RULES, "        "),
    "    }",
    "",
    "    /** The turning record: fractions of its radius unless a value says otherwise. */",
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
    "        /** Where the grooves show; the vinyl between them is plain. */",
    "        val grooveBands =",
    "            listOf(",
    ...RECORD.grooveBands.map((band) => `                ${ring(band)},`),
    "            )",
    "",
    "        /** The ring the sheen shows in. */",
    `        val sheenRing = ${ring(RECORD.sheenRing)}`,
    "",
    "        /** The sheen's stops around its turn, clear before the first and after the last. */",
    "        val sheenStops =",
    "            listOf(",
    ...RECORD.sheenStops.map((stop) => `                SheenStop(${float(stop.at)}, ${color({ r: stop.grey, g: stop.grey, b: stop.grey, a: stop.a })}),`),
    "            )",
    "",
    ...constants(RECORD.values, "        "),
    "    }",
    "",
    "    /** The record drawn where a sleeve has no cover: diameters as shares of the sleeve's side. */",
    "    object EmptySleeve {",
    ...constants(EMPTY_SLEEVE, "        "),
    "    }",
    "",
    ...doc(
      `The paper grain behind every screen: R.drawable.${GRAIN_DRAWABLE}, a tile the script draws in light and dark, repeated at its size in dp.`,
      "    ",
      "/**",
    ),
    "    object Grain {",
    `        val drawable = R.drawable.${GRAIN_DRAWABLE}`,
    ...constants(GRAIN.values, "        "),
    "    }",
    "}",
  ];
  return `${lines.join("\n")}\n`;
}
