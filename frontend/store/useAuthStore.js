"use client";

import { create } from "zustand";
import { toast } from "sonner";
import { authApi } from "../lib/api";

let sessionRequest;

function checkedSession(user) {
  // A completed sign-in, profile update or logout supersedes any older check.
  sessionRequest = null;
  return { user, hasCheckedSession: true, isLoading: false, sessionError: null };
}

const useAuthStore = create((set, get) => ({
  user: null,
  isLoading: false,
  sessionError: null,
  hasCheckedSession: false,
  error: null,
  statusMessage: "",

  clearError: () => set({ error: null }),
  setUser: (user) => set(checkedSession(user)),

  fetchCurrentUser: () => {
    if (sessionRequest) return sessionRequest;
    set({ isLoading: true, error: null, sessionError: null });

    const request = authApi.me().then((result) => {
      if (sessionRequest !== request) return get().user;
      const user = result?.data?.user;
      if (!user?.id || !user.role) throw new Error("Incomplete session response");
      set(checkedSession(user));
      return user;
    }).catch((error) => {
      if (sessionRequest !== request) return get().user;
      if (error.status === 401 || error.status === 403) {
        set(checkedSession(null));
      } else {
        // A connection failure doesn't establish whether the cookie is valid.
        sessionRequest = null;
        set({
          user: null, hasCheckedSession: false, isLoading: false,
          sessionError: "We couldn’t check your session. Please try again.",
        });
      }
      return null;
    });
    sessionRequest = request;
    return request;
  },

  register: async (payload) => {
    set({ isLoading: true, error: null });

    try {
      const result = await authApi.register(payload);
      const message = result?.message || "Registration successful";
      set({
        ...checkedSession(result?.data?.user || null),
        statusMessage: message,
      });
      toast.success(message);
      return result;
    } catch (error) {
      const errorMessage = error.message || "Registration failed";
      set({ isLoading: false, error: errorMessage });
      toast.error(errorMessage);
      throw error;
    }
  },

  login: async (payload) => {
    set({ isLoading: true, error: null });

    try {
      const result = await authApi.login(payload);
      const message = result?.message || "Login successful";
      set({
        ...checkedSession(result?.data?.user || null),
        statusMessage: message,
      });
      toast.success(message);
      return result;
    } catch (error) {
      const errorMessage = error.message || "Login failed";
      set({ isLoading: false, error: errorMessage });
      toast.error(errorMessage);
      throw error;
    }
  },

  logout: async () => {
    set({ isLoading: true, error: null });

    try {
      const result = await authApi.logout();
      const message = result?.message || "Logged out";
      set({
        ...checkedSession(null),
        statusMessage: message,
      });
      toast.success(message);

      // Hard navigation: guarantees the redirect happens and drops all
      // cached client state, instead of relying on a soft router transition
      // from a shell that just unmounted its UI.
      if (typeof window !== "undefined") {
        window.location.replace("/auth?mode=login");
      }
    } catch (error) {
      const errorMessage = error.message || "Logout failed";
      set({ isLoading: false, error: errorMessage });
      toast.error(errorMessage);
      throw error;
    }
  },
}));

export default useAuthStore;
