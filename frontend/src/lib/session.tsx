import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, api, messageOf } from "./api.js";

export interface SessionUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "student" | "admin";
  nativeLanguageId: string | null;
  createdAt: string;
}

interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

interface SessionValue {
  user: SessionUser | null;
  loading: boolean;
  notice: string | null;
  signIn: (email: string, password: string) => Promise<SessionUser>;
  register: (input: RegisterInput) => Promise<SessionUser>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<{ user: SessionUser }>("/api/auth/me");
      setUser(data.user);
      setNotice(null);
    } catch (error) {
      setUser(null);
      // 401 means "no session yet", which is the normal first visit, not a failure worth reporting.
      const status0 = error instanceof ApiError ? error.status : 0;
      setNotice(status0 === 401 ? null : "We could not confirm your session. You can still browse courses and sign in again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    const data = await api<{ user: SessionUser }>("/api/auth/login", { method: "POST", body: { email, password } });
    setUser(data.user);
    setNotice(null);
    return data.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const data = await api<{ user: SessionUser }>("/api/auth/register", { method: "POST", body: input });
    setUser(data.user);
    setNotice(null);
    return data.user;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch (error) {
      setNotice(messageOf(error));
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, notice, signIn, register, signOut, refresh }),
    [user, loading, notice, signIn, register, signOut, refresh]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
