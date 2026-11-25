import { describe, expect, it } from "vitest";
import { displayName, greeting } from "../../src/utils/text.js";

describe("displayName", () => {
  it("capitalises a lower-case first name", () => {
    expect(displayName("dana")).toBe("Dana");
  });

  it("drops a leading honorific", () => {
    expect(displayName("Dr. ana")).toBe("Ana");
    expect(displayName("MRS. okafor")).toBe("Okafor");
  });

  it("keeps a name that already carries its own capitalisation", () => {
    expect(displayName("McKenzie")).toBe("McKenzie");
  });

  it("falls back to a neutral word instead of rendering an empty greeting", () => {
    expect(displayName("   ")).toBe("there");
  });

  it("survives fixtures that end in punctuation and start with a vowel", () => {
    expect(displayName("ana!")).toBe("Ana!");
    expect(displayName("Ólaf")).toBe("Ólaf");
    expect(greeting("ana", 9)).toBe("Good morning, Ana.");
    expect(greeting("ana", 9)).not.toContain("a Ana");
  });
});

describe("greeting", () => {
  it("changes with the hour at the documented boundaries", () => {
    expect(greeting("dana", 8)).toBe("Good morning, Dana.");
    expect(greeting("dana", 12)).toBe("Good afternoon, Dana.");
    expect(greeting("dana", 17)).toBe("Good afternoon, Dana.");
    expect(greeting("dana", 18)).toBe("Good evening, Dana.");
    expect(greeting("dana", 23)).toBe("Good evening, Dana.");
  });
});
