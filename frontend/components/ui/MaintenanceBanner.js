"use client";

import { useEffect } from "react";
import { useMaintenanceStore } from "../../store/useMaintenanceStore";

export default function MaintenanceBanner() {
  const status = useMaintenanceStore((state) => state.status);
  const refresh = useMaintenanceStore((state) => state.refresh);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  const maintenance = status?.window;
  if (!maintenance) return null;

  return (
    <aside role="status" className="border-b border-amber-300 bg-amber-50 px-4 py-3 text-center text-sm text-amber-950">
      <strong>{status.active ? "Read-only maintenance" : "Scheduled maintenance"}</strong>
      {" · "}{maintenance.message}
      {!status.active && <> Starts {new Date(maintenance.startsAt).toLocaleString()}.</>}
      {maintenance.endsAt && <> Estimated end {new Date(maintenance.endsAt).toLocaleString()}.</>}
    </aside>
  );
}
