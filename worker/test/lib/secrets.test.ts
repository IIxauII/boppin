import { describe, expect, it } from "vitest";
import { secretsFor, switchedOn } from "../../src/lib/secrets";

const free = { name: "free", secrets: [] };
const keyed = { name: "keyed", secrets: ["TEST_ID", "TEST_KEY"] };

describe("what a missing secret switches off", () => {
  it("keeps an entry that needs no secret", () => {
    expect(switchedOn({}, [free])).toEqual([free]);
  });

  it("drops an entry while any of its secrets is unset or empty, and keeps the list's order otherwise", () => {
    expect(switchedOn({}, [keyed, free])).toEqual([free]);
    expect(switchedOn({ TEST_ID: "id" }, [keyed, free])).toEqual([free]);
    expect(switchedOn({ TEST_ID: "id", TEST_KEY: "" }, [keyed, free])).toEqual([free]);
    expect(switchedOn({ TEST_ID: "id", TEST_KEY: "key" }, [keyed, free])).toEqual([keyed, free]);
  });

  it("doesn't take a binding that isn't text for a secret", () => {
    expect(switchedOn({ TEST_ID: "id", TEST_KEY: { fetch() {} } }, [keyed])).toEqual([]);
  });

  it("hands an entry only the secrets it names", () => {
    expect(secretsFor({ TEST_ID: "id", TEST_KEY: "key", OTHER: "other" }, keyed)).toEqual({
      TEST_ID: "id",
      TEST_KEY: "key",
    });
  });

  it("hands an entry its switches when they are set, and keeps it on while they aren't", () => {
    const switched = { ...keyed, switches: ["TEST_PART"] };
    const keys = { TEST_ID: "id", TEST_KEY: "key" };
    expect(switchedOn(keys, [switched])).toEqual([switched]);
    expect(secretsFor(keys, switched)).toEqual(keys);
    expect(secretsFor({ ...keys, TEST_PART: "on", OTHER: "other" }, switched)).toEqual({ ...keys, TEST_PART: "on" });
  });
});
