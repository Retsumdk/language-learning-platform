import type { Repository, UserRecord } from "../../repo/types.js";
import { AppError } from "../../utils/errors.js";
import { DUMMY_HASH, hashPassword, verifyPassword } from "../../utils/password.js";
import type { SessionStore } from "./sessionStore.js";
import type { LoginInput, PasswordInput, ProfileInput, RegisterInput } from "./schemas.js";
import { toPublicUser, type PublicUser } from "../users/presenter.js";

const BAD_CREDENTIALS = "Email or password is incorrect";

export interface AuthServiceDeps {
  repo: Repository;
  sessions: SessionStore;
}

export interface SignedIn {
  user: PublicUser;
  sessionId: string;
}

/** One message for both an unknown email and a wrong password — no account enumeration. */
function badCredentials(): AppError {
  return AppError.unauthorized(BAD_CREDENTIALS);
}

export function createAuthService({ repo, sessions }: AuthServiceDeps) {
  return {
    async register(input: RegisterInput): Promise<SignedIn> {
      const passwordHash = await hashPassword(input.password);
      const created = await repo.users.create({
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        passwordHash,
        role: "student",
        nativeLanguageId: input.nativeLanguageId ?? null
      });
      const session = sessions.create(created.id);
      return { user: toPublicUser(created), sessionId: session.id };
    },

    async login(input: LoginInput): Promise<SignedIn> {
      const user = await repo.users.findByEmail(input.email);
      const matches = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !matches || user.disabled) throw badCredentials();
      const session = sessions.create(user.id);
      return { user: toPublicUser(user), sessionId: session.id };
    },

    logout(sessionId: string | undefined): void {
      if (sessionId) sessions.destroy(sessionId);
    },

    async updateProfile(userId: string, input: ProfileInput): Promise<PublicUser> {
      const patch: Partial<Pick<UserRecord, "firstName" | "lastName" | "nativeLanguageId">> = {};
      if (input.firstName !== undefined) patch.firstName = input.firstName;
      if (input.lastName !== undefined) patch.lastName = input.lastName;
      if (input.nativeLanguageId !== undefined) patch.nativeLanguageId = input.nativeLanguageId;
      const updated = await repo.users.update(userId, patch);
      return toPublicUser(updated);
    },

    async changePassword(userId: string, sessionId: string | undefined, input: PasswordInput): Promise<void> {
      const user = await repo.users.findById(userId);
      if (!user) throw AppError.unauthorized();
      const matches = await verifyPassword(input.currentPassword, user.passwordHash);
      if (!matches) {
        throw AppError.badRequest("Your current password is not correct", [
          { field: "currentPassword", message: "Your current password is not correct" }
        ]);
      }
      if (input.currentPassword === input.newPassword) {
        throw AppError.badRequest("Choose a password you have not used here before", [
          { field: "newPassword", message: "Choose a different password" }
        ]);
      }
      await repo.users.update(user.id, { passwordHash: await hashPassword(input.newPassword) });
      sessions.destroyForUser(user.id, sessionId);
    }
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
