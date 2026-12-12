"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { meetingApi } from "../lib/api";

/**
 * useAgoraCall — manages the complete Agora RTC lifecycle.
 *
 * @param {string} bookingId — channel identifier passed to the token fetcher
 * @returns {{ localTracks, remoteUsers, joined, joining, error, toggleMic, toggleCamera, leaveCall, screenSharing, toggleScreenShare, connectionState }}
 */
export default function useAgoraCall(bookingId) {
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState(null);
  const [remoteUsers, setRemoteUsers] = useState([]);
  const [localTracks, setLocalTracks] = useState({ audio: null, video: null });
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [connectionState, setConnectionState] = useState("DISCONNECTED");

  const clientRef = useRef(null);
  const localTracksRef = useRef({ audio: null, video: null });
  const screenTrackRef = useRef(null);
  const originalVideoTrackRef = useRef(null);

  const callGeneration = useRef(0);

  const leaveCall = useCallback(async () => {
    callGeneration.current += 1;
    const client = clientRef.current;
    clientRef.current = null;

    // The screen track can also be the local video track.
    const tracks = new Set([...Object.values(localTracksRef.current), screenTrackRef.current, originalVideoTrackRef.current]);
    tracks.forEach((track) => track?.close());
    localTracksRef.current = { audio: null, video: null };
    originalVideoTrackRef.current = null;
    screenTrackRef.current = null;

    setLocalTracks({ audio: null, video: null });
    setJoined(false);
    setRemoteUsers([]);
    setConnectionState("DISCONNECTED");
    setScreenSharing(false);
    await client?.leave();
  }, []);

  // Join the channel
  const join = useCallback(async () => {
    if (joined || joining) return;
    setJoining(true);
    setError(null);
    const generation = ++callGeneration.current;
    let client;
    const isCurrent = () => generation === callGeneration.current;

    try {
      // Dynamically import Agora SDK (client-side only)
      const AgoraRTC = (await import("agora-rtc-sdk-ng")).default;
      AgoraRTC.setLogLevel(3); // Warning only

      // 1. Get token from backend
      const res = await meetingApi.getToken(bookingId);
      const { appId, channel, token, uid, serverTime } = res.data;
      const clockOffset = serverTime - Date.now();
      if (!isCurrent()) return;

      // 2. Create client
      client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
      clientRef.current = client;

      // 3. Set up event handlers
      client.on("user-published", async (user, mediaType) => {
        await client.subscribe(user, mediaType);
        if (!isCurrent()) return;
        setRemoteUsers((prev) => {
          const existing = prev.find((u) => u.uid === user.uid);
          if (existing) {
            return prev.map((u) => (u.uid === user.uid ? user : u));
          }
          return [...prev, user];
        });
      });

      client.on("user-unpublished", (user, mediaType) => {
        if (!isCurrent()) return;
        setRemoteUsers((prev) =>
          prev.map((u) => (u.uid === user.uid ? user : u))
        );
      });

      client.on("user-left", (user) => {
        if (!isCurrent()) return;
        setRemoteUsers((prev) => prev.filter((u) => u.uid !== user.uid));
      });

      client.on("connection-state-change", (curState) => {
        if (isCurrent()) setConnectionState(curState);
      });

      // 4. Join channel
      await client.join(appId, channel, token, uid);
      if (!isCurrent()) {
        await client.leave().catch(() => {});
        return;
      }

      // 5. Create local tracks
      const [audioTrack, videoTrack] =
        await AgoraRTC.createMicrophoneAndCameraTracks(
          { encoderConfig: "speech_standard" },
          {
            encoderConfig: {
              width: 640,
              height: 480,
              frameRate: 24,
              bitrateMax: 800,
            },
          }
        );

      if (!isCurrent()) {
        audioTrack.close();
        videoTrack.close();
        return;
      }

      localTracksRef.current = { audio: audioTrack, video: videoTrack };
      setLocalTracks({ audio: audioTrack, video: videoTrack });

      // 6. Publish
      await client.publish([audioTrack, videoTrack]);
      if (!isCurrent()) return;
      await meetingApi.recordJoin(bookingId);
      if (!isCurrent()) return;

      setJoined(true);
      setConnectionState("CONNECTED");

      return { ...res.data, clockOffset };
    } catch (err) {
      if (!isCurrent()) return;
      await leaveCall().catch(() => {});
      console.error("Agora join error:", err);
      setError(err.message || "Failed to join meeting");
      throw err;
    } finally {
      setJoining(false);
    }
  }, [bookingId, joined, joining, leaveCall]);

  // Toggle microphone
  const toggleMic = useCallback(async () => {
    const track = localTracksRef.current.audio;
    if (!track) return;
    await track.setEnabled(!track.enabled);
    setMicOn(track.enabled);
  }, []);

  // Toggle camera
  const toggleCamera = useCallback(async () => {
    const track = localTracksRef.current.video;
    if (!track) return;
    await track.setEnabled(!track.enabled);
    setCameraOn(track.enabled);
  }, []);

  // Screen share
  const toggleScreenShare = useCallback(async () => {
    const client = clientRef.current;
    if (!client || !joined) return;

    if (screenSharing) {
      // Stop screen share — restore camera
      if (screenTrackRef.current) {
        await client.unpublish(screenTrackRef.current);
        screenTrackRef.current.close();
        screenTrackRef.current = null;
      }
      if (originalVideoTrackRef.current) {
        await client.publish(originalVideoTrackRef.current);
        localTracksRef.current.video = originalVideoTrackRef.current;
        setLocalTracks((prev) => ({
          ...prev,
          video: originalVideoTrackRef.current,
        }));
        originalVideoTrackRef.current = null;
      }
      setScreenSharing(false);
    } else {
      // Start screen share
      try {
        const AgoraRTC = (await import("agora-rtc-sdk-ng")).default;
        const screenTrack = await AgoraRTC.createScreenVideoTrack({}, "disable");
        if (clientRef.current !== client) {
          screenTrack.close();
          return;
        }
        screenTrackRef.current = screenTrack;

        // Save original camera track
        originalVideoTrackRef.current = localTracksRef.current.video;
        await client.unpublish(localTracksRef.current.video);

        // Publish screen track
        if (clientRef.current !== client) return;
        await client.publish(screenTrack);
        if (clientRef.current !== client) return;

        localTracksRef.current.video = screenTrack;
        setLocalTracks((prev) => ({ ...prev, video: screenTrack }));

        // Handle browser "Stop sharing" button
        screenTrack.on("track-ended", () => {
          toggleScreenShare();
        });

        setScreenSharing(true);
      } catch (err) {
        console.error("Screen share error:", err);
        // User cancelled the dialog
      }
    }
  }, [joined, screenSharing]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      void leaveCall().catch(() => {});
    };
  }, [leaveCall]);

  return {
    join,
    joined,
    joining,
    error,
    localTracks,
    remoteUsers,
    micOn,
    cameraOn,
    toggleMic,
    toggleCamera,
    leaveCall,
    screenSharing,
    toggleScreenShare,
    connectionState,
  };
}
