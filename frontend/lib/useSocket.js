"use client";

import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

const SOCKET_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080")
  .replace(/\/api\/?$/, "");

/**
 * Subscribe to a mentor's slot updates and rejoin the room after reconnecting.
 */
export default function useSocket(mentorProfileId, onSlotUpdate, onConnect) {
  const handlers = useRef({ onSlotUpdate, onConnect });
  const connected = useRef(false);

  useEffect(() => {
    handlers.current = { onSlotUpdate, onConnect };
  }, [onSlotUpdate, onConnect]);

  useEffect(() => {
    if (!mentorProfileId) return;

    const socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      withCredentials: true,
    });

    socket.on("connect", () => {
      connected.current = true;
      socket.emit("join-mentor-room", mentorProfileId);
      handlers.current.onConnect?.();
    });

    socket.on("disconnect", () => {
      connected.current = false;
    });

    socket.on("slot-update", (payload) => {
      handlers.current.onSlotUpdate?.(payload);
    });

    return () => {
      socket.disconnect();
    };
  }, [mentorProfileId]);

  return { isConnected: connected.current };
}
