import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import {
  clearAuthToken,
  getAuthToken,
  setAuthToken,
  setUnauthorizedHandler
} from "../services/apiClient";
import {
  getCurrentStudent,
  loginStudent,
  registerStudent
} from "../services/authService";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [student, setStudent] = useState(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(getAuthToken()));

  const logout = useCallback(() => {
    clearAuthToken();
    setStudent(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setIsLoading(false);
      return undefined;
    }

    const controller = new AbortController();

    async function hydrateSession() {
      try {
        const data = await getCurrentStudent({ signal: controller.signal });
        if (data?.student) {
          setStudent(data.student);
        }
        setIsLoading(false);
      } catch (error) {
        if (controller.signal.aborted || error?.isAborted) {
          return;
        }
        if (error?.status === 401) {
          clearAuthToken();
          setStudent(null);
        }
        setIsLoading(false);
      }
    }

    hydrateSession();
    return () => controller.abort();
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await loginStudent(credentials);
    setAuthToken(data.token);
    setStudent(data.student);
    return data.student;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await registerStudent(payload);
    setAuthToken(data.token);
    setStudent(data.student);
    return data.student;
  }, []);

  const updateStudentState = useCallback((updatedStudent) => {
    setStudent(updatedStudent);
  }, []);

  const value = useMemo(
    () => ({
      student,
      isAuthenticated: Boolean(student),
      isLoading,
      login,
      register,
      logout,
      updateStudentState
    }),
    [student, isLoading, login, register, logout, updateStudentState]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

