import type { UserRecord } from "../../repo/types.js";

export interface PublicUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRecord["role"];
  nativeLanguageId: string | null;
  createdAt: string;
}

/** The only user shape the API ever returns. passwordHash and the disabled flag stay server-side. */
export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    nativeLanguageId: user.nativeLanguageId,
    createdAt: user.createdAt
  };
}
