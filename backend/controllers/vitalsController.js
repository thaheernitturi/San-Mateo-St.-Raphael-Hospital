import Appointment from "../models/Appointment.js";
import User from "../models/User.js";
import Vital from "../models/Vital.js";

async function getAssignedDoctorForPatient(patientId) {
  const latestAppt = await Appointment.findOne({
    patientId,
    status: { $ne: "cancelled" },
  })
    .sort({ createdAt: -1 })
    .lean();

  if (latestAppt?.doctorId) {
    return latestAppt.doctorId;
  }

  const fallbackDoctor = await User.findOne({ role: "doctor" }).select("_id").lean();
  return fallbackDoctor?._id || null;
}

export async function canDoctorAccessPatient(doctorId, patientId) {
  const assignedAppt = await Appointment.findOne({
    doctorId,
    patientId,
    status: { $ne: "cancelled" },
  }).lean();

  return Boolean(assignedAppt);
}

function evaluateVitalFlag(payload, thresholds = {}) {
  const highSys = thresholds.systolicHigh ?? 140;
  const lowSys = thresholds.systolicLow ?? 90;
  const highDia = thresholds.diastolicHigh ?? 90;
  const fastingHigh = thresholds.fastingSugarHigh ?? thresholds.sugarHigh ?? 126;
  const postMealHigh = thresholds.postMealSugarHigh ?? thresholds.sugarHigh ?? 180;

  if (
    (payload.systolic != null && (payload.systolic >= highSys || payload.systolic <= lowSys)) ||
    (payload.diastolic != null && payload.diastolic >= highDia) ||
    (payload.fastingSugar != null && payload.fastingSugar >= fastingHigh) ||
    (payload.postMealSugar != null && payload.postMealSugar >= postMealHigh)
  ) {
    return "alert";
  }

  return "normal";
}

export async function createVitals(req, res, next) {
  try {
    const patientId = req.user.userId;
    const { systolic, diastolic, fastingSugar, postMealSugar, notes, recordedAt } = req.body;

    if (
      systolic == null &&
      diastolic == null &&
      fastingSugar == null &&
      postMealSugar == null
    ) {
      return res
        .status(400)
        .json({ message: "Provide at least one blood pressure or blood sugar reading" });
    }

    const patient = await User.findById(patientId).select("thresholds").lean();
    const assignedDoctorId = await getAssignedDoctorForPatient(patientId);

    const payload = {
      systolic: systolic != null ? Number(systolic) : null,
      diastolic: diastolic != null ? Number(diastolic) : null,
      fastingSugar: fastingSugar != null ? Number(fastingSugar) : null,
      postMealSugar: postMealSugar != null ? Number(postMealSugar) : null,
    };

    const flag = evaluateVitalFlag(payload, patient?.thresholds);

    const vital = await Vital.create({
      patientId,
      assignedDoctorId,
      ...payload,
      flag,
      notes: (notes || "").trim(),
      recordedAt: recordedAt ? new Date(recordedAt) : new Date(),
    });

    return res.status(201).json({ vital });
  } catch (error) {
    next(error);
  }
}

export async function getVitals(req, res, next) {
  try {
    const { patientId } = req.query;

    if (req.user.role === "doctor") {
      if (!patientId) {
        return res.status(400).json({ message: "patientId is required for doctor vitals lookup" });
      }

      const allowed = await canDoctorAccessPatient(req.user.userId, patientId);
      if (!allowed) {
        return res.status(403).json({ message: "Access denied: patient is not assigned to you" });
      }

      const vitals = await Vital.find({ patientId })
        .populate("assignedDoctorId", "name specialization")
        .sort({ recordedAt: -1, createdAt: -1 })
        .lean();

      return res.status(200).json({ vitals });
    }

    const vitals = await Vital.find({ patientId: req.user.userId })
      .populate("assignedDoctorId", "name specialization")
      .sort({ recordedAt: -1, createdAt: -1 })
      .lean();

    return res.status(200).json({ vitals });
  } catch (error) {
    next(error);
  }
}