import type { UserRecord } from "../repo/types.js";

declare global {
  namespace Express {
    interface Request {
      currentUser?: UserRecord;
      sessionId?: string;
    }
  }
}

export {};
