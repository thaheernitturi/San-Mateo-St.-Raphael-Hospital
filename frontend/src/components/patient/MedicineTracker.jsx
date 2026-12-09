import { useEffect, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "";

export default function MedicineTracker({ token, carePlan }) {
  const [statusMap, setStatusMap] = useState({});
  const [savingKey, setSavingKey] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    let active = true;

    async function loadTodayLogs() {
      try {
        const res = await fetch(`${API_BASE}/api/adherence/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to load adherence logs");
        if (!active) return;

        const mapped = {};
        for (const log of data.logs || []) {
          mapped[`${log.medicationName}__${log.scheduledTime}`] = log.status;
        }
        setStatusMap(mapped);
      } catch (err) {
        if (active) setError(err.message);
      }
    }

    loadTodayLogs();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleLogDose(med, time, status) {
    const key = `${med.name}__${time}`;
    setSavingKey(key);
    setError("");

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
          dosage: med.dosage,
          scheduledTime: time,
          status,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save dose status");

      setStatusMap((prev) => ({ ...prev, [key]: status }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingKey("");
    }
  }

  const doses = [];
  for (const med of carePlan?.medications || []) {
    for (const time of med.timesOfDay || []) {
      doses.push({ med, time });
    }
  }

  return (
    <section className="glass-panel" style={{ padding: 24 }}>
      <h2 style={{ margin: "0 0 6px", fontSize: 18 }}>Today&apos;s Medication Adherence</h2>
      <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--text-muted)" }}>
        Synced directly to your clinical care record.
      </p>

      {error && <p style={{ margin: "0 0 12px", fontSize: 13, color: "#fecaca" }}>{error}</p>}

      {doses.length === 0 ? (
        <p style={{ margin: 0, color: "var(--text-muted)", fontSize: 14 }}>
          No scheduled doses in your active care plan.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {doses.map(({ med, time }) => {
            const key = `${med.name}__${time}`;
            const currentStatus = statusMap[key];
            const isSaving = savingKey === key;

            return (
              <div
                key={key}
                style={{
                  padding: 14,
                  borderRadius: 12,
                  border: "1px solid var(--glass-border)",
                  background: "rgba(6, 46, 35, 0.42)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <strong>{med.name}</strong> · <span>{med.dosage}</span>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                    Scheduled: {time} ({med.mealRelation?.replace("_", " ") || "any"})
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleLogDose(med, time, "taken")}
                    className={currentStatus === "taken" ? "glass-btn-primary" : "glass-btn-secondary"}
                  >
                    {currentStatus === "taken" ? "Taken ✓" : "Mark Taken"}
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleLogDose(med, time, "skipped")}
                    className="glass-btn-secondary"
                    style={
                      currentStatus === "skipped"
                        ? { borderColor: "#fca5a5", color: "#fecaca" }
                        : undefined
                    }
                  >
                    {currentStatus === "skipped" ? "Skipped" : "Skip"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}