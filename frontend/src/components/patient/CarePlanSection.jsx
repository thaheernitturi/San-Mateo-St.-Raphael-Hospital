import { useCallback, useEffect, useMemo, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "";

function toMinutes(slot) {
  const raw = String(slot || "").trim().toUpperCase();
  const match = raw.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (!match) return null;
  let hours = Number(match[1]);
  const mins = Number(match[2] || "0");
  const period = match[3];
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + mins;
}

function getMedSlots(med) {
  if (Array.isArray(med?.timesOfDay) && med.timesOfDay.length > 0) {
    return med.timesOfDay.map((s) => String(s).trim()).filter(Boolean);
  }
  const fallbackText = med?.frequency || med?.schedule || med?.timing;
  if (typeof fallbackText === "string" && fallbackText.trim()) {
    return fallbackText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return ["Scheduled Dose"];
}

export default function CarePlanSection({ token }) {
  const [carePlan, setCarePlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [takenKeys, setTakenKeys] = useState(() => new Set());
  const [submittingKey, setSubmittingKey] = useState("");
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const fetchPlanAndLogs = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const [planRes, logsRes] = await Promise.all([
        fetch(`${API_BASE}/api/care-plan/me`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_BASE}/api/adherence/me`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const planData = await planRes.json().catch(() => ({}));
      if (!planRes.ok) throw new Error(planData.message || "Failed to load care plan");
      setCarePlan(planData.carePlan || null);

      if (logsRes.ok) {
        const logsData = await logsRes.json().catch(() => ({}));
        const nextTaken = new Set(
          (logsData.logs || [])
            .filter((item) => item.status === "taken")
            .map((item) => `${item.medicationName}__${item.scheduledTime}`)
        );
        setTakenKeys(nextTaken);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchPlanAndLogs();
  }, [fetchPlanAndLogs]);

  const activeReminders = useMemo(() => {
    if (!carePlan?.medications?.length) return [];
    const items = [];

    for (const med of carePlan.medications) {
      const slots = getMedSlots(med).filter((slot) => slot !== "Scheduled Dose");

      for (const slot of slots) {
        const key = `${med.name}__${slot}`;
        if (takenKeys.has(key)) continue;

        const slotMins = toMinutes(slot);
        const isDueOrUpcoming =
          slotMins === null || (nowMinutes >= slotMins - 60 && nowMinutes <= slotMins + 180);

        if (isDueOrUpcoming) {
          items.push({ med, slot, key, isDue: slotMins !== null && nowMinutes >= slotMins });
        }
      }
    }

    return items;
  }, [carePlan, takenKeys, nowMinutes]);

  async function handleMarkTaken(med, timeSlot) {
    const key = `${med.name}__${timeSlot}`;
    setError("");
    setNotice("");
    setSubmittingKey(key);
    try {
      const res = await fetch(`${API_BASE}/api/adherence`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          carePlanId: carePlan?._id,
          medicationName: med.name,
          dosage: med.dosage || "",
          scheduledTime: timeSlot,
          status: "taken",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Failed to mark medication taken");

      setTakenKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      setNotice(`Marked ${med.name} (${timeSlot}) as taken.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingKey("");
    }
  }

  return (
    <section
      className="glass-panel"
      style={{ padding: 24, marginTop: 24, background: "#ffffff", color: "#0f172a" }}
    >
      <h2 style={{ margin: "0 0 12px", fontSize: 18, color: "#0f172a" }}>
        Active Care Plan & Medications
      </h2>

      {!loading && activeReminders.length > 0 && (
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            border: "1px solid #f59e0b",
            background: "#fffbeb",
            marginBottom: 16,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 14, color: "#92400e" }}>
            Tablet Reminders ({activeReminders.length})
          </div>
          {activeReminders.map(({ med, slot, key, isDue }) => (
            <div
              key={`rem-${key}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ fontSize: 13, color: "#1e293b" }}>
                <strong>{med.name}</strong> {med.dosage ? `(${med.dosage})` : ""} ·{" "}
                <span>{slot}</span>{" "}
                <span style={{ fontWeight: 600, color: isDue ? "#b45309" : "#475569" }}>
                  {isDue ? "· Due now" : "· Upcoming"}
                </span>
              </div>
              <button
                type="button"
                disabled={submittingKey === key}
                onClick={() => handleMarkTaken(med, slot)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  border: "1px solid #0f172a",
                  background: "#0f172a",
                  color: "#ffffff",
                }}
              >
                {submittingKey === key ? "Saving..." : "Mark Taken"}
              </button>
            </div>
          ))}
        </div>
      )}

      {loading && <p style={{ margin: 0, color: "#475569" }}>Loading care plan...</p>}
      {error && <p style={{ margin: "0 0 10px", color: "#b91c1c", fontWeight: 600 }}>{error}</p>}
      {notice && <p style={{ margin: "0 0 10px", color: "#047857", fontWeight: 600 }}>{notice}</p>}

      {!loading && !carePlan && (
        <p style={{ margin: 0, color: "#475569" }}>No active care plan assigned yet.</p>
      )}

      {!loading && carePlan && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {carePlan.prescribedBy?.name && (
            <p style={{ margin: 0, fontSize: 13, color: "#475569" }}>
              <strong>Assigned by:</strong> {carePlan.prescribedBy.name}
              {carePlan.prescribedBy.specialization ? ` (${carePlan.prescribedBy.specialization})` : ""}
            </p>
          )}

          {carePlan.diagnosis && (
            <p style={{ margin: 0, fontSize: 14, color: "#1e293b" }}>
              <strong>Clinical Focus:</strong> {carePlan.diagnosis}
            </p>
          )}

          {(carePlan.medications || []).map((med, idx) => {
            const slots = getMedSlots(med);

            return (
              <div
                key={`${med.name}-${idx}`}
                style={{
                  padding: 16,
                  borderRadius: 12,
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 15, color: "#0f172a" }}>
                  {med.name} {med.dosage ? `· ${med.dosage}` : ""}
                </div>
                {med.mealRelation && (
                  <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>
                    Instruction: {med.mealRelation.replace("_", " ")}
                  </div>
                )}
                {med.assignedBy?.name && med.assignedBy._id !== carePlan.prescribedBy?._id && (
                  <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>
                    Prescribed by: {med.assignedBy.name}
                  </div>
                )}

                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                  {slots.map((slot) => {
                    const key = `${med.name}__${slot}`;
                    const isTaken = takenKeys.has(key);
                    const isBusy = submittingKey === key;

                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={isTaken || isBusy}
                        onClick={() => handleMarkTaken(med, slot)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: isTaken ? "default" : "pointer",
                          border: "1px solid",
                          borderColor: isTaken ? "#10b981" : "#0f172a",
                          background: isTaken ? "rgba(16, 185, 129, 0.16)" : "#0f172a",
                          color: isTaken ? "#065f46" : "#ffffff",
                        }}
                      >
                        {isTaken ? `${slot} · Taken` : isBusy ? "Saving..." : `Mark Taken (${slot})`}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}