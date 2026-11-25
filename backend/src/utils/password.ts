import bcrypt from "bcryptjs";

export const BCRYPT_COST = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** A dummy hash so a login for an unknown email costs the same as a wrong password (no enumeration). */
export const DUMMY_HASH = "$2a$12$C6UzMDM.H6dfI/f/IKcEe.7Jm0Kk0z4hZ7mQ2Yk6Z9m2oQb1WJ0G6";
