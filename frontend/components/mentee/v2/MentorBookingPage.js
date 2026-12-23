"use client";

import { useState, useEffect, useCallback } from "react";
import { v2Api, publicMentorApi } from "../../../lib/api";
import useSocket from "../../../lib/useSocket";
import BookingWizard from "./BookingWizard";
import { toast } from "sonner";
import {
  Loader2,
  Clock,
  Calendar,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

import styles from "../../shared/Workspace.module.css";

function formatSlotTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true, timeZone: "Asia/Kolkata",
  });
}

const indiaDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

const weekdays = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

function formatLocalDate(date) {
  return date.toISOString().slice(0, 10);
}

function generateDates(today, count = 14) {
  const start = new Date(`${indiaDate.format(today)}T12:00:00Z`);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return date;
  });
}

export default function MentorBookingPage({ mentorProfileId, initialMentor, initialServiceId }) {
  const [mentor, setMentor] = useState(initialMentor || null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const requestedService = initialMentor?.services?.find((service) => service.id === initialServiceId);
  const [selectedService, setSelectedService] = useState(requestedService || null);
  const [expandedService, setExpandedService] = useState(requestedService || null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [loading, setLoading] = useState(!initialMentor);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [dateRange] = useState(() => generateDates(new Date()));

  const [slotRevision, setSlotRevision] = useState(0);
  const selectedServiceId = selectedService?.serviceId || selectedService?.id;
  const selectedDateKey = selectedDate ? formatLocalDate(selectedDate) : null;
  const selectedSlotIsAvailable = Boolean(selectedSlot && slots.some((slot) => slot.startTime === selectedSlot.startTime));

  const refreshSlots = useCallback((update) => {
    if (!selectedDateKey || !selectedServiceId) return;
    const start = update?.startTime ? new Date(update.startTime) : null;
    if (start && Number.isFinite(+start) && indiaDate.format(start) !== selectedDateKey) return;
    setSlotRevision((revision) => revision + 1);
  }, [selectedDateKey, selectedServiceId]);

  useSocket(mentorProfileId, refreshSlots, refreshSlots);

  useEffect(() => {
    if (initialMentor) return;
    let active = true;
    publicMentorApi.getMentorProfile(mentorProfileId).then((result) => {
      if (!active) return;
      const profile = result.data?.mentor || result.data;
      const requested = profile?.services?.find((service) => service.id === initialServiceId);
      setMentor(profile);
      setExpandedService(requested || null);
      setSelectedService(requested || null);
      setLoadFailed(!profile);
    }).catch(() => {
      if (active) setLoadFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [initialMentor, initialServiceId, mentorProfileId, attempt]);

  useEffect(() => {
    if (!selectedDateKey || !selectedServiceId) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function fetchSlots() {
      setSlotsLoading(true);
      try {
        const res = await v2Api.getSlots(mentorProfileId, {
          serviceId: selectedServiceId,
          date: selectedDateKey,
        }, { signal });
        if (signal.aborted) return;
        const result = res?.data;
        setSlots(result?.slots || []);
        if (result?.service) {
          setSelectedService((prev) => ({ ...prev, ...result.service }));
        }
      } catch (e) {
        if (!signal.aborted) {
          setSlots([]);
          toast.error(e.message || "Failed to load slots");
        }
      } finally {
        if (!signal.aborted) setSlotsLoading(false);
      }
    }

    void fetchSlots();
    return () => controller.abort();
  }, [mentorProfileId, selectedDateKey, selectedServiceId, slotRevision]);

  const handleServiceToggle = (service) => {
    if (expandedService?.id === service.id) {
      setExpandedService(null);
      setSelectedDate(null);
      return;
    }
    setExpandedService(service);
    setSelectedService(service);
    setSelectedSlot(null);
    setSlots([]);
    setSelectedDate(null);
  };

  const handleDateSelect = (date) => {
    setSelectedDate(date);
    setSelectedSlot(null);
    setSlots([]);
    setSlotsLoading(true);
    setSlotRevision((revision) => revision + 1);
  };

  const handleContinueToBook = () => {
    if (slotsLoading || !selectedSlotIsAvailable || !selectedService) return;
    setWizardOpen(true);
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="animate-spin text-[var(--accent)]" size={32} />
      </div>
    );
  }

  if (loadFailed) {
    return <div className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
      <p role="alert">We couldn’t load bookable sessions.</p>
      <div><button type="button" className={styles.secondary} onClick={() => {
        setLoading(true);
        setAttempt((previous) => previous + 1);
      }}>Try again</button></div>
    </div>;
  }

  const mentorServices = mentor?.services || [];

  // Wizard view
  if (wizardOpen && selectedSlot && selectedService) {
    return (
      <BookingWizard
        mentor={mentor}
        service={selectedService}
        date={selectedDate}
        slot={selectedSlot}
        onBack={() => setWizardOpen(false)}
      />
    );
  }

  const windows = mentor?.availability || [];
  const serviceAvailDates = dateRange.filter((date) => {
    const dated = windows.filter((window) => window.specificDate === formatLocalDate(date));
    const applies = dated.length ? dated : windows.filter((window) => !window.specificDate && window.dayOfWeek === weekdays[date.getUTCDay()]);
    return applies.some((window) => window.services?.some((service) => service.mentorServiceId === selectedService?.id));
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className={`${styles.panel} ${styles.panelPadding}`}>
        <div className="flex items-center gap-3 mb-2">
          <Calendar size={22} className="shrink-0 text-[var(--ink)]" aria-hidden="true" />
          <h2 className="text-2xl font-extrabold text-[var(--ink)]">
            Choose a session and time
          </h2>
        </div>
        <p className="text-sm text-[var(--muted)]">
          Times are shown in India Standard Time.
        </p>
        {initialServiceId && !mentorServices.some((service) => service.id === initialServiceId) && (
          <p className="mt-2 text-sm font-bold" role="status">The selected session is unavailable. Choose another session below.</p>
        )}
      </div>

      {/* Service Accordion Cards */}
      <div className={styles.stack}>
        {!mentorServices.length && <p className={`${styles.panel} ${styles.panelPadding} ${styles.muted}`}>No bookable services are available.</p>}
        {mentorServices.map((svc) => {
          const isExpanded = expandedService?.id === svc.id;
          return (
            <div
              key={svc.id}
              className="border border-[var(--rule)] bg-[var(--surface)] overflow-hidden"
            >
              {/* Service Header */}
              <button
                onClick={() => handleServiceToggle(svc)}
                aria-expanded={isExpanded}
                className="flex w-full items-center justify-between px-5 py-4 hover:bg-[var(--tint)] transition-colors"
              >
                <div className="min-w-0 text-left [overflow-wrap:anywhere]">
                  <h4 className="text-base font-bold text-[var(--ink)]">
                    {svc.label || svc.title}
                  </h4>
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <span className="flex items-center gap-1 text-sm font-bold text-[#214e34]">
                      ₹{svc.price}
                    </span>
                    <span className="flex items-center gap-1 text-sm text-[var(--muted)]">
                      <Clock size={12} /> {svc.durationMinutes || 60} min
                    </span>
                  </div>
                </div>
                {isExpanded ? (
                  <ChevronUp size={20} className="shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown size={20} className="shrink-0" aria-hidden="true" />
                )}
              </button>

              {/* Expanded Content */}
              {isExpanded && (
                <div className={`${styles.panelPadding} border-t border-[var(--rule)] space-y-5`}>
                  {/* Date Selection */}
                  <div>
                    <h5 className="text-sm font-extrabold text-[var(--ink)] mb-3">
                      Select a Date
                    </h5>
                    <div className={styles.workspaceSummary}>
                      {serviceAvailDates.map((date) => {
                          const isSelected =
                            selectedDate &&
                            formatLocalDate(date) === formatLocalDate(selectedDate);
                          return (
                            <button
                              key={formatLocalDate(date)}
                              onClick={() => handleDateSelect(date)}
                              aria-pressed={Boolean(isSelected)}
                              className={`border px-4 py-2.5 text-sm font-bold motion-safe:transition-colors ${
                                isSelected
                                  ? "border-[var(--accent)] bg-[var(--ink)] text-white"
                                  : "border-[var(--rule)] bg-[var(--surface)] text-[var(--ink)]"
                              }`}
                            >
                              {date.toLocaleDateString("en-IN", {
                                month: "short",
                                day: "numeric",
                                weekday: "short", timeZone: "Asia/Kolkata",
                              })}
                            </button>
                          );
                        })}
                      {serviceAvailDates.length === 0 && (
                        <p className="col-span-full text-sm text-[var(--muted)] text-center py-4">
                          No available dates for this service
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Time Slot Selection */}
                  {selectedDate && (
                    <div>
                      <h5 className="text-sm font-extrabold text-[var(--ink)] mb-3">
                        Select a Time Slot
                      </h5>
                      {slotsLoading ? (
                        <div className="flex h-20 items-center justify-center">
                          <Loader2
                            className="animate-spin text-[var(--accent)]"
                            size={24}
                          />
                        </div>
                      ) : slots.length === 0 ? (
                        <p className="text-sm text-[var(--muted)] text-center py-4">
                          No slots available
                        </p>
                      ) : (
                        <div className={styles.workspaceSummary}>
                          {slots.map((slot, idx) => {
                            const isSelected =
                              selectedSlot?.startTime === slot.startTime;
                            return (
                              <button
                                key={`${slot.startTime}-${idx}`}
                                onClick={() => setSelectedSlot(slot)}
                                aria-pressed={isSelected}
                                className={`border py-2.5 text-center text-sm font-bold motion-safe:transition-colors ${
                                  isSelected
                                    ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                                    : "border-[var(--rule)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--tint)]"
                                }`}
                              >
                                {formatSlotTime(slot.startTime)}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {!slotsLoading && selectedSlot && !selectedSlotIsAvailable && (
                    <p className={styles.notice} role="status">That time is no longer available. Choose another time.</p>
                  )}
                  {selectedSlotIsAvailable && (
                    <button type="button" onClick={handleContinueToBook} disabled={slotsLoading} className={`${styles.primary} w-full`}>
                      <Calendar size={16} aria-hidden="true" /> Continue to book
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
