import nodemailer from "nodemailer";
import CarePlan from "../models/CarePlan.js";
import AdherenceLog from "../models/AdherenceLog.js";

function getTransporter() {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp-relay.brevo.com",
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    tls: {
      rejectUnauthorized: false,
    },
  });
}

export function normalizeToHHMM(value) {
  const raw = String(value || "").trim().toUpperCase();

  const ampmMatch = raw.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (ampmMatch) {
    let hour = Number(ampmMatch[1]);
    const minute = ampmMatch[2] || "00";
    const period = ampmMatch[3];

    if (period === "PM" && hour !== 12) hour += 12;
    if (period === "AM" && hour === 12) hour = 0;

    return `${String(hour).padStart(2, "0")}:${minute}`;
  }

  const hhmmMatch = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (hhmmMatch) {
    return `${hhmmMatch[1].padStart(2, "0")}:${hhmmMatch[2]}`;
  }

  return raw;
}

function formatHHMM(date, timeZone = "Asia/Kolkata") {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === "hour")?.value || "00";
  const minute = parts.find((p) => p.type === "minute")?.value || "00";
  return `${hour}:${minute}`;
}

function formatDateKey(date, timeZone = "Asia/Kolkata") {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export async function runMedicineReminderCron({
  now = new Date(),
  timeZone = "Asia/Kolkata",
} = {}) {
  const currentHHMM = formatHHMM(now, timeZone);
  const dateKey = formatDateKey(now, timeZone);
  const transporter = getTransporter();

  const activePlans = await CarePlan.find({
    status: "active",
    "medications.0": { $exists: true },
  })
    .populate("patientId", "name email")
    .populate("prescribedBy", "name specialization")
    .populate("medications.assignedBy", "name specialization");

  const dispatched = [];

  for (const plan of activePlans) {
    const patient = plan.patientId;
    if (!patient?._id || !patient?.email) continue;

    const todayTakenLogs = await AdherenceLog.find({
      patientId: patient._id,
      dateKey,
      status: "taken",
    })
      .select("medicationName scheduledTime")
      .lean();

    const takenSet = new Set(
      todayTakenLogs.map(
        (log) => `${log.medicationName}__${normalizeToHHMM(log.scheduledTime)}`
      )
    );

    const alreadySent = new Set(plan.sentReminderKeys || []);
    let planUpdated = false;

    for (const med of plan.medications || []) {
      const times = Array.isArray(med.timesOfDay) ? med.timesOfDay : [];
      const assignedDoctorName =
        med.assignedBy?.name || plan.prescribedBy?.name || "Assigned Doctor";

      for (const rawTime of times) {
        const scheduledHHMM = normalizeToHHMM(rawTime);
        if (scheduledHHMM !== currentHHMM) continue;

        if (takenSet.has(`${med.name}__${scheduledHHMM}`)) continue;

        const slotKey = `${dateKey}:${med.name}:${scheduledHHMM}`;
        if (alreadySent.has(slotKey)) continue;

        alreadySent.add(slotKey);
        plan.sentReminderKeys.push(slotKey);
        planUpdated = true;

        const subject = `Tablet Reminder: ${med.name} (${med.dosage}) · ${rawTime}`;
        const text = [
          `Hello ${patient.name},`,
          "",
          "This is your scheduled tablet reminder from San Mateo St. Raphael Hospital:",
          `- Tablet: ${med.name}`,
          `- Dosage: ${med.dosage}`,
          `- Scheduled Time: ${rawTime} (${scheduledHHMM})`,
          `- Assigned By: ${assignedDoctorName}`,
          `- Instructions: ${(med.mealRelation || "any").replace("_", " ")}`,
        ].join("\n");

        if (transporter) {
          try {
            await transporter.sendMail({
              from:
                process.env.SMTP_FROM ||
                '"San Mateo St. Raphael Hospital <thaheernitturi@gmail.com>"',
              to: patient.email,
              subject,
              text,
            });
          } catch (err) {
            console.error(
              `[Medicine Reminder Email Failed] -> ${patient.email} (${med.name}):`,
              err.message
            );
          }
        }

        dispatched.push({
          patientId: patient._id,
          patientEmail: patient.email,
          medication: med.name,
          timeLabel: rawTime,
          assignedDoctor: assignedDoctorName,
        });
      }
    }

    if (planUpdated) {
      await plan.save();
    }
  }

  return dispatched;
}