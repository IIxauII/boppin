import { describe, expect, it } from "vitest";
import { longComments } from "../comment-length.ts";

const lines = (...text: readonly string[]) => text.join("\n");

describe("longComments", () => {
  it.each([
    ["a.ts", "// 1", "// 2", "// 3", "// 4"],
    ["a.tsx", "// 1", "// 2", "// 3", "// 4"],
    ["a.tsx", "{/* 1", "2", "3", "4 */}"],
    ["a.swift", "/// 1", "/// 2", "/// 3", "/// 4"],
    ["a.kt", "/* 1", "2", "3", "4 */"],
    ["a.yml", "# 1", "# 2", "# 3", "# 4"],
    ["ios/fastlane/Fastfile", "# 1", "# 2", "# 3", "# 4"],
    ["a.xml", "<!-- 1", "2", "3", "4 -->"],
  ])("finds four lines in %s", (path, ...text: readonly string[]) => {
    expect(longComments(path, lines("code", "", ...text, "code"))).toEqual([{ line: 3, length: 4 }]);
  });

  it("passes three lines", () => {
    expect(longComments("a.ts", lines("// 1", "// 2", "// 3", "code"))).toEqual([]);
  });

  it("counts only lines with words", () => {
    expect(longComments("a.ts", lines("/**", " * 1", " *", " * 2", " * 3", " */", "code"))).toEqual([]);
  });

  it("counts an empty comment line as no end", () => {
    expect(longComments("a.ts", lines("// 1", "// 2", "//", "// 3", "// 4"))).toEqual([{ line: 1, length: 4 }]);
  });

  it("counts comments of different kinds apart", () => {
    expect(longComments("a.ts", lines("// 1", "// 2", "/** 1 */", "/** 1 */", "/// 1", "/// 2"))).toEqual([]);
  });

  it("starts anew after code", () => {
    expect(longComments("a.ts", lines("// 1", "// 2", "code // 3", "// 4", "// 5"))).toEqual([]);
  });

  it("takes no shebang for a comment", () => {
    expect(longComments("a.sh", lines("#!/usr/bin/env bash", "# 1", "# 2", "# 3"))).toEqual([]);
  });

  it("leaves a file it has no syntax for", () => {
    expect(longComments("a.md", lines("# 1", "# 2", "# 3", "# 4"))).toEqual([]);
  });
});
