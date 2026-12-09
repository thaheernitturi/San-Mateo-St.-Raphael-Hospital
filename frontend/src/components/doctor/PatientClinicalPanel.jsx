import { useEffect, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "";
const PRESET_TABLET_TIMES = ["9 AM", "12 PM", "4 PM", "8 PM"];

const fieldStyle = {
  color: "#0f172a",
  background: "#f8fafc",
  borderColor: "#cbd5e1",
};

const labelStyle = {
  display: "block",
  fontSize: 12,
  fontWeight: 600,
  marginBottom: 4,
  color: "#1e293b",
};

export default function PatientClinicalPanel({
  token,
  patient,
  doctorName = "Assigned Doctor",
  onClose,
  onSaved,
}) {
  const patientId = patient?._id;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Thresholds state
  const [systolicHigh, setSystolicHigh] = useState("140");
  const [systolicLow, setSystolicLow] = useState("90");
  const [diastolicHigh, setDiastolicHigh] = useState("90");
  const [fastingSugarHigh, setFastingSugarHigh] = useState("126");
  const [postMealSugarHigh, setPostMealSugarHigh] = useState("180");
  const [savingThresholds, setSavingThresholds] = useState(false);

  // Care plan state
  const [diagnosis, setDiagnosis] = useState("");
  const [medName, setMedName] = useState("");
  const [medDosage, setMedDosage] = useState("");
  const [selectedTimes, setSelectedTimes] = useState(["9 AM", "12 PM", "4 PM", "8 PM"]);
  const [customTimes, setCustomTimes] = useState("");
  const [mealRelation, setMealRelation] = useState("after_meal");
  const [redFlagsInput, setRedFlagsInput] = useState("");
  const [savingPlan, setSavingPlan] = useState(false);

  // Adherence history state
  const [adherenceLogs, setAdherenceLogs] = useState([]);

  useEffect(() => {
    if (!token || !patientId) return;

    let active = true;
    async function loadDetails() {
      setLoading(true);
      setError("");
      setNotice("");
      try {
        const res = await fetch(`${API_BASE}/api/doctor/patients/${patientId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to load patient details");
        if (!active) return;

        const t = data.patient?.thresholds || {};
        setSystolicHigh(String(t.systolicHigh ?? 140));
        setSystolicLow(String(t.systolicLow ?? 90));
        setDiastolicHigh(String(t.diastolicHigh ?? 90));
        setFastingSugarHigh(String(t.fastingSugarHigh ?? 126));
        setPostMealSugarHigh(String(t.postMealSugarHigh ?? 180));

        const plan = data.carePlan;
        setDiagnosis(plan?.diagnosis || "");
        setRedFlagsInput((plan?.redFlagSymptoms || []).join(", "));
        const firstMed = plan?.medications?.[0];
        if (firstMed) {
          setMedName(firstMed.name || "");
          setMedDosage(firstMed.dosage || "");
          const existingTimes = Array.isArray(firstMed.timesOfDay) ? firstMed.timesOfDay : [];
          const matchedPresets = existingTimes.filter((tItem) =>
            PRESET_TABLET_TIMES.includes(tItem)
          );
          const extraTimes = existingTimes.filter(
            (tItem) => !PRESET_TABLET_TIMES.includes(tItem)
          );
          setSelectedTimes(matchedPresets);
          setCustomTimes(extraTimes.join(", "));
          setMealRelation(firstMed.mealRelation || "after_meal");
        } else {
          setMedName("");
          setMedDosage("");
          setSelectedTimes(["9 AM", "12 PM", "4 PM", "8 PM"]);
          setCustomTimes("");
          setMealRelation("after_meal");
        }

        setAdherenceLogs(data.adherenceLogs || []);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDetails();
    return () => {
      active = false;
    };
  }, [token, patientId]);

  function togglePresetTime(slot) {
    setSelectedTimes((prev) =>
      prev.includes(slot) ? prev.filter((item) => item !== slot) : [...prev, slot]
    );
  }

  async function handleSaveThresholds(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSavingThresholds(true);
    try {
      const res = await fetch(`${API_BASE}/api/doctor/patients/${patientId}/thresholds`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          systolicHigh: Number(systolicHigh),
          systolicLow: Number(systolicLow),
          diastolicHigh: Number(diastolicHigh),
          fastingSugarHigh: Number(fastingSugarHigh),
          postMealSugarHigh: Number(postMealSugarHigh),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to update thresholds");

      setNotice("Patient thresholds updated.");
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingThresholds(false);
    }
  }

  async function handleSaveCarePlan(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSavingPlan(true);

    const parsedExtraTimes = customTimes
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const combinedTimes = Array.from(new Set([...selectedTimes, ...parsedExtraTimes]));

    const medications = medName.trim()
      ? [
          {
            name: medName.trim(),
            dosage: medDosage.trim() || "As directed",
            timesOfDay: combinedTimes,
            mealRelation,
          },
        ]
      : [];

    const redFlagSymptoms = redFlagsInput
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    try {
      const res = await fetch(`${API_BASE}/api/care-plan`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          patientId,
          diagnosis,
          medications,
          redFlagSymptoms,
          status: "active",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save care plan");

      setNotice(`Care plan assigned by ${doctorName} and tablet reminders scheduled.`);
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPlan(false);
    }
  }

  if (!patient) return null;

  return (
    <section
      className="glass-panel"
      style={{ padding: 24, marginTop: 24, background: "#ffffff", color: "#0f172a" }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 18, color: "#0f172a" }}>
            Clinical Care Plan & Thresholds · {patient.name}
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: 12, color: "#475569" }}>
            {patient.email} · Assigning as <strong>{doctorName}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="glass-btn-secondary"
          style={{ color: "#0f172a", background: "#f8fafc", borderColor: "#cbd5e1" }}
        >
          Close Panel
        </button>
      </div>

      {loading && <p style={{ margin: 0, color: "#475569" }}>Loading patient clinical profile...</p>}
      {error && (
        <p style={{ margin: "0 0 12px", fontSize: 13, fontWeight: 600, color: "#b91c1c" }}>
          {error}
        </p>
      )}
      {notice && (
        <p style={{ margin: "0 0 12px", fontSize: 13, fontWeight: 600, color: "#047857" }}>
          {notice}
        </p>
      )}

      {!loading && (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: 24,
            }}
          >
            <form
              onSubmit={handleSaveThresholds}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              <h3 style={{ margin: 0, fontSize: 15, color: "#0f172a" }}>Vital Alert Thresholds</h3>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={labelStyle}>Systolic High (mmHg)</label>
                  <input
                    type="number"
                    required
                    value={systolicHigh}
                    onChange={(e) => setSystolicHigh(e.target.value)}
                    className="glass-input"
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Systolic Low (mmHg)</label>
                  <input
                    type="number"
                    required
                    value={systolicLow}
                    onChange={(e) => setSystolicLow(e.target.value)}
                    className="glass-input"
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Diastolic High (mmHg)</label>
                  <input
                    type="number"
                    required
                    value={diastolicHigh}
                    onChange={(e) => setDiastolicHigh(e.target.value)}
                    className="glass-input"
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Fasting Sugar High</label>
                  <input
                    type="number"
                    required
                    value={fastingSugarHigh}
                    onChange={(e) => setFastingSugarHigh(e.target.value)}
                    className="glass-input"
                    style={fieldStyle}
                  />
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={labelStyle}>Post-Meal Sugar High (mg/dL)</label>
                  <input
                    type="number"
                    required
                    value={postMealSugarHigh}
                    onChange={(e) => setPostMealSugarHigh(e.target.value)}
                    className="glass-input"
                    style={fieldStyle}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingThresholds}
                className="glass-btn-secondary"
                style={{ color: "#0f172a", background: "#f1f5f9", borderColor: "#cbd5e1" }}
              >
                {savingThresholds ? "Updating..." : "Save Thresholds"}
              </button>
            </form>

            <form
              onSubmit={handleSaveCarePlan}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              <h3 style={{ margin: 0, fontSize: 15, color: "#0f172a" }}>
                Prescribe / Update Care Plan
              </h3>

              <div>
                <label style={labelStyle}>Diagnosis / Clinical Focus</label>
                <input
                  type="text"
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  className="glass-input"
                  style={fieldStyle}
                  placeholder="Post-Discharge Hypertension"
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={labelStyle}>Medication / Tablet Name</label>
                  <input
                    type="text"
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    className="glass-input"
                    style={fieldStyle}
                    placeholder="Amlodipine"
                  />
                </div>
                <div>
                  <label style={labelStyle}>Dosage</label>
                  <input
                    type="text"
                    value={medDosage}
                    onChange={(e) => setMedDosage(e.target.value)}
                    className="glass-input"
                    style={fieldStyle}
                    placeholder="5 mg"
                  />
                </div>
              </div>

              <div>
                <span style={labelStyle}>Tablet Reminder Times (9 AM, 12 PM, 4 PM, 8 PM)</span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                  {PRESET_TABLET_TIMES.map((slot) => {
                    const active = selectedTimes.includes(slot);
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => togglePresetTime(slot)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                          border: "1px solid",
                          borderColor: active ? "#0f172a" : "#cbd5e1",
                          background: active ? "#0f172a" : "#f8fafc",
                          color: active ? "#ffffff" : "#0f172a",
                        }}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={labelStyle}>Additional Times (optional)</label>
                  <input
                    type="text"
                    value={customTimes}
                    onChange={(e) => setCustomTimes(e.target.value)}
                    className="glass-input"
                    style={fieldStyle}
                    placeholder="08:00, 22:00"
                  />
                </div>
                <div>
                  <label style={labelStyle}>Meal Relation</label>
                  <select
                    value={mealRelation}
                    onChange={(e) => setMealRelation(e.target.value)}
                    className="glass-input"
                    style={fieldStyle}
                  >
                    <option value="after_meal">After Meal</option>
                    <option value="before_meal">Before Meal</option>
                    <option value="any">Anytime</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={labelStyle}>Red-Flag Symptoms (comma-separated)</label>
                <input
                  type="text"
                  value={redFlagsInput}
                  onChange={(e) => setRedFlagsInput(e.target.value)}
                  className="glass-input"
                  style={fieldStyle}
                  placeholder="chest tightness, dizziness, blurred vision"
                />
              </div>

              <button type="submit" disabled={savingPlan} className="glass-btn-primary">
                {savingPlan ? "Saving..." : "Assign Care Plan"}
              </button>
            </form>
          </div>

          <div
            style={{
              marginTop: 24,
              paddingTop: 18,
              borderTop: "1px solid #e2e8f0",
            }}
          >
            <h3 style={{ margin: "0 0 10px", fontSize: 15, color: "#0f172a" }}>
              Recent Medication Adherence (Last 14 Days)
            </h3>
            {adherenceLogs.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: "#475569" }}>
                No dose check-ins recorded yet.
              </p>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {adherenceLogs.map((log) => (
                  <span
                    key={log._id}
                    style={{
                      fontSize: 12,
                      padding: "6px 10px",
                      borderRadius: 10,
                      border: "1px solid #cbd5e1",
                      background:
                        log.status === "taken"
                          ? "rgba(16, 185, 129, 0.14)"
                          : "rgba(239, 68, 68, 0.14)",
                      color: log.status === "taken" ? "#065f46" : "#991b1b",
                    }}
                  >
                    {log.dateKey} · {log.medicationName} ({log.scheduledTime}) —{" "}
                    <strong>{log.status.toUpperCase()}</strong>
                  </span>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}