import { useMemo, useState } from "react";

export default function WeeklyVitalsChart({ vitals = [] }) {
  const [metric, setMetric] = useState("bp");

  const points = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return vitals
      .filter((v) => {
        const ts = new Date(v.recordedAt || v.createdAt || 0).getTime();
        return v.type === metric && ts >= sevenDaysAgo;
      })
      .sort((a, b) => new Date(a.recordedAt || a.createdAt) - new Date(b.recordedAt || b.createdAt))
      .map((v, idx) => {
        const d = new Date(v.recordedAt || v.createdAt);
        const label = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
        return {
          id: v._id || idx,
          label,
          systolic: Number(v.readings?.systolic || 0),
          diastolic: Number(v.readings?.diastolic || 0),
          sugar: Number(v.readings?.value || 0),
          alertLevel: v.alertLevel,
        };
      });
  }, [vitals, metric]);

  const width = 560;
  const height = 210;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const valuesForScale =
    metric === "bp"
      ? points.flatMap((p) => [p.systolic, p.diastolic]).filter((n) => n > 0)
      : points.map((p) => p.sugar).filter((n) => n > 0);

  const minVal = valuesForScale.length ? Math.max(0, Math.min(...valuesForScale) - 15) : 40;
  const maxVal = valuesForScale.length ? Math.max(...valuesForScale) + 15 : 200;

  function toX(index) {
    if (points.length <= 1) return padLeft + plotW / 2;
    return padLeft + (index / (points.length - 1)) * plotW;
  }

  function toY(val) {
    const span = maxVal - minVal || 1;
    return padTop + plotH - ((val - minVal) / span) * plotH;
  }

  function buildPath(key) {
    return points
      .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${toX(idx).toFixed(1)} ${toY(pt[key]).toFixed(1)}`)
      .join(" ");
  }

  return (
    <section className="glass-panel" style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>7-Day Vitals Trend</h2>
          <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
            {metric === "bp" ? "Systolic (top line) & Diastolic (bottom line) in mmHg" : "Blood Sugar readings in mg/dL"}
          </p>
        </div>

        <select
          value={metric}
          onChange={(e) => setMetric(e.target.value)}
          className="glass-input"
          style={{ width: "auto", minWidth: 165 }}
        >
          <option value="bp">Blood Pressure (7d)</option>
          <option value="blood_sugar">Blood Sugar (7d)</option>
        </select>
      </div>

      {points.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>
          No {metric === "bp" ? "blood pressure" : "blood sugar"} readings recorded in the past 7 days.
        </p>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", height: "auto", display: "block" }}>
          <line
            x1={padLeft}
            y1={padTop + plotH}
            x2={width - padRight}
            y2={padTop + plotH}
            stroke="rgba(255,255,255,0.22)"
          />
          <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="rgba(255,255,255,0.22)" />

          <text x={8} y={padTop + 6} fill="rgba(255,255,255,0.65)" fontSize="11">
            {Math.round(maxVal)}
          </text>
          <text x={8} y={padTop + plotH} fill="rgba(255,255,255,0.65)" fontSize="11">
            {Math.round(minVal)}
          </text>

          {metric === "bp" ? (
            <>
              <path d={buildPath("systolic")} fill="none" stroke="#6ee7b7" strokeWidth="2.5" />
              <path d={buildPath("diastolic")} fill="none" stroke="#a7f3d0" strokeWidth="2" strokeDasharray="4 3" />
              {points.map((pt, idx) => (
                <g key={pt.id}>
                  <circle cx={toX(idx)} cy={toY(pt.systolic)} r="4" fill="#6ee7b7" />
                  <circle cx={toX(idx)} cy={toY(pt.diastolic)} r="3.5" fill="#a7f3d0" />
                  <text x={toX(idx)} y={height - 8} textAnchor="middle" fill="rgba(255,255,255,0.72)" fontSize="11">
                    {pt.label}
                  </text>
                </g>
              ))}
            </>
          ) : (
            <>
              <path d={buildPath("sugar")} fill="none" stroke="#6ee7b7" strokeWidth="2.5" />
              {points.map((pt, idx) => (
                <g key={pt.id}>
                  <circle cx={toX(idx)} cy={toY(pt.sugar)} r="4" fill="#6ee7b7" />
                  <text x={toX(idx)} y={height - 8} textAnchor="middle" fill="rgba(255,255,255,0.72)" fontSize="11">
                    {pt.label}
                  </text>
                </g>
              ))}
            </>
          )}
        </svg>
      )}
    </section>
  );
}