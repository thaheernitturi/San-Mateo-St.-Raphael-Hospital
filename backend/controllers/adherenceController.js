import AdherenceLog from "../models/AdherenceLog.js";

function getTodayDateKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function getMyAdherenceLogs(req, res, next) {
  try {
    const dateKey = req.query.date || getTodayDateKey();
    const logs = await AdherenceLog.find({
      patientId: req.user.userId,
      dateKey,
    }).lean();

    return res.status(200).json({ dateKey, logs });
  } catch (error) {
    next(error);
  }
}

export async function upsertDoseAdherence(req, res, next) {
  try {
    const {
      carePlanId,
      medicationName,
      dosage = "",
      scheduledTime,
      status,
      dateKey = getTodayDateKey(),
    } = req.body;

    if (
      !medicationName ||
      !scheduledTime ||
      !["taken", "missed", "skipped"].includes(status)
    ) {
      return res.status(400).json({
        message:
          "medicationName, scheduledTime, and status ('taken' | 'missed') are required",
      });
    }

    const normalizedStatus = status === "taken" ? "taken" : "missed";
    const now = new Date();

    const updated = await AdherenceLog.findOneAndUpdate(
      {
        patientId: req.user.userId,
        dateKey,
        medicationName: String(medicationName).trim(),
        scheduledTime: String(scheduledTime).trim(),
      },
      {
        $set: {
          carePlanId: carePlanId || undefined,
          dosage: String(dosage).trim(),
          status: normalizedStatus,
          takenAt: normalizedStatus === "taken" ? now : undefined,
          loggedAt: now,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true }
    ).lean();

    return res.status(200).json({ log: updated });
  } catch (error) {
    next(error);
  }
}