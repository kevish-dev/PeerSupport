"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useState, useEffect, useCallback } from "react";
import { Plus, Edit2, Clock, Timer } from "lucide-react";
import { mentorServiceApi } from "../../../lib/api";
import { toast } from "sonner";
import WorkspaceDialog from "../../../components/shared/WorkspaceDialog";
import { OnboardingField as Field } from "../../../components/onboarding/OnboardingFlow";
import styles from "../../../components/shared/Workspace.module.css";

const DURATION_OPTIONS = [
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 45, label: "45 min" },
  { value: 60, label: "60 min" },
];

const BUFFER_OPTIONS = [
  { value: 0, label: "None" },
  { value: 5, label: "5 min" },
  { value: 10, label: "10 min" },
  { value: 15, label: "15 min" },
];

const EMPTY_FORM = {
  title: "",
  description: "",
  price: "",
  durationMinutes: 30,
  bufferMinutes: 0,
};

export default function ServicesSection() {
  const [services, setServices] = useState([]);
  const [ranges, setRanges] = useState([{ min: 50, max: 2000 }]);
  const priceHelp = ranges.map(({ min, max }) => `₹${min}–₹${max}`).join(" or ");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const loadServices = useCallback(async () => {
    try {
      const res = await mentorServiceApi.getMine();
      setServices(res.data?.services || []);
      if (res.data?.priceRanges?.length) setRanges(res.data.priceRanges);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const openCreate = () => {
    setEditingService(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEdit = (svc) => {
    setEditingService(svc);
    setForm({
      title: svc.title || "",
      description: svc.description || "",
      price: svc.price || "",
      durationMinutes: svc.durationMinutes || 30,
      bufferMinutes: svc.bufferMinutes || 0,
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingService(null);
    setForm(EMPTY_FORM);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (saving) return;
    if (!form.title.trim()) return toast.error("Title is required");
    const price = Number(form.price);
    if (!ranges.some(({ min, max }) => price >= min && price <= max) || Math.round(price * 100) / 100 !== price) {
      return toast.error(`Enter ${priceHelp} with up to two decimal places.`);
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        price,
        durationMinutes: form.durationMinutes,
        bufferMinutes: form.bufferMinutes,
      };

      if (editingService) {
        await mentorServiceApi.update(editingService.id, payload);
        toast.success("Service updated!");
      } else {
        await mentorServiceApi.create(payload);
        toast.success("Service created!");
      }
      closeModal();
      await loadServices();
    } catch (e) {
      toast.error(e.message || "Failed to save service");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (svc) => {
    setTogglingId(svc.id);
    try {
      await mentorServiceApi.toggle(svc.id);
      await loadServices();
    } catch (e) {
      toast.error(e.message || "Failed to toggle service");
    } finally {
      setTogglingId(null);
    }
  };

  const field = (name, parse = (value) => value) => ({
    value: form[name],
    onChange: (event) => {
      const value = parse(event.target.value);
      setForm((current) => ({ ...current, [name]: value }));
    },
  });

  if (loading) return <LoadingSkeleton kind="offerings" label="Loading your services" />;
  if (loadFailed) return (
    <div className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
      <p role="alert">We couldn’t load your services.</p>
      <div><button type="button" className={styles.secondary} onClick={loadServices}>Try again</button></div>
    </div>
  );

  return (
    <section aria-labelledby="mentor-services-heading">
      <div className={styles.serviceHeader}>
        <h2 className={styles.sectionTitle} id="mentor-services-heading">Bookable services</h2>
        <button type="button" className={styles.primary} onClick={openCreate}><Plus size={17} aria-hidden="true" /> Add a service</button>
      </div>

      {!services.length && (
        <div className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
          <strong>No services yet</strong>
          <p className={styles.muted}>Create a service before adding it to your booking hours.</p>
        </div>
      )}

      <div className={styles.serviceGrid}>
        {services.map((service) => (
          <article key={service.id} className={`${styles.panel} ${styles.panelPadding} ${styles.stack} ${styles.serviceCard}`}>
            <h3 className={styles.sectionTitle}>{service.title}</h3>
            <p className={styles.muted}>{service.description || "No description added."}</p>
            <div className={styles.serviceMeta}>
              <strong>₹{new Intl.NumberFormat("en-IN").format(service.price)}</strong>
              <span className="inline-flex items-center gap-1"><Clock size={15} aria-hidden="true" /> {service.durationMinutes} min</span>
              {service.bufferMinutes > 0 && (
                <span className="inline-flex items-center gap-1"><Timer size={15} aria-hidden="true" /> {service.bufferMinutes} min buffer</span>
              )}
            </div>
            <div className={styles.serviceFooter}>
              <button type="button" role="switch" aria-checked={service.isActive}
                aria-label={`Bookings for ${service.title}`}
                disabled={togglingId !== null}
                onClick={() => handleToggle(service)}
                className={service.isActive ? styles.primary : styles.secondary}>
                {service.isActive ? "Active" : "Inactive"}
              </button>
              <button type="button" onClick={() => openEdit(service)} className={styles.secondary} aria-label={`Edit ${service.title}`}>
                <Edit2 size={15} aria-hidden="true" /> Edit
              </button>
            </div>
          </article>
        ))}
      </div>

      {showModal && (
        <WorkspaceDialog title={editingService ? "Edit service" : "Add a service"} onClose={closeModal} busy={saving}>
          <form onSubmit={handleSave}>
            <fieldset className={`${styles.dialogBody} ${styles.stack}`} disabled={saving}>
              <Field label="Service title" placeholder="E.g. Mock interview" required {...field("title")} />
              <Field label="Description (optional)" as="textarea" rows={3} {...field("description")} />
              <Field label="Price in ₹" type="number" min={ranges[0].min} max={ranges[ranges.length - 1].max} step="0.01" required {...field("price")} />
              <p className={styles.muted}>
                {priceHelp}. {ranges.length > 1 && "Low-price services are publicly bookable and may incur real charges."}
              </p>
              <div className={styles.profileFields}>
                <Field label="Session duration" as="select" {...field("durationMinutes", Number)}>
                  {DURATION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </Field>
                <Field label="Buffer between sessions" as="select" {...field("bufferMinutes", Number)}>
                  {BUFFER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </Field>
              </div>
            </fieldset>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.secondary} onClick={closeModal} disabled={saving}>Cancel</button>
              <button type="submit" className={styles.primary} disabled={saving}>
                {saving ? "Saving…" : editingService ? "Save changes" : "Create service"}
              </button>
            </div>
          </form>
        </WorkspaceDialog>
      )}
    </section>
  );
}
