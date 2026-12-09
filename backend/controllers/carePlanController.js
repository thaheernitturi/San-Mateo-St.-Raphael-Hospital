import CarePlan from "../models/CarePlan.js";

function normalizeTimesOfDay(rawTimes) {
  if (Array.isArray(rawTimes)) {
    return rawTimes
      .flatMap((t) => String(t ?? "").split(","))
      .map((t) => t.trim())
      .filter(Boolean);
  }
  if (typeof rawTimes === "string") {
    return rawTimes
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeMedications(medications, doctorId) {
  if (!Array.isArray(medications)) return [];

  return medications
    .filter((med) => med && String(med.name || "").trim())
    .map((med) => {
      const parsedSlots = normalizeTimesOfDay(
        med.timesOfDay ?? med.timings ?? med.scheduleTimes ?? med.times ?? med.frequency
      );

      return {
        name: String(med.name).trim(),
        dosage: String(med.dosage || "As directed").trim(),
        timesOfDay: parsedSlots,
        mealRelation: ["before_meal", "after_meal", "any"].includes(med.mealRelation)
          ? med.mealRelation
          : "any",
        assignedBy: doctorId,
        startDate: med.startDate || undefined,
        endDate: med.endDate || undefined,
      };
    });
}

export async function getMyCarePlan(req, res, next) {
  try {
    const carePlan = await CarePlan.findOne({
      patientId: req.user.userId,
      status: "active",
    })
      .populate("prescribedBy", "name specialization")
      .populate("medications.assignedBy", "name specialization")
      .sort({ updatedAt: -1 })
      .lean();

    return res.status(200).json({ carePlan: carePlan || null });
  } catch (error) {
    next(error);
  }
}

export async function upsertCarePlan(req, res, next) {
  try {
    if (req.user.role !== "doctor") {
      return res.status(403).json({ message: "Only doctors can assign or update care plans" });
    }

    const {
      patientId,
      diagnosis = "",
      medications = [],
      redFlagSymptoms = [],
      status = "active",
    } = req.body || {};

    if (!patientId) {
      return res.status(400).json({ message: "patientId is required to assign a care plan" });
    }

    const normalizedMeds = normalizeMedications(medications, req.user.userId);
    const normalizedSymptoms = Array.isArray(redFlagSymptoms)
      ? redFlagSymptoms.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean)
      : [];

    const carePlan = await CarePlan.findOneAndUpdate(
      { patientId },
      {
        $set: {
          patientId,
          prescribedBy: req.user.userId,
          diagnosis: String(diagnosis).trim(),
          medications: normalizedMeds,
          redFlagSymptoms: normalizedSymptoms,
          status,
          sentReminderKeys: [],
        },
      },
      { upsert: true, returnDocument: "after" }
    )
      .populate("prescribedBy", "name specialization")
      .populate("medications.assignedBy", "name specialization")
      .lean();

    return res.status(200).json({ carePlan });
  } catch (error) {
    next(error);
  }
}