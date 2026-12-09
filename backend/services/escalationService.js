import VitalLog from "../models/VitalLog.js";

export async function evaluateVitalRisk({ patient, activePlan, type, readings, symptoms = [] }) {
  const thresholds = patient.thresholds || {};
  const redFlags = activePlan?.redFlagSymptoms || [];

  const matchedRedFlags = symptoms
    .map((item) => item.toLowerCase().trim())
    .filter((item) => redFlags.includes(item));

  if (matchedRedFlags.length > 0) {
    return {
      alertLevel: "critical",
      escalationReason: `Red-flag symptom reported: ${matchedRedFlags.join(", ")}`,
    };
  }

  let outOfRange = false;
  let detail = "";

  if (type === "bp") {
    const systolicHigh = thresholds.systolicHigh ?? 140;
    const systolicLow = thresholds.systolicLow ?? 90;
    const diastolicHigh = thresholds.diastolicHigh ?? 90;

    if (readings.systolic >= systolicHigh || readings.diastolic >= diastolicHigh) {
      outOfRange = true;
      detail = `Elevated BP (${readings.systolic}/${readings.diastolic} mmHg)`;
    } else if (readings.systolic <= systolicLow) {
      outOfRange = true;
      detail = `Low BP (${readings.systolic}/${readings.diastolic} mmHg)`;
    }
  } else if (type === "blood_sugar") {
    const limit =
      readings.context === "fasting"
        ? thresholds.fastingSugarHigh ?? 126
        : thresholds.postMealSugarHigh ?? 180;

    if (readings.value >= limit) {
      outOfRange = true;
      detail = `Elevated ${readings.context || "glucose"} (${readings.value} mg/dL)`;
    }
  }

  if (!outOfRange) {
    return { alertLevel: "normal", escalationReason: null };
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const previousWarning = await VitalLog.findOne({
    patientId: patient._id,
    type,
    alertLevel: "warning",
    recordedAt: { $gte: since },
  }).lean();

  if (previousWarning) {
    return {
      alertLevel: "critical",
      escalationReason: `2-Strike Escalation: ${detail} within 24 hours`,
    };
  }

  return {
    alertLevel: "warning",
    escalationReason: detail,
  };
}