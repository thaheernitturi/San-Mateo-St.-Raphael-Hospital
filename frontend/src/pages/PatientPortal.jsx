import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import BookAppointmentFlow from "../components/patient/BookAppointmentFlow";
import CarePlanSection from "../components/patient/CarePlanSection";
import AppointmentReceiptModal from "../components/patient/AppointmentReceiptModal";
import "./PatientPortal.css";

const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "");

function apiUrl(path) {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${cleanPath}`;
}

async function parseJsonSafe(res) {
  const rawText = await res.text();
  if (!rawText) return {};
  try {
    return JSON.parse(rawText);
  } catch {
    return { message: `Unexpected response format (${res.status}).` };
  }
}

function VitalsTrendChart({ vitals, metric }) {
  const points = useMemo(() => {
    const filtered = [...(vitals || [])]
      .filter((v) => {
        if (metric === "bp") return v.systolic != null || v.diastolic != null;
        return v.fastingSugar != null || v.postMealSugar != null;
      })
      .sort((a, b) => new Date(a.recordedAt || a.createdAt) - new Date(b.recordedAt || b.createdAt))
      .slice(-7);

    return filtered.map((v, index) => {
      const dateObj = new Date(v.recordedAt || v.createdAt);
      const label = Number.isNaN(dateObj.getTime())
        ? `#${index + 1}`
        : dateObj.toLocaleDateString(undefined, { month: "short", day: "numeric" });

      if (metric === "bp") {
        return {
          label,
          primary: Number(v.systolic ?? v.diastolic ?? 0),
          secondary: v.diastolic != null ? Number(v.diastolic) : null,
        };
      }

      return {
        label,
        primary: Number(v.fastingSugar ?? v.postMealSugar ?? 0),
        secondary: v.postMealSugar != null ? Number(v.postMealSugar) : null,
      };
    });
  }, [vitals, metric]);

  if (points.length === 0) {
    return (
      <div className="portal-chart-empty">
        Log vitals to see your 7-day {metric === "bp" ? "blood pressure" : "blood sugar"} trend graph.
      </div>
    );
  }

  const width = 560;
  const height = 210;
  const padLeft = 42;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allValues = points.flatMap((p) =>
    p.secondary != null ? [p.primary, p.secondary] : [p.primary]
  );
  const minVal = Math.max(0, Math.min(...allValues) - 15);
  const maxVal = Math.max(...allValues) + 15;
  const span = Math.max(1, maxVal - minVal);

  const getX = (idx) => {
    if (points.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (points.length - 1)) * plotW;
  };

  const getY = (val) => padTop + plotH - ((val - minVal) / span) * plotH;

  const primaryLine = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${getX(i).toFixed(1)} ${getY(p.primary).toFixed(1)}`)
    .join(" ");

  const secondaryPoints = points.filter((p) => p.secondary != null);
  const secondaryLine = secondaryPoints
    .map((p, i) => {
      const origIdx = points.indexOf(p);
      return `${i === 0 ? "M" : "L"} ${getX(origIdx).toFixed(1)} ${getY(p.secondary).toFixed(1)}`;
    })
    .join(" ");

  const yTicks = [0, 0.5, 1].map((ratio) => Math.round(minVal + ratio * span));

  return (
    <div className="portal-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="portal-chart-svg" role="img">
        {yTicks.map((tick, idx) => {
          const y = padTop + plotH - (idx / 2) * plotH;
          return (
            <g key={tick + "-" + idx}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#e5e7eb"
                strokeDasharray="4 4"
              />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" className="portal-chart-axis">
                {tick}
              </text>
            </g>
          );
        })}

        <path d={primaryLine} fill="none" stroke="#111827" strokeWidth="2.5" />
        {secondaryLine && (
          <path
            d={secondaryLine}
            fill="none"
            stroke="#0d9488"
            strokeWidth="2.2"
            strokeDasharray="5 3"
          />
        )}

        {points.map((p, i) => (
          <g key={p.label + "-" + i}>
            <circle cx={getX(i)} cy={getY(p.primary)} r="4" fill="#111827" />
            {p.secondary != null && (
              <circle cx={getX(i)} cy={getY(p.secondary)} r="3.5" fill="#0d9488" />
            )}
            <text x={getX(i)} y={height - 10} textAnchor="middle" className="portal-chart-axis">
              {p.label}
            </text>
          </g>
        ))}
      </svg>

      <div className="portal-chart-legend">
        <span>
          <i className="legend-dot legend-primary" />
          {metric === "bp" ? "Systolic (mmHg)" : "Fasting Sugar (mg/dL)"}
        </span>
        <span>
          <i className="legend-dot legend-secondary" />
          {metric === "bp" ? "Diastolic (mmHg)" : "Post-Meal Sugar (mg/dL)"}
        </span>
      </div>
    </div>
  );
}

export default function PatientPortal() {
  const { user, token, logout } = useAuth();
  const [showBooking, setShowBooking] = useState(false);
  const [appointments, setAppointments] = useState([]);
  const [vitals, setVitals] = useState([]);
  const [carePlan, setCarePlan] = useState(null);
  const [metric, setMetric] = useState("bp");
  const [readingType, setReadingType] = useState("bp");
  const [systolic, setSystolic] = useState("120");
  const [diastolic, setDiastolic] = useState("80");
  const [fastingSugar, setFastingSugar] = useState("");
  const [postMealSugar, setPostMealSugar] = useState("");
  const [symptoms, setSymptoms] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyApptId, setBusyApptId] = useState("");
  const [selectedReceiptAppt, setSelectedReceiptAppt] = useState(null);
  const [receiptModalTab, setReceiptModalTab] = useState("receipt");

  const loadPortalData = useCallback(async () => {
    if (!token) return;
    if (!API_BASE) {
      setErrorMsg("Backend API URL (VITE_API_BASE) is not configured.");
      return;
    }

    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [apptRes, vitalsRes, planRes] = await Promise.all([
        fetch(apiUrl("/api/appointments/my"), { headers }),
        fetch(apiUrl("/api/vitals"), { headers }),
        fetch(apiUrl("/api/care-plan/me"), { headers }),
      ]);

      if (apptRes.ok) {
        const apptData = await parseJsonSafe(apptRes);
        setAppointments(apptData.appointments || []);
      }
      if (vitalsRes.ok) {
        const vitalsData = await parseJsonSafe(vitalsRes);
        setVitals(vitalsData.vitals || []);
      }
      if (planRes.ok) {
        const planData = await parseJsonSafe(planRes);
        setCarePlan(planData.carePlan || null);
      }

      if (!apptRes.ok && !vitalsRes.ok && !planRes.ok) {
        setErrorMsg(`Unable to load portal records (${apptRes.status}).`);
      } else {
        setErrorMsg("");
      }
    } catch {
      setErrorMsg("Unable to load portal records.");
    }
  }, [token]);

  useEffect(() => {
    loadPortalData();
  }, [loadPortalData]);

  async function handleSaveVitals(e) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg("");
    setErrorMsg("");

    if (!API_BASE) {
      setErrorMsg("Backend API URL (VITE_API_BASE) is not configured.");
      setSaving(false);
      return;
    }

    const payload = {
      notes: symptoms.trim(),
    };

    if (readingType === "bp") {
      payload.systolic = Number(systolic);
      payload.diastolic = Number(diastolic);
    } else {
      if (fastingSugar !== "") payload.fastingSugar = Number(fastingSugar);
      if (postMealSugar !== "") payload.postMealSugar = Number(postMealSugar);
    }

    try {
      const res = await fetch(apiUrl("/api/vitals"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        throw new Error(data.message || `Failed to save vitals (${res.status})`);
      }
      setStatusMsg("Vitals saved and shared with your assigned doctor.");
      setSymptoms("");
      await loadPortalData();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelAppointment(appointmentId) {
    setBusyApptId(appointmentId);
    setStatusMsg("");
    setErrorMsg("");

    if (!API_BASE) {
      setErrorMsg("Backend API URL (VITE_API_BASE) is not configured.");
      setBusyApptId("");
      return;
    }

    try {
      const res = await fetch(apiUrl(`/api/appointments/${appointmentId}/cancel`), {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        throw new Error(data.message || `Could not cancel appointment (${res.status})`);
      }
      setStatusMsg("Appointment cancelled and slot released.");
      if (selectedReceiptAppt?._id === appointmentId && data.appointment) {
        setSelectedReceiptAppt(data.appointment);
      }
      await loadPortalData();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusyApptId("");
    }
  }

  return (
    <div className="portal-page">
      <header className="portal-header">
        <div>
          <p className="portal-kicker">San Mateo St. Raphael Hospital · Patient Portal</p>
          <h1 className="portal-title">Welcome, {user?.name || "Patient"}</h1>
        </div>

        <div className="portal-header-actions">
          <button
            type="button"
            className="portal-btn-primary"
            onClick={() => setShowBooking((prev) => !prev)}
          >
            {showBooking ? "Close Booking" : "Book Appointment"}
          </button>
          <button type="button" className="portal-btn-outline" onClick={logout}>
            Sign Out
          </button>
        </div>
      </header>

      {showBooking && (
        <section className="portal-booking-section">
          <BookAppointmentFlow
            onBooked={() => {
              loadPortalData();
            }}
          />
        </section>
      )}

      <main className="portal-grid">
        <section className="portal-card">
          <h2 className="portal-card-title">Upload Vitals</h2>

          <form onSubmit={handleSaveVitals} className="portal-form">
            <label className="portal-label">
              Reading Type
              <select
                className="portal-select"
                value={readingType}
                onChange={(e) => setReadingType(e.target.value)}
              >
                <option value="bp">Blood Pressure (mmHg)</option>
                <option value="sugar">Blood Sugar (mg/dL)</option>
              </select>
            </label>

            {readingType === "bp" ? (
              <div className="portal-two-col">
                <label className="portal-label">
                  Systolic
                  <input
                    type="number"
                    className="portal-input"
                    value={systolic}
                    onChange={(e) => setSystolic(e.target.value)}
                    required
                  />
                </label>
                <label className="portal-label">
                  Diastolic
                  <input
                    type="number"
                    className="portal-input"
                    value={diastolic}
                    onChange={(e) => setDiastolic(e.target.value)}
                    required
                  />
                </label>
              </div>
            ) : (
              <div className="portal-two-col">
                <label className="portal-label">
                  Fasting Sugar
                  <input
                    type="number"
                    className="portal-input"
                    placeholder="95"
                    value={fastingSugar}
                    onChange={(e) => setFastingSugar(e.target.value)}
                  />
                </label>
                <label className="portal-label">
                  Post-Meal Sugar
                  <input
                    type="number"
                    className="portal-input"
                    placeholder="130"
                    value={postMealSugar}
                    onChange={(e) => setPostMealSugar(e.target.value)}
                  />
                </label>
              </div>
            )}

            <label className="portal-label">
              Symptoms (comma-separated, optional)
              <input
                type="text"
                className="portal-input"
                placeholder="dizziness, chest tightness"
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
              />
            </label>

            <button type="submit" className="portal-submit-btn" disabled={saving}>
              {saving ? "Saving..." : "Save Vitals"}
            </button>

            {statusMsg && <p className="portal-msg-success">{statusMsg}</p>}
            {errorMsg && <p className="portal-msg-error">{errorMsg}</p>}
          </form>
        </section>

        <section className="portal-card">
          <div className="portal-card-head">
            <div>
              <h2 className="portal-card-title">7-Day Vitals Trend</h2>
              <p className="portal-card-sub">
                {metric === "bp" ? "Blood Pressure readings in mmHg" : "Blood Sugar readings in mg/dL"}
              </p>
            </div>
            <select
              className="portal-select-compact"
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
            >
              <option value="bp">Blood Pressure (7d)</option>
              <option value="sugar">Blood Sugar (7d)</option>
            </select>
          </div>

          <VitalsTrendChart vitals={vitals} metric={metric} />
        </section>

        <section className="portal-card">
          <div className="portal-card-head">
            <h2 className="portal-card-title">My Appointments</h2>
            <button
              type="button"
              className="portal-link-btn"
              onClick={() => setShowBooking(true)}
            >
              + New Booking
            </button>
          </div>

          {appointments.length === 0 ? (
            <p className="portal-empty-text">
              No appointments booked yet. Click Book Appointment to assign a doctor.
            </p>
          ) : (
            <div className="portal-list">
              {appointments.map((appt) => {
                const apptDate = appt.appointmentDate || appt.slotDate;
                const apptSlot = appt.timeSlot || appt.slotTime;
                const isPaid = String(appt.paymentStatus || "").toLowerCase() === "paid";
                const isUpcoming =
                  appt.status === "confirmed" || appt.status === "pending_payment";
                const isBusy = busyApptId === appt._id;

                return (
                  <div key={appt._id} className="portal-list-item">
                    <div>
                      <strong>{appt.doctorId?.name || appt.doctorName || "Assigned Doctor"}</strong> ·{" "}
                      {appt.department}
                      <div className="portal-item-meta">
                        {apptDate} at {apptSlot}
                      </div>
                      <div className="appointment-card-actions">
                        {isUpcoming && (
                          <>
                            <button
                              type="button"
                              className="booking-btn-secondary"
                              disabled={isBusy}
                              onClick={() => {
                                setSelectedReceiptAppt(appt);
                                setReceiptModalTab("reschedule");
                              }}
                            >
                              Reschedule
                            </button>
                            <button
                              type="button"
                              className="booking-btn-secondary"
                              disabled={isBusy}
                              onClick={() => handleCancelAppointment(appt._id)}
                            >
                              {isBusy ? "Cancelling..." : "Cancel"}
                            </button>
                          </>
                        )}
                        {(isPaid || appt.status === "completed") && (
                          <button
                            type="button"
                            className="booking-btn-primary"
                            onClick={() => {
                              setSelectedReceiptAppt(appt);
                              setReceiptModalTab("receipt");
                            }}
                          >
                            Receipt &amp; Summary
                          </button>
                        )}
                      </div>
                    </div>
                    <span className="portal-badge">{appt.status}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="portal-card">
          <h2 className="portal-card-title">Recent Readings</h2>

          {vitals.length === 0 ? (
            <p className="portal-empty-text">No vital logs recorded yet.</p>
          ) : (
            <div className="portal-list">
              {vitals.slice(0, 6).map((v) => (
                <div key={v._id} className="portal-list-item">
                  <div>
                    <strong>
                      {v.systolic != null ? `${v.systolic}/${v.diastolic ?? "--"} mmHg` : ""}
                      {v.fastingSugar != null ? `Fasting: ${v.fastingSugar} mg/dL` : ""}
                      {v.postMealSugar != null ? ` · Post-Meal: ${v.postMealSugar} mg/dL` : ""}
                    </strong>
                    <div className="portal-item-meta">
                      Doctor: {v.assignedDoctorId?.name || "Assigned Doctor"}
                    </div>
                  </div>
                  <span className={`portal-badge ${v.flag === "alert" ? "is-alert" : ""}`}>
                    {v.flag || "normal"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <CarePlanSection
          token={token}
          carePlan={carePlan}
          onCarePlanSaved={(updatedPlan) => setCarePlan(updatedPlan)}
        />
      </main>

      <AppointmentReceiptModal
        appointment={selectedReceiptAppt}
        carePlan={carePlan}
        token={token}
        initialTab={receiptModalTab}
        onClose={() => setSelectedReceiptAppt(null)}
        onUpdated={async (updatedAppt) => {
          setSelectedReceiptAppt(updatedAppt);
          await loadPortalData();
        }}
      />
    </div>
  );
}
