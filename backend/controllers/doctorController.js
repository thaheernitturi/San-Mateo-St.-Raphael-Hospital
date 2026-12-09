import AdherenceLog from "../models/AdherenceLog.js";
import Appointment from "../models/Appointment.js";
import CarePlan from "../models/CarePlan.js";
import User from "../models/User.js";
import Vital from "../models/Vital.js";
import VitalLog from "../models/VitalLog.js";

async function getAssignedPatientIds(doctorId) {
  return Appointment.find({
    doctorId,
    status: { $ne: "cancelled" },
  }).distinct("patientId");
}

export async function canDoctorAccessPatient(doctorId, patientId) {
  const assigned = await Appointment.exists({
    doctorId,
    patientId,
    status: { $ne: "cancelled" },
  });
  return Boolean(assigned);
}

export async function getAssignedPatients(req, res, next) {
  try {
    const patientIds = await getAssignedPatientIds(req.user.userId);

    const patients = await User.find({
      _id: { $in: patientIds },
      role: "patient",
    })
      .select("_id name email thresholds createdAt")
      .lean();

    const appointments = await Appointment.find({
      doctorId: req.user.userId,
      patientId: { $in: patientIds },
      status: { $ne: "cancelled" },
    })
      .sort({ appointmentDate: -1, timeSlot: -1 })
      .lean();

    const latestVitals = await Vital.find({
      patientId: { $in: patientIds },
    })
      .sort({ recordedAt: -1, createdAt: -1 })
      .lean();

    const vitalByPatient = new Map();
    for (const v of latestVitals) {
      const key = v.patientId.toString();
      if (!vitalByPatient.has(key)) {
        vitalByPatient.set(key, v);
      }
    }

    const apptByPatient = new Map();
    for (const a of appointments) {
      const key = a.patientId.toString();
      if (!apptByPatient.has(key)) {
        apptByPatient.set(key, a);
      }
    }

    const result = patients.map((p) => {
      const key = p._id.toString();
      return {
        ...p,
        latestAppointment: apptByPatient.get(key) || null,
        latestVital: vitalByPatient.get(key) || null,
      };
    });

    return res.status(200).json({ patients: result });
  } catch (error) {
    next(error);
  }
}

export async function getPatientDetailsForDoctor(req, res, next) {
  try {
    const { patientId } = req.params;
    const allowed = await canDoctorAccessPatient(req.user.userId, patientId);

    if (!allowed) {
      return res
        .status(403)
        .json({ message: "Access denied: patient is not assigned to you" });
    }

    const patient = await User.findOne({ _id: patientId, role: "patient" })
      .select("_id name email thresholds createdAt")
      .lean();

    if (!patient) {
      return res.status(404).json({ message: "Patient not found" });
    }

    const appointments = await Appointment.find({
      doctorId: req.user.userId,
      patientId,
    })
      .sort({ appointmentDate: -1, timeSlot: -1 })
      .lean();

    const vitals = await Vital.find({ patientId })
      .sort({ recordedAt: -1, createdAt: -1 })
      .lean();

    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const adherenceLogs = await AdherenceLog.find({
      patientId,
      createdAt: { $gte: fourteenDaysAgo },
    })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ patient, appointments, vitals, adherenceLogs });
  } catch (error) {
    next(error);
  }
}

