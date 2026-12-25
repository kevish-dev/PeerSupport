"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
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

function SessionTimer({ endTime, closesAt, clockOffset }) {
  const [now, setNow] = useState(() => Date.now() + clockOffset);

  useEffect(() => {
    const tick = () => setNow(Date.now() + clockOffset);
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [clockOffset]);

  const end = Date.parse(endTime);
  const wrapUp = now >= end;
  const seconds = Math.max(0, Math.ceil(((wrapUp ? Date.parse(closesAt) : end) - now) / 1000));
  const remaining = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div className={`${workspace.badge} items-center gap-1.5 font-mono`}
      data-tone={wrapUp || seconds < 300 ? "warning" : undefined}>
      <Clock size={14} aria-hidden="true" /><span>{wrapUp ? `Wrap-up ${remaining}` : remaining}</span>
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
  const [meetingState, setMeetingState] = useState("lobby");
  const [finishing, setFinishing] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [finishedResult, setFinishedResult] = useState(null);
  const finishRequest = useRef(false);
  const roomClosing = useRef(false);
  const canFinish = sessionInfo?.role === "mentor";
  const hasRoom = Boolean(sessionInfo?.booking);
  const booking = sessionInfo?.booking;
  const clockOffset = sessionInfo?.clockOffset ?? 0;
  const opensAt = Date.parse(booking?.opensAt);
  const scheduledEnd = Date.parse(booking?.endTime);
  const closesAt = Date.parse(booking?.closesAt);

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

  const showCompleted = useCallback((message) => {
    if (roomClosing.current) return;
    roomClosing.current = true;
    void leaveCall().catch(() => {});
    setConfirmFinish(false);
    setFinishedResult({ completed: true, message });
    setMeetingState("finished");
  }, [leaveCall]);

  const loadRoom = useCallback(async () => {
    const { data } = await meetingApi.getStatus(bookingId);
    setSessionInfo({ ...data, clockOffset: data.serverTime - Date.now() });
    if (data.status === "COMPLETED") {
      showCompleted("This session has already ended.");
      return;
    }
    if (!["CONFIRMED", "IN_PROGRESS"].includes(data.status)) {
      setPreJoinError(`Cannot join this meeting. Booking status is ${data.status}.`);
      return;
    }
    if (data.serverTime < Date.parse(data.booking.opensAt)) {
      const minutes = Math.ceil((Date.parse(data.booking.opensAt) - data.serverTime) / 60_000);
      setPreJoinError(`Meeting room opens in ${minutes} minutes.`);
    }
  }, [bookingId, showCompleted]);

  useEffect(() => {
    loadRoom().catch((err) => {
      setPreJoinError(err.message || "Cannot access this meeting");
    }).finally(() => setPreJoinLoading(false));
  }, [loadRoom]);

  const handleJoin = async () => {
    try {
      const data = await join();
      if (!data || roomClosing.current) return;
      setSessionInfo(data);
      setMeetingState("incall");
      reportJourneyAction("meeting_join", "success");
    } catch {
      reportJourneyAction("meeting_join", "provider_error");
    }
  };

  const handleLeave = () => {
    // Media tracks are closed immediately, even if leaving Agora takes longer.
    void leaveCall().catch(() => {});
    if (!roomClosing.current) setMeetingState("left");
  };

  const handleRejoin = async () => {
    setPreJoinLoading(true);
    setPreJoinError(null);
    setMeetingState("lobby");
    try {
      await loadRoom();
    } catch (err) {
      setPreJoinError(err.message || "Cannot rejoin this meeting");
    } finally {
      setPreJoinLoading(false);
    }
  };

  const handleFinish = async () => {
    if (!canFinish || finishRequest.current || roomClosing.current) return;
    finishRequest.current = true;
    setFinishing(true);
    try {
      const { data } = await meetingApi.finish(bookingId);
      if (!data.completed) throw new Error(data.message);
      showCompleted(data.message);
    } catch (error) {
      if (!roomClosing.current) {
        toast.error(error.message || "We couldn’t finish the session. Try again.");
      }
    } finally {
      finishRequest.current = false;
      setFinishing(false);
      setConfirmFinish(false);
    }
  };

  const remoteCount = remoteUsers.length;
  useEffect(() => {
    if (!hasRoom || preJoinError || !["lobby", "incall", "left"].includes(meetingState)) return;

    const request = new AbortController();
    let checking = false;
    const checkStatus = async () => {
      if (checking || request.signal.aborted || roomClosing.current) return;
      checking = true;
      try {
        const { data } = await meetingApi.getStatus(bookingId, { summary: true, signal: request.signal });
        if (!request.signal.aborted && data.status === "COMPLETED") {
          showCompleted("The session is complete and the call has ended.");
        }
      } catch {
        // The next check or the wrap-up timer can still close the room.
      } finally {
        checking = false;
      }
    };

    // Check immediately when the other participant connects or leaves Agora.
    void checkStatus();
    const interval = setInterval(checkStatus, 5_000);
    document.addEventListener("visibilitychange", checkStatus);
    return () => {
      request.abort();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", checkStatus);
    };
  }, [bookingId, hasRoom, meetingState, preJoinError, remoteCount, showCompleted]);

  const closeAutomatically = useCallback(async () => {
    if (roomClosing.current) return;
    roomClosing.current = true;
    setConfirmFinish(false);
    setMeetingState("closing");
    toast.dismiss(`meeting-wrap-up-${bookingId}`);
    void leaveCall().catch(() => {});

    const request = new AbortController();
    const requestTimeout = setTimeout(() => request.abort(), 8_000);
    try {
      const { data } = await meetingApi.closeExpired(bookingId, { signal: request.signal });
      setFinishedResult(data);
    } catch {
      setFinishedResult({ completed: false, message: "The meeting window closed. Check your sessions for the booking status." });
    } finally {
      clearTimeout(requestTimeout);
      setMeetingState("finished");
    }
  }, [bookingId, leaveCall]);

  useEffect(() => {
    if (!Number.isFinite(closesAt) || preJoinError || ["closing", "finished"].includes(meetingState)) return;

    const serverNow = () => Date.now() + clockOffset;
    let closeTimer;
    const closeWhenDue = () => {
      clearTimeout(closeTimer);
      const remaining = closesAt - serverNow();
      if (remaining <= 0) void closeAutomatically();
      else closeTimer = setTimeout(closeWhenDue, remaining);
    };
    closeWhenDue();
    document.addEventListener("visibilitychange", closeWhenDue);

    const timers = [];

    if (meetingState === "incall" && serverNow() < closesAt) {
      const warnAt = scheduledEnd - 5 * 60_000;
      if (serverNow() < warnAt) {
        timers.push(setTimeout(() => {
          if (serverNow() < scheduledEnd) toast.warning("Session ends in 5 minutes");
        }, warnAt - serverNow()));
      }

      timers.push(setTimeout(() => {
        const remaining = closesAt - serverNow();
        if (roomClosing.current || remaining <= 0) return;
        const minutes = Math.ceil(remaining / 60_000);
        toast.warning("Wrap-up time", {
          id: `meeting-wrap-up-${bookingId}`,
          description: `Your scheduled time is up. You have up to ${minutes} ${minutes === 1 ? "minute" : "minutes"} to wrap up before the call closes automatically.`,
          duration: 12_000,
        });
      }, Math.max(0, scheduledEnd - serverNow())));
    }

    return () => {
      clearTimeout(closeTimer);
      timers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", closeWhenDue);
      toast.dismiss(`meeting-wrap-up-${bookingId}`);
    };
  }, [bookingId, closesAt, scheduledEnd, clockOffset, meetingState, preJoinError, closeAutomatically]);

  function leaveRoom() {
    if (sessionInfo?.role === "mentor") router.push("/mentor/bookings");
    else if (sessionInfo?.role === "mentee") router.push("/mentee/sessions");
    else router.back();
  }

  const finishDialog = canFinish && confirmFinish && (
    <WorkspaceDialog title="Finish this session?"
      description="This ends the call for both participants and marks the booking as completed."
      onClose={() => setConfirmFinish(false)} busy={finishing}>
      <div className={workspace.dialogActions}>
        <button type="button" className={workspace.secondary} disabled={finishing} onClick={() => setConfirmFinish(false)}>Go back</button>
        <button type="button" className={workspace.primary} disabled={finishing} onClick={handleFinish}>
          {finishing ? "Finishing…" : "Finish session"}
        </button>
      </div>
    </WorkspaceDialog>
  );

  if (meetingState === "closing") {
    return <MeetingFrame title="Session ended"><p role="status">Updating your booking…</p></MeetingFrame>;
  }

  if (meetingState === "finished") {
    const feedbackPage = canFinish ? "/mentor/bookings" : "/mentee/sessions";
    const hasFeedbackAction = finishedResult?.completed && Boolean(sessionInfo?.role);
    return (
      <MeetingFrame title={finishedResult?.completed ? "Session complete" : "Session ended"}
        description={finishedResult?.message || "See your bookings for the latest status."}>
        <div className={workspace.actions}>
          {hasFeedbackAction && (
            <button type="button" className={workspace.primary}
              onClick={() => router.push(`${feedbackPage}?feedback=${encodeURIComponent(bookingId)}`)}>
              {canFinish ? "Write feedback" : "View feedback status"}
            </button>
          )}
          <button type="button" className={hasFeedbackAction ? workspace.secondary : workspace.primary}
            onClick={leaveRoom}>Back to sessions</button>
        </div>
      </MeetingFrame>
    );
  }

  if (meetingState === "left") {
    const now = Date.now() + clockOffset;
    const canRejoin = now >= opensAt && now < closesAt;
    return (
      <MeetingFrame title="You left the meeting" description={canRejoin ? "You can rejoin while the meeting window is open." : "The meeting window has closed."}>
        <div className={workspace.actions}>
          {canRejoin && <button type="button" className={workspace.primary} onClick={handleRejoin}>
            <RotateCcw size={16} aria-hidden="true" /> Rejoin meeting
          </button>}
          {canFinish && <button type="button" className={workspace.secondary} onClick={() => setConfirmFinish(true)}>
            Finish session
          </button>}
          <button type="button" className={workspace.secondary} onClick={leaveRoom}>Back to sessions</button>
        </div>
        {finishDialog}
      </MeetingFrame>
    );
  }

  if (preJoinLoading) {
    return <MeetingFrame title="Preparing the meeting"><LoadingSkeleton kind="call" label="Checking access to this session" /></MeetingFrame>;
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
        <SessionTimer endTime={booking.endTime} closesAt={booking.closesAt} clockOffset={clockOffset} />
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
        {canFinish && <button type="button" className={`${workspace.primary} ${styles.finish}`} onClick={() => setConfirmFinish(true)} disabled={finishing}>
          <PhoneOff size={16} aria-hidden="true" /> Finish
        </button>}
      </div>
      {finishDialog}
    </main>
  );
}
