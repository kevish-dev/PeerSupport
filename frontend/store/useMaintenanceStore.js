import { create } from "zustand";
import { maintenanceApi } from "../lib/api";

export const useMaintenanceStore = create((set) => ({
  status: null,
  setStatus: (status) => set({ status }),
  async refresh() {
    try {
      const response = await maintenanceApi.status();
      set({ status: response.data });
    } catch {
      // Preserve the last known status if the API is temporarily unreachable.
    }
  },
}));
