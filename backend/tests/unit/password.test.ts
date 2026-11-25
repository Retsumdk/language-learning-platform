import { describe, expect, it } from "vitest";
import { BCRYPT_COST, DUMMY_HASH, hashPassword, verifyPassword } from "../../src/utils/password.js";

describe("password hashing", () => {
  it("never returns the plain text and uses the documented cost", async () => {
    const hash = await hashPassword("Password123!");

    expect(hash).not.toBe("Password123!");
    expect(BCRYPT_COST).toBe(12);
    expect(hash.startsWith("$2a$12$")).toBe(true);
  });

  it("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("Password123!");

    await expect(verifyPassword("Password123!", hash)).resolves.toBe(true);
    await expect(verifyPassword("password123!", hash)).resolves.toBe(false);
  });

  it("ships a dummy hash so an unknown email costs the same as a wrong password", async () => {
    await expect(verifyPassword("anything", DUMMY_HASH)).resolves.toBe(false);
    expect(DUMMY_HASH.startsWith("$2a$12$")).toBe(true);
  });
});
