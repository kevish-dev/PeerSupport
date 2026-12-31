"use client";

import { createContext, useEffect } from "react";
import { menteeDashboardApi } from "../../lib/api";
import { useWorkspaceData } from "../shared/WorkspaceRequest";

export const MenteeDashboardContext = createContext(null);

async function loadDashboard(options) {
  const { data } = await menteeDashboardApi.getDashboardData(options);
  if (!data?.stats || !Array.isArray(data.upcomingSessions) || !Array.isArray(data.recommendedMentors)) {
    throw new Error("Incomplete dashboard response");
  }
  return data;
}

// On a fresh visit, start the independently authorized dashboard request
// alongside the session check. The shell only renders children after approval.
export function useMenteeDashboard(active, user) {
  const result = useWorkspaceData(active ? loadDashboard : null);
  useEffect(() => {
    if (!active || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("peersupport:sessions");
    channel.onmessage = result.refresh;
    return () => channel.close();
  }, [active, result.refresh]);
  if (result.data?.viewerId && result.data.viewerId !== user?.id) {
    return { error: { status: 401 }, loading: false };
  }
  return result;
}
