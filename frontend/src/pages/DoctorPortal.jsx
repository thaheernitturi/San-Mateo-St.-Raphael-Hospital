import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./DoctorPortal.css";

const API_BASE = String(import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "");

function buildApiUrl(path) {
  return API_BASE ? `${API_BASE}${path}` : path;
}

const ALLOWED_TIME_SLOTS = [
  { value: "08:00", label: "8 AM" },
  { value: "12:00", label: "12 PM" },
  { value: "16:00", label: "4 PM" },
  { value: "20:00", label: "8 PM" },
];

const ALLOWED_SLOT_VALUES = new Set(ALLOWED_TIME_SLOTS.map((s) => s.value));

function formatSlotLabel(slot) {
  const raw = String(slot || "").trim().toUpperCase();
  const map = {
    "08:00": "8 AM",
    "8:00": "8 AM",
    "8 AM": "8 AM",
    "08:00 AM": "8 AM",
    "12:00": "12 PM",
    "12 PM": "12 PM",
    "12:00 PM": "12 PM",
    "16:00": "4 PM",
    "4 PM": "4 PM",
    "04:00 PM": "4 PM",
    "20:00": "8 PM",
    "8 PM": "8 PM",
    "08:00 PM": "8 PM",
  };
  return map[raw] || slot;
}

function normalizeSlotValue(slot) {
  const raw = String(slot || "").trim().toUpperCase();
  const map = {
    "08:00": "08:00",
    "8:00": "08:00",
    "8 AM": "08:00",
    "08:00 AM": "08:00",
    "12:00": "12:00",
    "12 PM": "12:00",
    "12:00 PM": "12:00",
    "16:00": "16:00",
    "4 PM": "16:00",
    "04:00 PM": "16:00",
    "20:00": "20:00",
    "8 PM": "20:00",
    "08:00 PM": "20:00",
  };
  const normalized = map[raw];
  return ALLOWED_SLOT_VALUES.has(normalized) ? normalized : "08:00";
}

