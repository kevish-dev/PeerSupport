"use client";

import { reportJourneyAction } from "../../../components/observability/journeyTelemetry";
import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Monitor,
  MonitorOff,
  Clock,
  User,
  Wifi,
  WifiOff,
  Loader2,
  ArrowLeft,
  RotateCcw,
  LogOut,
} from "lucide-react";
import useAgoraCall from "../../../hooks/useAgoraCall";
import { meetingApi, resolveUploadUrl } from "../../../lib/api";
import { toast } from "sonner";

import brand from "../../landingTheme.module.css";
import workspace from "../../../components/shared/Workspace.module.css";
import WorkspaceDialog from "../../../components/shared/WorkspaceDialog";
import styles from "./Meeting.module.css";

function MeetingFrame({ title, description, children }) {
  return (
    <main className={`${brand.theme} ${workspace.palette} ${styles.page}`}>
      <section className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack} ${styles.roomCard}`}>
        <h1 className={workspace.title}>{title}</h1>
        {description && <p className={workspace.muted}>{description}</p>}
        {children}
      </section>
    </main>
  );
}

function Participant({ role, person }) {
  return (
    <div className={styles.participant}>
      <span className={workspace.menteeAvatar} aria-hidden="true">
        {person?.profilePicture ? <img src={resolveUploadUrl(person.profilePicture)} alt="" /> : <User size={18} />}
      </span>
      <div className="min-w-0">
        <p className={`text-sm ${workspace.muted}`}>{role}</p>
        <strong>{person?.name || role}</strong>
      </div>
    </div>
  );
}

/* ── Video Player Component ─────────────────────────────────── */

function VideoPlayer({ track, isLocal = false, screenSharing = false, name, profilePic, isMuted }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || !track) return;
    track.play(containerRef.current);
    return () => {
      track.stop();
    };
  }, [track]);

  return (
    <div className={styles.video}>
      <div
        ref={containerRef}
        className={styles.videoSurface}
        style={{ transform: isLocal && !screenSharing ? "scaleX(-1)" : undefined }}
      />
      <div className={styles.videoLabel}>
        {profilePic && <img src={resolveUploadUrl(profilePic)} alt="" />}
        <span>{name || "Participant"}{isLocal && " (you)"}</span>
        {isMuted && <MicOff size={14} aria-label="Microphone muted" />}
      </div>
    </div>
  );
}

/* ── Session Timer ──────────────────────────────────────────── */

function SessionTimer({ endTime }) {
  const [remaining, setRemaining] = useState("");
  const [urgency, setUrgency] = useState("normal"); // normal | warning | ended

  useEffect(() => {
    if (!endTime) return;
    const end = new Date(endTime).getTime();

    const tick = () => {
      const now = Date.now();
      const diff = end - now;

      if (diff <= 0) {
        setRemaining("Session ended");
        setUrgency("ended");
        return;
      }

      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setRemaining(`${mins}:${String(secs).padStart(2, "0")}`);

      if (mins < 5) setUrgency("warning");
      else setUrgency("normal");
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [endTime]);

  if (!remaining) return null;
  return (
    <div className={`${workspace.badge} items-center gap-1.5 font-mono`}
      data-tone={urgency === "ended" ? "error" : urgency === "warning" ? "warning" : undefined}>
      <Clock size={14} aria-hidden="true" /><span>{remaining}</span>
    </div>
  );
}

function ConnectionBadge({ state }) {
  if (state === "CONNECTED") return null;
  const reconnecting = state === "RECONNECTING";
  return (
    <div className={styles.connection} role="status">
      <span className={`${workspace.badge} items-center gap-2`} data-tone="warning">
        {reconnecting ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <WifiOff size={16} aria-hidden="true" />}
        {reconnecting ? "Reconnecting…" : "Disconnected"}
      </span>
    </div>
  );
}

/* ── Main Meeting Page ──────────────────────────────────────── */

export default function MeetingPage() {
  const params = useParams();
  const router = useRouter();
  const bookingId = params.bookingId;

  const [sessionInfo, setSessionInfo] = useState(null);
  const [preJoinLoading, setPreJoinLoading] = useState(true);
  const [preJoinError, setPreJoinError] = useState(null);
  // 'lobby' → 'incall' → 'left' (can rejoin) → 'finished' (done)
  const [meetingState, setMeetingState] = useState("lobby");
  const [finishing, setFinishing] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [finishedResult, setFinishedResult] = useState(null);
  const finishRequest = useRef(false);

  const {
    join,
    joined,
    joining,
    error: agoraError,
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
  } = useAgoraCall(bookingId);

  // Pre-join: validate the session
  useEffect(() => {
    async function preflight() {
      try {
        const res = await meetingApi.getToken(bookingId);
        setSessionInfo(res.data);
      } catch (err) {
        setPreJoinError(err.message || "Cannot access this meeting");
      } finally {
        setPreJoinLoading(false);
      }
    }
    preflight();
  }, [bookingId]);

  // Handle joining
  const handleJoin = async () => {
    try {
      const data = await join();
      if (data?.booking) setSessionInfo((prev) => ({ ...prev, ...data }));
      setMeetingState("incall");
      reportJourneyAction("meeting_join", "success");
    } catch {
      reportJourneyAction("meeting_join", "provider_error");
      // Error is already in agoraError
    }
  };

  // Handle leaving (temporary — user can rejoin)
  const handleLeave = async () => {
    await leaveCall();
    setMeetingState("left");
  };

  // Handle rejoin
  const handleRejoin = async () => {
    setPreJoinLoading(true);
    setMeetingState("lobby");
    // Re-fetch token since the old one might have been consumed
    try {
      const res = await meetingApi.getToken(bookingId);
      setSessionInfo(res.data);
      setPreJoinError(null);
    } catch (err) {
      setPreJoinError(err.message || "Cannot rejoin this meeting");
    } finally {
      setPreJoinLoading(false);
    }
  };

  // Handle finish — signal to backend
  const handleFinish = useCallback(async () => {
    if (finishRequest.current) return;
    finishRequest.current = true;
    setFinishing(true);
    let left = !joined;
    try {
      if (joined) {
        await leaveCall();
        left = true;
      }
      const result = await meetingApi.finish(bookingId);
      setFinishedResult(result.data);
      setMeetingState("finished");
    } catch (error) {
      toast.error(error.message || "We couldn’t mark the session as finished. Try again.");
      if (left) setMeetingState("left");
    } finally {
      finishRequest.current = false;
      setFinishing(false);
      setConfirmFinish(false);
    }
  }, [bookingId, joined, leaveCall]);

  // Session ended warning + auto-finish
  useEffect(() => {
    if (!sessionInfo?.booking?.endTime || meetingState !== "incall") return;

    const end = new Date(sessionInfo.booking.endTime).getTime();
    const fiveMinWarning = end - 5 * 60 * 1000;
    const autoEnd = end + 2 * 60 * 1000; // 2 min grace

    const now = Date.now();
    const timers = [];

    if (now < fiveMinWarning) {
      timers.push(
        setTimeout(() => {
          toast.warning("Session ends in 5 minutes", { duration: 8000 });
        }, fiveMinWarning - now)
      );
    }

    if (now < autoEnd) {
      timers.push(
        setTimeout(async () => {
          toast.error("Session has ended — finishing automatically");
          await handleFinish();
        }, autoEnd - now)
      );
    }

    return () => timers.forEach(clearTimeout);
  }, [handleFinish, sessionInfo, meetingState]);

  // Check if session is still within join window
  const isWithinJoinWindow = () => {
    if (!sessionInfo?.booking?.endTime) return false;
    const endPlus30 = new Date(sessionInfo.booking.endTime).getTime() + 30 * 60 * 1000;
    return Date.now() < endPlus30;
  };

  const booking = sessionInfo?.booking;

  function leaveRoom() {
    if (sessionInfo?.role === "mentor") router.push("/mentor/bookings");
    else if (sessionInfo?.role === "mentee") router.push("/mentee/sessions");
    else router.back();
  }

  const finishDialog = confirmFinish && (
    <WorkspaceDialog title="Finish this session?"
      description="Finishing closes the meeting for you. Use Leave if you want to rejoin."
      onClose={() => setConfirmFinish(false)} busy={finishing}>
      <div className={workspace.dialogActions}>
        <button type="button" className={workspace.secondary} disabled={finishing} onClick={() => setConfirmFinish(false)}>Go back</button>
        <button type="button" className={workspace.primary} disabled={finishing} onClick={handleFinish}>
          {finishing ? "Finishing…" : "Finish session"}
        </button>
      </div>
    </WorkspaceDialog>
  );

  if (meetingState === "finished") {
    return (
      <MeetingFrame title={finishedResult?.completed ? "Session complete" : "You’ve finished your session"}
        description={finishedResult?.message || "See your bookings for the latest status."}>
        <div><button type="button" className={workspace.primary} onClick={leaveRoom}>Back to sessions</button></div>
      </MeetingFrame>
    );
  }

  if (meetingState === "left") {
    const canRejoin = isWithinJoinWindow();
    return (
      <MeetingFrame title="You left the meeting" description={canRejoin ? "You can rejoin while the meeting window is open." : "The meeting window has closed."}>
        <div className={workspace.actions}>
          {canRejoin && <button type="button" className={workspace.primary} onClick={handleRejoin}>
            <RotateCcw size={16} aria-hidden="true" /> Rejoin meeting
          </button>}
          <button type="button" className={workspace.secondary} onClick={() => setConfirmFinish(true)}>Finish session</button>
          <button type="button" className={workspace.secondary} onClick={leaveRoom}>Back to sessions</button>
        </div>
        {finishDialog}
      </MeetingFrame>
    );
  }

  if (preJoinLoading) {
    return <MeetingFrame title="Preparing the meeting"><p role="status">Checking access to this session…</p></MeetingFrame>;
  }

  if (preJoinError) {
    return (
      <MeetingFrame title="Can’t join the meeting">
        <p role="alert" className={workspace.muted}>{preJoinError}</p>
        <div><button type="button" className={workspace.secondary} onClick={leaveRoom}><ArrowLeft size={16} aria-hidden="true" /> Go back</button></div>
      </MeetingFrame>
    );
  }

  if (meetingState === "lobby" && !joined) {
    const detail = [booking?.serviceName, booking?.durationMinutes && `${booking.durationMinutes} min`].filter(Boolean).join(" · ");
    return (
      <MeetingFrame title="Ready to join?" description={detail || "Mentoring session"}>
        <div className={styles.participants}>
          <Participant role="Mentor" person={booking?.mentor} />
          <Participant role="Mentee" person={booking?.mentee} />
        </div>
        <p className={workspace.muted}>Your browser may ask for camera and microphone access when you join.</p>
        {agoraError && <p className={workspace.notice} data-tone="error" role="alert">{agoraError}</p>}
        <div className={workspace.actions}>
          <button type="button" className={workspace.primary} onClick={handleJoin} disabled={joining}>
            {joining ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Video size={17} aria-hidden="true" />}
            {joining ? "Connecting…" : "Join meeting"}
          </button>
          <button type="button" className={workspace.secondary} onClick={leaveRoom}>Back to sessions</button>
        </div>
      </MeetingFrame>
    );
  }

  const remote = remoteUsers[0];
  const localPerson = sessionInfo?.role === "mentor" ? booking?.mentor : booking?.mentee;
  const remotePerson = sessionInfo?.role === "mentor" ? booking?.mentee : booking?.mentor;

  return (
    <main className={`${brand.theme} ${workspace.palette} ${styles.call}`}>
      <header className={styles.callHeader}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1>{booking?.serviceName || "Mentoring session"}</h1>
          {connectionState === "CONNECTED" && <span className={`${workspace.badge} items-center gap-1`} data-tone="success">
            <Wifi size={13} aria-hidden="true" /> Live
          </span>}
        </div>
        <SessionTimer endTime={booking?.endTime} />
      </header>

      <div className={styles.stage}>
        <ConnectionBadge state={connectionState} />
        {!remote && <span className={`${workspace.badge} ${styles.waiting}`} role="status" data-tone="warning">
          Waiting for the {sessionInfo?.role === "mentor" ? "mentee" : "mentor"} to join
        </span>}
        <div className={styles.tiles} data-solo={!remote || undefined}>
          {remote && <VideoPlayer key="remote" track={remote.videoTrack} name={remotePerson?.name} profilePic={remotePerson?.profilePicture} />}
          <VideoPlayer key="local" track={localTracks.video} isLocal screenSharing={screenSharing}
            name={localPerson?.name} profilePic={localPerson?.profilePicture} isMuted={!micOn} />
        </div>
      </div>

      <div className={styles.controls} role="group" aria-label="Meeting controls">
        <button type="button" className={workspace.secondary} onClick={toggleMic}
          aria-label={micOn ? "Mute microphone" : "Unmute microphone"} title={micOn ? "Mute microphone" : "Unmute microphone"} data-active={!micOn || undefined}>
          {micOn ? <Mic size={19} aria-hidden="true" /> : <MicOff size={19} aria-hidden="true" />}
        </button>
        <button type="button" className={workspace.secondary} onClick={toggleCamera}
          aria-label={cameraOn ? "Turn off camera" : "Turn on camera"} title={cameraOn ? "Turn off camera" : "Turn on camera"} data-active={!cameraOn || undefined}>
          {cameraOn ? <Video size={19} aria-hidden="true" /> : <VideoOff size={19} aria-hidden="true" />}
        </button>
        <button type="button" className={workspace.secondary} onClick={toggleScreenShare}
          aria-label={screenSharing ? "Stop sharing screen" : "Share screen"} title={screenSharing ? "Stop sharing screen" : "Share screen"} data-active={screenSharing || undefined}>
          {screenSharing ? <MonitorOff size={19} aria-hidden="true" /> : <Monitor size={19} aria-hidden="true" />}
        </button>
        <button type="button" className={workspace.secondary} onClick={handleLeave} disabled={finishing}>
          <LogOut size={16} aria-hidden="true" /> Leave
        </button>
        <button type="button" className={`${workspace.primary} ${styles.finish}`} onClick={() => setConfirmFinish(true)} disabled={finishing}>
          <PhoneOff size={16} aria-hidden="true" /> Finish
        </button>
      </div>
      {finishDialog}
    </main>
  );
}
