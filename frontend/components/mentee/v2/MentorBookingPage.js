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
    hour12: true,
  });
}

function formatLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function generateDates(startDate, count = 14) {
  const dates = [];
  const d = new Date(startDate);
  for (let i = 0; i < count; i++) {
    dates.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return dates;
}

export default function MentorBookingPage({ mentorProfileId }) {
  const [mentor, setMentor] = useState(null);
  const [mentorServices, setMentorServices] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [expandedService, setExpandedService] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [dateRange] = useState(() => generateDates(new Date()));
  const [availableDates, setAvailableDates] = useState([]);

  const [slotRevision, setSlotRevision] = useState(0);
  const selectedServiceId = selectedService?.serviceId || selectedService?.id;
  const selectedDateKey = selectedDate ? formatLocalDate(selectedDate) : null;

  const refreshSlots = useCallback((update) => {
    if (!selectedDateKey || !selectedServiceId) return;
    if (update && update.startTime.slice(0, 10) !== selectedDateKey) return;
    setSlotRevision((revision) => revision + 1);
  }, [selectedDateKey, selectedServiceId]);

  useSocket(mentorProfileId, refreshSlots, refreshSlots);

  useEffect(() => {
    loadServices();
  }, [mentorProfileId]);

  const loadServices = async () => {
    try {
      const res = await publicMentorApi.getMentorProfile(mentorProfileId);
      const data = res?.data?.mentor || res?.data;
      setMentor(data);
      const services = data?.services || [];
      setMentorServices(services);

      // Compute available dates per service from availability data
      if (data?.availability) {
        const dates = data.availability
          .filter((a) => a.specificDate)
          .map((a) => a.specificDate);
        setAvailableDates([...new Set(dates)]);
      }
    } catch (e) {
      toast.error("Failed to load mentor services");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedDateKey || !selectedServiceId) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function fetchSlots() {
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
    if (!selectedSlot || !selectedService) return;
    setWizardOpen(true);
  };

  // Filter dates that have availability for the selected service
  const getServiceAvailableDates = () => {
    if (!mentor?.availability || !selectedService) return [];
    return mentor.availability
      .filter(
        (a) =>
          a.specificDate &&
          a.services?.some((s) => s.mentorServiceId === selectedService.id),
      )
      .map((a) => a.specificDate);
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="animate-spin text-[var(--accent)]" size={32} />
      </div>
    );
  }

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

  const serviceAvailDates = getServiceAvailableDates();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className={`${styles.panel} ${styles.panelPadding}`}>
        <div className="flex items-center gap-3 mb-2">
          <Calendar size={22} className="text-[var(--ink)]" />
          <h2 className="text-2xl font-extrabold text-[var(--ink)]">
            Book a Session
          </h2>
        </div>
        <p className="text-sm text-[var(--muted)]">
          Select a service to view available dates and time slots
        </p>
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
                <div className="text-left">
                  <h4 className="text-base font-bold text-[var(--ink)]">
                    {svc.label || svc.title}
                  </h4>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="flex items-center gap-1 text-sm font-bold text-[#214e34]">
                      ₹{svc.price}
                    </span>
                    <span className="flex items-center gap-1 text-sm text-[var(--muted)]">
                      <Clock size={12} /> {svc.durationMinutes || 60} min
                    </span>
                  </div>
                </div>
                {isExpanded ? (
                  <ChevronUp size={20} />
                ) : (
                  <ChevronDown size={20} />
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
                      {dateRange
                        .filter((date) => {
                          const dateStr = formatLocalDate(date);
                          return serviceAvailDates.includes(dateStr);
                        })
                        .map((date) => {
                          const isSelected =
                            selectedDate &&
                            date.toDateString() === selectedDate.toDateString();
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
                                weekday: "short",
                              })}
                            </button>
                          );
                        })}
                      {dateRange.filter((d) =>
                        serviceAvailDates.includes(formatLocalDate(d)),
                      ).length === 0 && (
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
                                    ? "border-[#22C55E] bg-[var(--ink)] text-white"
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

                  {/* Continue Button */}
                  {selectedSlot && (
                    <button
                      onClick={handleContinueToBook}
                      className="w-full flex items-center justify-center gap-2 border border-[var(--rule)] bg-[var(--ink)] py-3 text-sm font-bold text-white motion-safe:transition-colors "

                    >
                      <Calendar size={16} />
                      Continue to Book Session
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
