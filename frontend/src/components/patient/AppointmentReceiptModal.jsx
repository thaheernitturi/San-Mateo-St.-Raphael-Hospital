import { useEffect, useState } from "react";

const FALLBACK_SLOTS = [
  "09:00 AM",
  "09:30 AM",
  "10:00 AM",
  "10:30 AM",
  "11:00 AM",
  "02:00 PM",
  "02:30 PM",
  "03:00 PM",
  "03:30 PM",
  "04:00 PM",
];

export default function AppointmentReceiptModal({
  appointment,
  carePlan,
  token,
  onClose,
  onUpdated,
  initialTab = "receipt",
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [nextDate, setNextDate] = useState(
    appointment?.appointmentDate || appointment?.slotDate || ""
  );
  const [nextSlot, setNextSlot] = useState(
    appointment?.timeSlot || appointment?.slotTime || ""
  );
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    setActiveTab(initialTab);
    setNextDate(appointment?.appointmentDate || appointment?.slotDate || "");
    setNextSlot(appointment?.timeSlot || appointment?.slotTime || "");
    setError("");
    setStatusMessage("");
  }, [appointment?._id, initialTab]);

  useEffect(() => {
    async function loadOpenSlots() {
      const docId = appointment?.doctorId?._id || appointment?.doctorId;
      if (!docId || !nextDate || activeTab !== "reschedule") return;
      setLoadingSlots(true);
      try {
        const params = new URLSearchParams({ doctorId: String(docId), date: nextDate });
        const res = await fetch(`/api/appointments/slots?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        const openList = res.ok && Array.isArray(data.availableSlots)
          ? data.availableSlots
          : FALLBACK_SLOTS;

        const currentDate = appointment.appointmentDate || appointment.slotDate;
        const currentSlot = appointment.timeSlot || appointment.slotTime;
        if (nextDate === currentDate && currentSlot && !openList.includes(currentSlot)) {
          setSlots([currentSlot, ...openList]);
        } else {
          setSlots(openList);
        }
      } catch {
        setSlots(FALLBACK_SLOTS);
      } finally {
        setLoadingSlots(false);
      }
    }

    loadOpenSlots();
  }, [appointment, nextDate, activeTab, token]);

  if (!appointment) return null;

  const doctorName =
    appointment.doctorId?.name || appointment.doctorName || "Assigned Physician";
  const specialty =
    appointment.doctorId?.specialization || appointment.department || "General Care";
  const apptDate = appointment.appointmentDate || appointment.slotDate || "";
  const apptSlot = appointment.timeSlot || appointment.slotTime || "";
  const fee = Number(
    appointment.amount ?? appointment.doctorId?.consultationFee ?? 500
  );
  const paymentUpper = String(appointment.paymentStatus || "pending").toUpperCase();
  const canReschedule =
    appointment.status !== "completed" && appointment.status !== "cancelled";
  const notes = appointment.consultationNotes || {};
  const medications = Array.isArray(carePlan?.medications) ? carePlan.medications : [];

  async function handleRescheduleSubmit(e) {
    e.preventDefault();
    if (!nextDate || !nextSlot) {
      setError("Please select a date and time slot.");
      return;
    }

    setSaving(true);
    setError("");
    setStatusMessage("");

    try {
      const res = await fetch(`/api/appointments/${appointment._id}/reschedule`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          appointmentDate: nextDate,
          timeSlot: nextSlot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Unable to reschedule appointment");
      }

      setStatusMessage("Appointment rescheduled. Existing payment record remains active.");
      if (onUpdated) {
        await onUpdated(data.appointment);
      }
      setActiveTab("receipt");
    } catch (err) {
      setError(err.message || "Failed to reschedule appointment");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="receipt-modal-backdrop" role="dialog" aria-modal="true">
      <div className="receipt-modal-card printable-receipt">
        <div className="receipt-modal-top no-print">
          <div className="receipt-tab-row">
            <button
              type="button"
              className={`receipt-tab-btn ${activeTab === "receipt" ? "is-active" : ""}`}
              onClick={() => setActiveTab("receipt")}
            >
              Receipt &amp; Summary
            </button>
            {canReschedule && (
              <button
                type="button"
                className={`receipt-tab-btn ${activeTab === "reschedule" ? "is-active" : ""}`}
                onClick={() => setActiveTab("reschedule")}
              >
                Reschedule Slot
              </button>
            )}
          </div>

          <button type="button" onClick={onClose} className="receipt-close-btn">
            Close
          </button>
        </div>

        {statusMessage && <p className="receipt-notice no-print">{statusMessage}</p>}
        {error && <p className="receipt-error no-print">{error}</p>}

        {activeTab === "receipt" ? (
          <div className="receipt-document">
            <div className="receipt-header">
              <div>
                <p className="receipt-hospital">San Mateo St. Raphael Hospital</p>
                <h2>Medical &amp; Payment Receipt</h2>
              </div>
              <span className={`receipt-pay-badge is-${paymentUpper.toLowerCase()}`}>
                {paymentUpper}
              </span>
            </div>

            <div className="receipt-meta-grid">
              <div>
                <span>Appointment ID</span>
                <strong>{appointment._id}</strong>
              </div>
              <div>
                <span>Order / Reference ID</span>
                <strong>{appointment.cashfreeOrderId || "N/A"}</strong>
              </div>
              <div>
                <span>Doctor</span>
                <strong>{doctorName}</strong>
              </div>
              <div>
                <span>Department</span>
                <strong>{specialty}</strong>
              </div>
              <div>
                <span>Date &amp; Time Slot</span>
                <strong>
                  {apptDate} · {apptSlot}
                </strong>
              </div>
              <div>
                <span>Consultation Fee</span>
                <strong>₹{fee.toFixed(2)}</strong>
              </div>
              <div>
                <span>Appointment Status</span>
                <strong>{String(appointment.status || "").replace("_", " ")}</strong>
              </div>
              <div>
                <span>Patient</span>
                <strong>
                  {appointment.patientDetails?.fullName ||
                    appointment.patientId?.name ||
                    "Patient"}
                </strong>
              </div>
            </div>

            <div className="receipt-section">
              <h3>Consultation Summary</h3>
              <p>
                <strong>Reason for Visit:</strong>{" "}
                {appointment.patientDetails?.reason || appointment.reason || "—"}
              </p>
              <p>
                <strong>Diagnosis:</strong> {notes.diagnosis || "Pending physician update"}
              </p>
              <p>
                <strong>Clinical Advice:</strong>{" "}
                {notes.clinicalAdvice || "Follow prescribed care routine"}
              </p>
              <p>
                <strong>Follow-Up Date:</strong> {notes.followUpDate || "Not scheduled"}
              </p>
            </div>

            <div className="receipt-section">
              <h3>Active Care Plan</h3>
              <p>
                <strong>Instructions:</strong>{" "}
                {carePlan?.instructions || "No additional care instructions recorded."}
              </p>
              {medications.length > 0 ? (
                <ul className="receipt-med-list">
                  {medications.map((med, idx) => (
                    <li key={`${med.name}-${idx}`}>
                      <strong>{med.name}</strong> — {med.dosage || "As directed"} (
                      {med.scheduledTime || "Scheduled"})
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="receipt-muted">No active medications listed.</p>
              )}
            </div>

            <div className="receipt-actions no-print">
              <button
                type="button"
                className="booking-btn-primary"
                onClick={() => window.print()}
              >
                Print / Save as PDF
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRescheduleSubmit} className="reschedule-form no-print">
            <h3>Reschedule Appointment</h3>
            <p className="receipt-muted">
              Doctor: <strong>{doctorName}</strong> ({specialty}) · Payment:{" "}
              <strong>{paymentUpper}</strong>
            </p>

            <div className="booking-field">
              <label>New Date</label>
              <input
                type="date"
                className="booking-input"
                min={new Date().toISOString().split("T")[0]}
                value={nextDate}
                onChange={(e) => {
                  setNextDate(e.target.value);
                  setNextSlot("");
                }}
                required
              />
            </div>

            <div className="booking-field">
              <label>Open Time Slot</label>
              {loadingSlots ? (
                <p className="receipt-muted">Checking open slots...</p>
              ) : slots.length === 0 ? (
                <p className="receipt-muted">No slots available on this date.</p>
              ) : (
                <div className="booking-grid">
                  {slots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      className={`booking-option-btn ${nextSlot === slot ? "is-selected" : ""}`}
                      onClick={() => setNextSlot(slot)}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="booking-actions">
              <button
                type="button"
                className="booking-btn-secondary"
                onClick={() => setActiveTab("receipt")}
              >
                Back to Receipt
              </button>
              <button
                type="submit"
                className="booking-btn-primary"
                disabled={saving || !nextDate || !nextSlot}
              >
                {saving ? "Updating..." : "Confirm New Slot"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}