export async function recordAdherence(req, res, next) {
  try {
    const patientId = req.user.userId;
    const { medicationName, dosage = "", scheduledTime, status = "taken" } = req.body || {};

    if (!medicationName || !scheduledTime) {
      return res
        .status(400)
        .json({ message: "medicationName and scheduledTime are required" });
    }

    const activePlan = await CarePlan.findOne({ patientId, status: "active" })
      .sort({ updatedAt: -1 })
      .lean();

    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);

    const log = await AdherenceLog.findOneAndUpdate(
      {
        patientId,
        medicationName: String(medicationName).trim(),
        scheduledTime: String(scheduledTime).trim(),
        dateKey,
      },
      {
        $set: {
          carePlanId: activePlan?._id || null,
          dosage: String(dosage).trim(),
          status: status === "missed" ? "missed" : "taken",
          takenAt: now,
        },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();

    return res.status(200).json({ adherenceLog: log });
  } catch (error) {
    next(error);
  }
}

export async function updatePatientThresholds(req, res, next) {
  try {
    const { patientId } = req.params;
    const allowed = await canDoctorAccessPatient(req.user.userId, patientId);

    if (!allowed) {
      return res
        .status(403)
        .json({ message: "Access denied: patient is not assigned to you" });
    }

    const {
      systolicHigh,
      systolicLow,
      diastolicHigh,
      fastingSugarHigh,
      postMealSugarHigh,
    } = req.body || {};

    const updated = await User.findOneAndUpdate(
      { _id: patientId, role: "patient" },
      {
        $set: {
          "thresholds.systolicHigh": Number(systolicHigh),
          "thresholds.systolicLow": Number(systolicLow),
          "thresholds.diastolicHigh": Number(diastolicHigh),
          "thresholds.fastingSugarHigh": Number(fastingSugarHigh),
          "thresholds.postMealSugarHigh": Number(postMealSugarHigh),
        },
      },
      { returnDocument: "after" }
    )
      .select("_id name email thresholds")
      .lean();

    if (!updated) {
      return res.status(404).json({ message: "Patient not found" });
    }

    return res.status(200).json({ patient: updated });
  } catch (error) {
    next(error);
  }
}

function formatVitalAlertReason(v) {
  const parts = [];
  if (v.systolic != null || v.diastolic != null) {
    parts.push(`BP: ${v.systolic ?? "--"}/${v.diastolic ?? "--"} mmHg`);
  }
  if (v.fastingSugar != null) {
    parts.push(`Fasting Sugar: ${v.fastingSugar} mg/dL`);
  }
  if (v.postMealSugar != null) {
    parts.push(`Post-Meal Sugar: ${v.postMealSugar} mg/dL`);
  }
  if (v.notes) {
    parts.push(`Notes: ${v.notes}`);
  }
  return parts.join(" · ") || "Out-of-range vital reading";
}

export async function acknowledgeVitalAlert(req, res, next) {
  try {
    const vitalId = req.params.id || req.params.vitalId;
    const existing =
      (await Vital.findById(vitalId).lean()) || (await VitalLog.findById(vitalId).lean());

    if (!existing) {
      return res.status(404).json({ message: "Vital log not found" });
    }

    const allowed = await canDoctorAccessPatient(req.user.userId, existing.patientId);
    if (!allowed || existing.assignedDoctorId?.toString() !== req.user.userId.toString()) {
      return res
        .status(403)
        .json({ message: "Access denied: you do not monitor this patient" });
    }

    const now = new Date();
    const updatePayload = {
      acknowledged: true,
      reviewed: true,
      acknowledgedBy: req.user.userId,
      acknowledgedAt: now,
      reviewedBy: req.user.userId,
      reviewedAt: now,
    };

    if (req.body?.doctorNote !== undefined) {
      updatePayload.doctorNote = String(req.body.doctorNote).trim();
    }

    const updatedVital =
      (await Vital.findByIdAndUpdate(
        vitalId,
        { $set: updatePayload },
        { returnDocument: "after" }
      ).lean()) ||
      (await VitalLog.findByIdAndUpdate(
        vitalId,
        { $set: updatePayload },
        { returnDocument: "after" }
      ).lean());

    return res.status(200).json({ vital: updatedVital });
  } catch (error) {
    next(error);
  }
}

export async function getEscalationQueue(req, res, next) {
  try {
    const patientIds = await getAssignedPatientIds(req.user.userId);

    const alertVitals = await Vital.find({
      patientId: { $in: patientIds },
      assignedDoctorId: req.user.userId,
      flag: { $in: ["alert", "critical", "escalation"] },
      acknowledged: { $ne: true },
      reviewed: { $ne: true },
    })
      .populate("patientId", "name email thresholds")
      .sort({ recordedAt: -1, createdAt: -1 })
      .lean();

    const queue = alertVitals.map((v) => ({
      ...v,
      alertLevel: v.flag || "alert",
      escalationReason: formatVitalAlertReason(v),
    }));

    return res.status(200).json({ queue, escalations: queue });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorSchedule(req, res, next) {
  try {
    const doctorId = req.user.userId;
    const { date, status } = req.query;

    const filter = { doctorId };

    if (date) {
      filter.appointmentDate = date;
    }

    if (status && status !== "all") {
      filter.status = status;
    } else {
      filter.status = { $ne: "cancelled" };
    }

    const appointments = await Appointment.find(filter)
      .populate("patientId", "name email thresholds")
      .sort({ appointmentDate: 1, timeSlot: 1 })
      .lean();

    const patientIds = [
      ...new Set(
        appointments
          .map((a) => a.patientId?._id?.toString())
          .filter(Boolean)
      ),
    ];

    const [recentVitals, activeCarePlans] = await Promise.all([
      Vital.find({ patientId: { $in: patientIds } })
        .sort({ recordedAt: -1, createdAt: -1 })
        .lean(),
      CarePlan.find({ patientId: { $in: patientIds }, status: "active" })
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

    const vitalsByPatient = new Map();
    for (const v of recentVitals) {
      const key = v.patientId.toString();
      if (!vitalsByPatient.has(key)) {
        vitalsByPatient.set(key, []);
      }
      if (vitalsByPatient.get(key).length < 5) {
        vitalsByPatient.get(key).push(v);
      }
    }

    const carePlanByPatient = new Map();
    for (const cp of activeCarePlans) {
      const key = cp.patientId.toString();
      if (!carePlanByPatient.has(key)) {
        carePlanByPatient.set(key, cp);
      }
    }

    const schedule = appointments.map((apt) => {
      const key = apt.patientId?._id?.toString();
      const patientVitals = key ? vitalsByPatient.get(key) || [] : [];
      const hasUnacknowledgedAlert = patientVitals.some(
        (v) =>
          ["alert", "critical", "escalation"].includes(v.flag) &&
          !v.acknowledged &&
          !v.reviewed
      );

      return {
        ...apt,
        patientVitals,
        hasUnacknowledgedAlert,
        activeCarePlan: key ? carePlanByPatient.get(key) || null : null,
      };
    });

    return res.status(200).json({ appointments: schedule });
  } catch (error) {
    next(error);
  }
}

export async function completeAppointmentConsultation(req, res, next) {
  try {
    const { appointmentId } = req.params;
    const {
      diagnosis = "",
      clinicalAdvice = "",
      followUpDate = "",
      medications,
      instructions,
    } = req.body || {};

    const appointment = await Appointment.findOne({
      _id: appointmentId,
      doctorId: req.user.userId,
    });

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    const allowed = await canDoctorAccessPatient(
      req.user.userId,
      appointment.patientId
    );
    if (!allowed) {
      return res
        .status(403)
        .json({ message: "Access denied: patient is not assigned to you" });
    }

    appointment.consultationNotes = {
      diagnosis: String(diagnosis).trim(),
      clinicalAdvice: String(clinicalAdvice).trim(),
      followUpDate: String(followUpDate).trim(),
      updatedAt: new Date(),
    };
    appointment.status = "completed";
    await appointment.save();

    let updatedCarePlan = null;
    if (Array.isArray(medications) || instructions !== undefined) {
      const carePlanUpdate = {
        prescribedBy: req.user.userId,
        status: "active",
      };
      if (diagnosis) {
        carePlanUpdate.diagnosis = String(diagnosis).trim();
      }
      if (Array.isArray(medications)) {
        carePlanUpdate.medications = medications.map((med) => {
          const rawTimes = med.timesOfDay ?? med.timings ?? med.scheduleTimes ?? [];
          const timesOfDay = Array.isArray(rawTimes)
            ? rawTimes
                .flatMap((t) => String(t ?? "").split(","))
                .map((t) => t.trim())
                .filter(Boolean)
            : String(rawTimes || "")
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean);

          return {
            name: String(med.name || "").trim(),
            dosage: String(med.dosage || "As directed").trim(),
            timesOfDay,
            mealRelation: ["before_meal", "after_meal", "any"].includes(med.mealRelation)
              ? med.mealRelation
              : "any",
            assignedBy: req.user.userId,
          };
        });
      }
      if (instructions !== undefined) {
        carePlanUpdate.instructions = String(instructions).trim();
      }

      updatedCarePlan = await CarePlan.findOneAndUpdate(
        { patientId: appointment.patientId, status: "active" },
        { $set: carePlanUpdate },
        { upsert: true, returnDocument: "after" }
      )
        .populate("prescribedBy", "name specialization")
        .populate("medications.assignedBy", "name specialization")
        .lean();
    }

    return res.status(200).json({
      appointment,
      carePlan: updatedCarePlan,
    });
  } catch (error) {
    next(error);
  }
}

export const getAllPatients = getAssignedPatients;
export const getPatientClinicalDetails = getPatientDetailsForDoctor;