export default function DoctorPortal({ token: propToken, user: propUser, onLogout }) {
  const { token: ctxToken, user: ctxUser, logout } = useAuth();
  const navigate = useNavigate();

  const token = propToken || ctxToken || localStorage.getItem("hospital_token") || "";
  const user = propUser || ctxUser || null;

  const [appointments, setAppointments] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [statusFilter, setStatusFilter] = useState("confirmed");
  const [dateFilter, setDateFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [acknowledgingId, setAcknowledgingId] = useState("");
  const [feedback, setFeedback] = useState("");

  const [diagnosis, setDiagnosis] = useState("");
  const [clinicalAdvice, setClinicalAdvice] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [instructions, setInstructions] = useState("");
  const [medications, setMedications] = useState([]);
  const [newMedName, setNewMedName] = useState("");
  const [newMedDosage, setNewMedDosage] = useState("");
  const [newMedTime, setNewMedTime] = useState("08:00");

  const selectedAppointment = useMemo(
    () => appointments.find((a) => a._id === selectedId) || appointments[0] || null,
    [appointments, selectedId]
  );

  useEffect(() => {
    fetchSchedule();
    fetchEscalations();
  }, [statusFilter, dateFilter, token]);

  useEffect(() => {
    if (!selectedAppointment) {
      setDiagnosis("");
      setClinicalAdvice("");
      setFollowUpDate("");
      setInstructions("");
      setMedications([]);
      return;
    }

    setDiagnosis(selectedAppointment.consultationNotes?.diagnosis || "");
    setClinicalAdvice(selectedAppointment.consultationNotes?.clinicalAdvice || "");
    setFollowUpDate(selectedAppointment.consultationNotes?.followUpDate || "");
    setInstructions(selectedAppointment.activeCarePlan?.instructions || "");
    const existingMeds = Array.isArray(selectedAppointment.activeCarePlan?.medications)
      ? selectedAppointment.activeCarePlan.medications.map((m) => {
          const rawSlots =
            Array.isArray(m.timesOfDay) && m.timesOfDay.length > 0
              ? m.timesOfDay
              : m.scheduledTime
              ? [m.scheduledTime]
              : ["08:00"];
          const validSlots = [...new Set(rawSlots.map(normalizeSlotValue))];
          return {
            name: m.name,
            dosage: m.dosage || "As directed",
            timesOfDay: validSlots,
          };
        })
      : [];
    setMedications(existingMeds);
    setFeedback("");
  }, [selectedAppointment?._id]);

  function handleLogout() {
    logout();
    if (typeof onLogout === "function") {
      onLogout();
    }
    navigate("/", { replace: true });
  }

  async function fetchEscalations() {
    if (!token) return;
    try {
      const res = await fetch(buildApiUrl("/api/doctor/escalations"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        const list = Array.isArray(data.queue)
          ? data.queue
          : Array.isArray(data.escalations)
          ? data.escalations
          : [];
        setAlerts(list);
      }
    } catch {
      // ignore transient alert fetch error
    }
  }

  async function fetchSchedule() {
    if (!token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (dateFilter) params.set("date", dateFilter);

      const res = await fetch(
        buildApiUrl(`/api/doctor/schedule?${params.toString()}`),
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Failed to load schedule");
      }

      const list = Array.isArray(data.appointments) ? data.appointments : [];
      setAppointments(list);
      if (list.length > 0) {
        setSelectedId((prev) => (list.some((a) => a._id === prev) ? prev : list[0]._id));
      } else {
        setSelectedId("");
      }
    } catch (err) {
      setFeedback(err.message || "Failed to load schedule");
    } finally {
      setLoading(false);
    }
  }

  async function handleMarkReviewDone(vitalId) {
    if (!token || !vitalId) return;
    setAcknowledgingId(vitalId);
    setFeedback("");

    try {
      const res = await fetch(
        buildApiUrl(`/api/doctor/vitals/${vitalId}/acknowledge`),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            doctorNote: "Reviewed vitals alert",
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Failed to mark review as done");
      }

      await Promise.all([fetchEscalations(), fetchSchedule()]);
      setFeedback("Vitals review marked as done.");
    } catch (err) {
      setFeedback(err.message || "Error marking vitals review as done");
    } finally {
      setAcknowledgingId("");
    }
  }

  function handleAddMedication() {
    const trimmedName = newMedName.trim();
    if (!trimmedName) return;
    const slotValue = normalizeSlotValue(newMedTime);

    setMedications((prev) => {
      const existingIndex = prev.findIndex(
        (m) => m.name.toLowerCase() === trimmedName.toLowerCase()
      );
      if (existingIndex !== -1) {
        return prev.map((item, idx) => {
          if (idx !== existingIndex) return item;
          const mergedSlots = Array.from(
            new Set([...(item.timesOfDay || []), slotValue])
          );
          return {
            ...item,
            dosage: newMedDosage.trim() || item.dosage || "As directed",
            timesOfDay: mergedSlots,
          };
        });
      }

      return [
        ...prev,
        {
          name: trimmedName,
          dosage: newMedDosage.trim() || "As directed",
          timesOfDay: [slotValue],
        },
      ];
    });

    setNewMedName("");
    setNewMedDosage("");
  }

  function handleRemoveMedication(index) {
    setMedications((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveConsultation(e) {
    e.preventDefault();
    if (!selectedAppointment) return;
    setSaving(true);
    setFeedback("");

    const sanitizedMedications = medications
      .filter((m) => String(m.name || "").trim())
      .map((m) => {
        const slots = Array.from(
          new Set(
            (Array.isArray(m.timesOfDay) && m.timesOfDay.length > 0
              ? m.timesOfDay
              : [m.scheduledTime || "08:00"]
            ).map(normalizeSlotValue)
          )
        );
        return {
          name: String(m.name).trim(),
          dosage: String(m.dosage || "As directed").trim(),
          timesOfDay: slots,
        };
      });

    try {
      const res = await fetch(
        buildApiUrl(
          `/api/doctor/appointments/${selectedAppointment._id}/complete`
        ),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            diagnosis,
            clinicalAdvice,
            followUpDate,
            instructions,
            medications: sanitizedMedications,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Unable to save consultation");
      }

      setFeedback("Consultation saved and patient care plan synced.");
      await Promise.all([fetchSchedule(), fetchEscalations()]);
    } catch (err) {
      setFeedback(err.message || "Network error while saving consultation");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="doc-portal-shell">
      <header className="doc-portal-header">
        <div>
          <span className="doc-eyebrow">San Mateo St. Raphael</span>
          <h1 className="doc-title">{user?.name || "Physician Dashboard"}</h1>
        </div>

        <div className="doc-header-controls">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="doc-input doc-date-input"
            aria-label="Filter by date"
          />

          <div className="doc-filter-pills">
            {["confirmed", "completed", "all"].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`doc-pill ${statusFilter === tab ? "is-active" : ""}`}
              >
                {tab === "confirmed" ? "Upcoming" : tab === "completed" ? "Completed" : "All"}
              </button>
            ))}
          </div>

          <button type="button" onClick={handleLogout} className="doc-logout-btn">
            Logout
          </button>
        </div>
      </header>

      {alerts.length > 0 && (
        <section className="doc-alerts-panel">
          <div className="doc-panel-head">
            <h2>Vitals Alerts</h2>
            <span className="doc-count-badge">{alerts.length}</span>
          </div>
          <div className="doc-alerts-list">
            {alerts.map((alert) => (
              <div key={alert._id} className="doc-alert-row">
                <div>
                  <strong>{alert.patientId?.name || "Patient"}</strong> ·{" "}
                  <span>{alert.escalationReason}</span>
                </div>
                <button
                  type="button"
                  disabled={acknowledgingId === alert._id}
                  onClick={() => handleMarkReviewDone(alert._id)}
                  className="doc-secondary-btn"
                >
                  {acknowledgingId === alert._id ? "Updating..." : "Mark review is done"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="doc-workspace-grid">
        <aside className="doc-queue-panel">
          <div className="doc-panel-head">
            <h2>Appointment Queue</h2>
            <span className="doc-count-badge">{appointments.length}</span>
          </div>

          {loading ? (
            <p className="doc-muted">Loading schedule...</p>
          ) : appointments.length === 0 ? (
            <p className="doc-muted">No appointments match this filter.</p>
          ) : (
            <div className="doc-queue-list">
              {appointments.map((apt) => {
                const isSelected = selectedAppointment?._id === apt._id;
                return (
                  <button
                    key={apt._id}
                    type="button"
                    onClick={() => setSelectedId(apt._id)}
                    className={`doc-queue-card ${isSelected ? "is-selected" : ""}`}
                  >
                    <div className="doc-queue-top">
                      <strong>{apt.patientId?.name || "Patient"}</strong>
                      {apt.hasUnacknowledgedAlert && (
                        <span className="doc-alert-tag">Vitals Alert</span>
                      )}
                    </div>
                    <span className="doc-queue-meta">
                      {apt.appointmentDate} · {apt.timeSlot}
                    </span>
                    <span className="doc-queue-reason">
                      {apt.reason || "Clinical Follow-Up"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <section className="doc-detail-panel">
          {!selectedAppointment ? (
            <div className="doc-empty-state">
              <p className="doc-muted">
                Select an appointment to review vitals, record consultation notes, and update care plans.
              </p>
            </div>
          ) : (
            <>
              <div className="doc-patient-banner">
                <div>
                  <span className="doc-eyebrow">{selectedAppointment.department || "Clinical Care"}</span>
                  <h2>{selectedAppointment.patientId?.name}</h2>
                  <p className="doc-muted">
                    {selectedAppointment.patientId?.email} · {selectedAppointment.appointmentDate} at{" "}
                    {selectedAppointment.timeSlot}
                  </p>
                </div>
                <span className={`doc-status-chip is-${selectedAppointment.status}`}>
                  {selectedAppointment.status}
                </span>
              </div>

              <div className="doc-vitals-strip">
                <h3>Recent Vitals</h3>
                {selectedAppointment.patientVitals?.length > 0 ? (
                  <div className="doc-vitals-grid">
                    {selectedAppointment.patientVitals.map((v) => {
                      const flagged =
                        ["alert", "critical", "escalation"].includes(v.flag) &&
                        !v.acknowledged &&
                        !v.reviewed;
                      return (
                        <div
                          key={v._id}
                          className={`doc-vital-tile ${flagged ? "is-alert" : ""}`}
                        >
                          <span className="doc-vital-date">
                            {new Date(v.recordedAt || v.createdAt).toLocaleDateString()}
                          </span>
                          <strong>
                            BP: {v.systolic ?? "--"}/{v.diastolic ?? "--"} mmHg
                          </strong>
                          <span>Fasting: {v.fastingSugar ?? "--"} mg/dL</span>
                          <span>Post-Meal: {v.postMealSugar ?? "--"} mg/dL</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="doc-muted">No recent vitals recorded.</p>
                )}
              </div>

              <form onSubmit={handleSaveConsultation} className="doc-consult-form">
                <h3>Consultation &amp; Care Plan</h3>

                <label className="doc-label">
                  Diagnosis
                  <input
                    type="text"
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="Clinical assessment or diagnosis"
                    className="doc-input"
                  />
                </label>

                <label className="doc-label">
                  Clinical Advice
                  <textarea
                    rows={2}
                    value={clinicalAdvice}
                    onChange={(e) => setClinicalAdvice(e.target.value)}
                    placeholder="Post-visit guidance and precautions"
                    className="doc-input"
                  />
                </label>

                <label className="doc-label">
                  Care Plan Instructions
                  <textarea
                    rows={2}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Diet, lifestyle, or monitoring routine"
                    className="doc-input"
                  />
                </label>

                <div className="doc-med-editor">
                  <span className="doc-label-text">Care Plan Medications</span>

                  <div className="doc-med-add-row">
                    <input
                      type="text"
                      value={newMedName}
                      onChange={(e) => setNewMedName(e.target.value)}
                      placeholder="Medication name"
                      className="doc-input"
                    />
                    <input
                      type="text"
                      value={newMedDosage}
                      onChange={(e) => setNewMedDosage(e.target.value)}
                      placeholder="Dosage (e.g., 10mg)"
                      className="doc-input"
                    />
                    <select
                      value={newMedTime}
                      onChange={(e) => setNewMedTime(e.target.value)}
                      className="doc-input"
                      aria-label="Medication time slot"
                    >
                      {ALLOWED_TIME_SLOTS.map((slot) => (
                        <option key={slot.value} value={slot.value}>
                          {slot.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddMedication}
                      className="doc-secondary-btn"
                    >
                      Add
                    </button>
                  </div>

                  {medications.length > 0 && (
                    <ul className="doc-med-list">
                      {medications.map((med, idx) => {
                        const slotsText = (med.timesOfDay || [])
                          .map(formatSlotLabel)
                          .join(", ");
                        return (
                          <li key={`${med.name}-${idx}`} className="doc-med-item">
                            <span>
                              <strong>{med.name}</strong> · {med.dosage} ({slotsText})
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveMedication(idx)}
                              className="doc-remove-btn"
                            >
                              Remove
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <label className="doc-label">
                  Follow-Up Date
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="doc-input doc-date-input"
                  />
                </label>

                {feedback && <p className="doc-feedback">{feedback}</p>}

                <button type="submit" disabled={saving} className="doc-primary-btn">
                  {saving ? "Saving..." : "Complete Consultation & Sync Care Plan"}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
