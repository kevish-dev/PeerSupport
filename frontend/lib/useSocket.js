"use client";

import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

const SOCKET_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080")
  .replace(/\/api\/?$/, "");

/**
 * Subscribe to a mentor's slot updates and rejoin the room after reconnecting.
 */
export default function useSocket(mentorProfileId, onSlotUpdate, onConnect, { fallbackMs } = {}) {
  const rooms = (Array.isArray(mentorProfileId) ? [...new Set(mentorProfileId)].sort() : [mentorProfileId]).filter(Boolean).join(",");
  const handlers = useRef({ onSlotUpdate, onConnect });
  const connected = useRef(false);

  useEffect(() => {
    handlers.current = { onSlotUpdate, onConnect };
  }, [onSlotUpdate, onConnect]);

  useEffect(() => {
    if (!rooms) return;

    const socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      withCredentials: true,
    });
    // If the WebSocket proxy is down, visible session lists still refresh.
    const fallback = fallbackMs && setInterval(() => {
      if (!socket.connected && document.visibilityState === "visible") handlers.current.onSlotUpdate?.();
    }, fallbackMs);

    socket.on("connect", () => {
      connected.current = true;
      for (const id of rooms.split(",")) socket.emit("join-mentor-room", id);
      handlers.current.onConnect?.();
    });

    socket.on("disconnect", () => {
      connected.current = false;
    });

    socket.on("slot-update", (payload) => {
      handlers.current.onSlotUpdate?.(payload);
    });

    return () => {
      clearInterval(fallback);
      socket.disconnect();
    };
  }, [rooms, fallbackMs]);

  return { isConnected: connected.current };
}
