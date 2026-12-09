import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import "./BookAppointmentFlow.css";

const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "");

const STEPS = [
  "1. Department",
  "2. Doctor",
  "3. Date",
  "4. Time Slot",
  "5. Patient Details",
  "6. Confirm",
];

const FALLBACK_DOCTORS = [
  { _id: "doc-1", name: "Dr. Marcus", specialization: "Internal Medicine" },
  { _id: "doc-2", name: "Dr. Chase", specialization: "Intensive Care" },
  { _id: "doc-3", name: "Dr. James", specialization: "Oncology" },
  { _id: "doc-4", name: "Dr. House", specialization: "Diagnostic Medicine" },
  { _id: "doc-5", name: "Dr. Morgan", specialization: "General Surgery" },
  { _id: "doc-6", name: "Dr. Alex", specialization: "Pediatric Surgery" },
  { _id: "doc-7", name: "Dr. Audrey", specialization: "Cardiothoracic Surgery" },
  { _id: "doc-8", name: "Dr. Claire", specialization: "Trauma Surgery" },
  { _id: "doc-9", name: "Dr. Neil", specialization: "Cardiothoracic Surgery" },
  { _id: "doc-10", name: "Dr. Shaun", specialization: "Surgical Residency" },
];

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

function apiUrl(path) {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${cleanPath}`;
}

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: `Server returned non-JSON response (${res.status}).` };
  }
}

function ensureCashfreeSdk() {
  if (window.Cashfree) {
    return Promise.resolve(window.Cashfree);
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(
      'script[src="https://sdk.cashfree.com/js/v3/cashfree.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(window.Cashfree));
      existing.addEventListener("error", () => reject(new Error("Failed to load Cashfree SDK")));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.async = true;
    script.onload = () => {
      if (window.Cashfree) resolve(window.Cashfree);
      else reject(new Error("Cashfree SDK unavailable"));
    };
    script.onerror = () => reject(new Error("Failed to load Cashfree SDK"));
    document.body.appendChild(script);
  });
}

export default function BookAppointmentFlow({ onBooked }) {
  const { token, user } = useAuth();
  const [step, setStep] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState("");
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [appointmentDate, setAppointmentDate] = useState("");
  const [availableSlots, setAvailableSlots] = useState([]);
  const [timeSlot, setTimeSlot] = useState("");
  const [patientDetails, setPatientDetails] = useState({
    fullName: user?.name || "",
    email: user?.email || "",
    phone: "",
    age: "",
    reason: "",
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmedMsg, setConfirmedMsg] = useState("");

  useEffect(() => {
    setPatientDetails((prev) => ({
      ...prev,
      fullName: prev.fullName || user?.name || "",
      email: prev.email || user?.email || "",
    }));
  }, [user]);

  useEffect(() => {
    async function loadCatalog() {
      try {
        const res = await fetch(apiUrl("/api/appointments/catalog"), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await parseJsonSafe(res);

        const apiDoctors =
          res.ok && Array.isArray(data.doctors) && data.doctors.length > 0
            ? data.doctors
            : FALLBACK_DOCTORS;

        const apiDepts =
          res.ok && Array.isArray(data.departments) && data.departments.length > 0
            ? data.departments
            : [...new Set(apiDoctors.map((d) => d.specialization).filter(Boolean))];

        setDoctors(apiDoctors);
        setDepartments(apiDepts);
      } catch {
        const fallbackDepts = [...new Set(FALLBACK_DOCTORS.map((d) => d.specialization))];
        setDoctors(FALLBACK_DOCTORS);
        setDepartments(fallbackDepts);
      }
    }

    if (token) {
      loadCatalog();
    }
  }, [token]);

  useEffect(() => {
    async function loadSlots() {
      if (!selectedDoctor?._id || !appointmentDate) return;
      try {
        const params = new URLSearchParams({
          doctorId: selectedDoctor._id,
          date: appointmentDate,
        });
        const res = await fetch(apiUrl(`/api/appointments/slots?${params.toString()}`), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await parseJsonSafe(res);

        if (res.ok && Array.isArray(data.availableSlots)) {
          setAvailableSlots(data.availableSlots);
        } else {
          setAvailableSlots(FALLBACK_SLOTS);
        }
        setTimeSlot("");
      } catch {
        setAvailableSlots(FALLBACK_SLOTS);
        setTimeSlot("");
      }
    }

    loadSlots();
  }, [selectedDoctor, appointmentDate, token]);

  const filteredDoctors = doctors.filter(
    (doc) => !selectedDepartment || doc.specialization === selectedDepartment
  );

  async function handleConfirm() {
    setError("");
    setConfirmedMsg("");

    if (!API_BASE) {
      setError("Backend API URL (VITE_API_BASE) is not configured.");
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch(apiUrl("/api/appointments"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          doctorId: selectedDoctor._id,
          department: selectedDepartment,
          slotDate: appointmentDate,
          appointmentDate,
          timeSlot,
          patientDetails,
        }),
      });

      const data = await parseJsonSafe(res);
      if (!res.ok) {
        throw new Error(data.message || `Could not initiate appointment payment (${res.status})`);
      }

      if (!data.paymentSessionId) {
        throw new Error("Payment session was not returned by server");
      }

      const CashfreeSdk = await ensureCashfreeSdk();
      const cashfree = CashfreeSdk({
        mode: data.cashfreeEnv === "production" ? "production" : "sandbox",
      });

      await cashfree.checkout({
        paymentSessionId: data.paymentSessionId,
        redirectTarget: "_modal",
      });

      const verifyRes = await fetch(apiUrl("/api/appointments/verify-payment"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId: data.orderId }),
      });

      const verifyData = await parseJsonSafe(verifyRes);
      if (!verifyRes.ok) {
        throw new Error(verifyData.message || `Could not verify payment (${verifyRes.status})`);
      }

      if (verifyData.orderStatus === "PAID") {
        setConfirmedMsg(
          verifyData.emailSent
            ? "Appointment confirmed and confirmation email sent to your inbox."
            : `Appointment confirmed, but email was not sent${
                verifyData.emailError ? `: ${verifyData.emailError}` : "."
              }`
        );
        setStep(1);
        setSelectedDoctor(null);
        setTimeSlot("");
        if (onBooked) {
          onBooked(verifyData.appointment || data.appointment);
        }
      } else {
        setError(
          `Payment is still ${verifyData.orderStatus || "PENDING"}. Complete checkout to confirm.`
        );
      }
    } catch (err) {
      setError(err.message || "Could not confirm appointment");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="booking-card">
      <h2>Book Appointment</h2>

      <div className="booking-steps">
        {STEPS.map((label, idx) => (
          <span
            key={label}
            className={`booking-step-pill ${step === idx + 1 ? "is-active" : ""}`}
          >
            {label}
          </span>
        ))}
      </div>

      {step === 1 && (
        <div>
          <h3>Select a Department</h3>
          <div className="booking-grid">
            {departments.map((dept) => (
              <button
                key={dept}
                type="button"
                className={`booking-option-btn ${selectedDepartment === dept ? "is-selected" : ""}`}
                onClick={() => {
                  setSelectedDepartment(dept);
                  setSelectedDoctor(null);
                }}
              >
                {dept}
              </button>
            ))}
          </div>
          <div className="booking-actions">
            <span />
            <button
              type="button"
              className="booking-btn-primary"
              disabled={!selectedDepartment}
              onClick={() => setStep(2)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <h3>Select a Doctor ({selectedDepartment})</h3>
          <div className="booking-grid">
            {filteredDoctors.map((doc) => (
              <button
                key={doc._id}
                type="button"
                className={`booking-option-btn ${selectedDoctor?._id === doc._id ? "is-selected" : ""}`}
                onClick={() => setSelectedDoctor(doc)}
              >
                <div>{doc.name}</div>
                <small>{doc.specialization}</small>
              </button>
            ))}
          </div>
          <div className="booking-actions">
            <button type="button" className="booking-btn-secondary" onClick={() => setStep(1)}>
              Back
            </button>
            <button
              type="button"
              className="booking-btn-primary"
              disabled={!selectedDoctor}
              onClick={() => setStep(3)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div>
          <h3>Choose Appointment Date</h3>
          <div className="booking-field">
            <label>Date</label>
            <input
              type="date"
              className="booking-input"
              min={new Date().toISOString().split("T")[0]}
              value={appointmentDate}
              onChange={(e) => setAppointmentDate(e.target.value)}
            />
          </div>
          <div className="booking-actions">
            <button type="button" className="booking-btn-secondary" onClick={() => setStep(2)}>
              Back
            </button>
            <button
              type="button"
              className="booking-btn-primary"
              disabled={!appointmentDate}
              onClick={() => setStep(4)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div>
          <h3>Choose Available Time Slot</h3>
          <div className="booking-grid">
            {availableSlots.length === 0 ? (
              <p>No slots available for this date.</p>
            ) : (
              availableSlots.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  className={`booking-option-btn ${timeSlot === slot ? "is-selected" : ""}`}
                  onClick={() => setTimeSlot(slot)}
                >
                  {slot}
                </button>
              ))
            )}
          </div>
          <div className="booking-actions">
            <button type="button" className="booking-btn-secondary" onClick={() => setStep(3)}>
              Back
            </button>
            <button
              type="button"
              className="booking-btn-primary"
              disabled={!timeSlot}
              onClick={() => setStep(5)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {step === 5 && (
        <div>
          <h3>Enter Patient Details</h3>
          <div className="booking-field">
            <label>Full Name</label>
            <input
              type="text"
              required
              className="booking-input"
              value={patientDetails.fullName}
              onChange={(e) =>
                setPatientDetails({ ...patientDetails, fullName: e.target.value })
              }
            />
          </div>
          <div className="booking-field">
            <label>Email for Confirmation</label>
            <input
              type="email"
              className="booking-input"
              placeholder="patient@example.com"
              value={patientDetails.email}
              onChange={(e) =>
                setPatientDetails({ ...patientDetails, email: e.target.value })
              }
            />
          </div>
          <div className="booking-field">
            <label>Phone Number</label>
            <input
              type="tel"
              required
              className="booking-input"
              value={patientDetails.phone}
              onChange={(e) =>
                setPatientDetails({ ...patientDetails, phone: e.target.value })
              }
            />
          </div>
          <div className="booking-field">
            <label>Age</label>
            <input
              type="number"
              min="0"
              max="130"
              required
              className="booking-input"
              value={patientDetails.age}
              onChange={(e) =>
                setPatientDetails({ ...patientDetails, age: e.target.value })
              }
            />
          </div>
          <div className="booking-field">
            <label>Reason for Visit</label>
            <input
              type="text"
              required
              className="booking-input"
              value={patientDetails.reason}
              onChange={(e) =>
                setPatientDetails({ ...patientDetails, reason: e.target.value })
              }
            />
          </div>
          <div className="booking-field">
            <label>Additional Notes</label>
            <input
              type="text"
              className="booking-input"
              value={patientDetails.notes}
              onChange={(e) =>
                setPatientDetails({ ...patientDetails, notes: e.target.value })
              }
            />
          </div>
          <div className="booking-actions">
            <button type="button" className="booking-btn-secondary" onClick={() => setStep(4)}>
              Back
            </button>
            <button
              type="button"
              className="booking-btn-primary"
              disabled={
                !patientDetails.fullName ||
                !patientDetails.phone ||
                !patientDetails.age ||
                !patientDetails.reason
              }
              onClick={() => setStep(6)}
            >
              Review
            </button>
          </div>
        </div>
      )}

      {step === 6 && (
        <div>
          <h3>Confirm Appointment</h3>
          <div className="booking-summary">
            <p>
              <strong>Department:</strong> {selectedDepartment}
            </p>
            <p>
              <strong>Doctor:</strong> {selectedDoctor?.name}
            </p>
            <p>
              <strong>Date:</strong> {appointmentDate}
            </p>
            <p>
              <strong>Time Slot:</strong> {timeSlot}
            </p>
            <p>
              <strong>Patient:</strong> {patientDetails.fullName} ({patientDetails.age} yrs)
            </p>
            {patientDetails.email && (
              <p>
                <strong>Email:</strong> {patientDetails.email}
              </p>
            )}
            <p>
              <strong>Phone:</strong> {patientDetails.phone}
            </p>
            <p>
              <strong>Reason:</strong> {patientDetails.reason}
            </p>
          </div>
          <div className="booking-actions">
            <button type="button" className="booking-btn-secondary" onClick={() => setStep(5)}>
              Back
            </button>
            <button
              type="button"
              className="booking-btn-primary"
              disabled={submitting}
              onClick={handleConfirm}
            >
              {submitting ? "Confirming..." : "Confirm Appointment"}
            </button>
          </div>
        </div>
      )}

      {error && <p className="booking-error">{error}</p>}
      {confirmedMsg && <p className="booking-success">{confirmedMsg}</p>}
    </div>
  );
}
