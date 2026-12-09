import crypto from "crypto";
import mongoose from "mongoose";
import Appointment from "../models/Appointment.js";
import User from "../models/User.js";
import { sendAppointmentConfirmationEmail } from "../utils/sendAppointmentEmail.js";

const DEFAULT_SLOTS = [
  "09:00 AM",
  "09:30 AM",
  "10:00 AM",
  "10:30 AM",
  "11:00 AM",
  "02:00 PM",
  "02:30 PM",
  "03:00 PM",
  "03:30 PM",
  "04:00 PM",
];

const FALLBACK_DOCTORS = [
  { _id: "doc-1", name: "Dr. Marcus", email: "", specialization: "Internal Medicine", consultationFee: 500 },
  { _id: "doc-2", name: "Dr. Chase", email: "", specialization: "Intensive Care", consultationFee: 500 },
  { _id: "doc-3", name: "Dr. James", email: "", specialization: "Oncology", consultationFee: 500 },
  { _id: "doc-4", name: "Dr. House", email: "", specialization: "Diagnostic Medicine", consultationFee: 500 },
  { _id: "doc-5", name: "Dr. Morgan", email: "", specialization: "General Surgery", consultationFee: 500 },
  { _id: "doc-6", name: "Dr. Alex", email: "", specialization: "Pediatric Surgery", consultationFee: 500 },
  { _id: "doc-7", name: "Dr. Audrey", email: "", specialization: "Cardiothoracic Surgery", consultationFee: 500 },
  { _id: "doc-8", name: "Dr. Claire", email: "", specialization: "Trauma Surgery", consultationFee: 500 },
  { _id: "doc-9", name: "Dr. Neil", email: "", specialization: "Cardiothoracic Surgery", consultationFee: 500 },
  { _id: "doc-10", name: "Dr. Shaun", email: "", specialization: "Surgical Residency", consultationFee: 500 },
];

function getCashfreeBaseUrl() {
  const env = String(process.env.CASHFREE_ENV || "").toLowerCase();
  return env === "production"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";
}

function getCashfreeHeaders() {
  return {
    "Content-Type": "application/json",
    "x-client-id": process.env.CASHFREE_APP_ID,
    "x-client-secret": process.env.CASHFREE_SECRET_KEY,
    "x-api-version": process.env.CASHFREE_API_VERSION || "2023-08-01",
  };
}

export async function getDepartmentsAndDoctors(req, res, next) {
  try {
    const doctors = await User.find({ role: "doctor" })
      .select("_id name email specialization consultationFee")
      .sort({ name: 1 })
      .lean();

    const departments = [...new Set(doctors.map((d) => d.specialization).filter(Boolean))];

    return res.status(200).json({ departments, doctors });
  } catch (error) {
    next(error);
  }
}

export async function getAvailableSlots(req, res, next) {
  try {
    const { doctorId, date } = req.query;

    if (!doctorId || !date) {
      return res.status(400).json({ message: "doctorId and date are required" });
    }

    if (!mongoose.Types.ObjectId.isValid(doctorId)) {
      return res.status(200).json({ availableSlots: DEFAULT_SLOTS });
    }

    const booked = await Appointment.find({
      doctorId,
      $or: [{ slotDate: date }, { appointmentDate: date }],
      status: { $ne: "cancelled" },
    })
      .select("timeSlot slotTime")
      .lean();

    const bookedSet = new Set(
      booked.map((item) => item.timeSlot || item.slotTime).filter(Boolean)
    );
    const availableSlots = DEFAULT_SLOTS.filter((slot) => !bookedSet.has(slot));

    return res.status(200).json({ availableSlots });
  } catch (error) {
    next(error);
  }
}

export async function createAppointment(req, res, next) {
  try {
    const body = req.body || {};
    const doctorId = body.doctorId;
    const department = String(body.department || "").trim();
    const dateValue = String(body.appointmentDate || body.slotDate || "").trim();
    const slotValue = String(body.timeSlot || body.slotTime || "").trim();
    const patientDetails = body.patientDetails || {};

    const fullName = String(patientDetails.fullName || body.patientName || "").trim();
    const phone = String(patientDetails.phone || body.patientPhone || "").trim();
    const age = Number(patientDetails.age ?? body.patientAge);
    const reason = String(patientDetails.reason || body.reason || "").trim();
    const notes = String(patientDetails.notes || body.notes || "").trim();
    const emailInput = String(patientDetails.email || body.patientEmail || "").trim();

    if (!doctorId || !department || !dateValue || !slotValue) {
      return res
        .status(400)
        .json({ message: "Department, doctor, date, and time slot are required" });
    }

    if (!fullName || !phone || !Number.isFinite(age) || age <= 0 || !reason) {
      return res
        .status(400)
        .json({ message: "Patient full name, phone, age, and reason are required" });
    }

    let doctor = null;
    if (mongoose.Types.ObjectId.isValid(doctorId)) {
      doctor = await User.findOne({ _id: doctorId, role: "doctor" }).lean();
    }

    const fallbackMatch = FALLBACK_DOCTORS.find((d) => d._id === doctorId);
    if (!doctor) {
      doctor =
        (await User.findOne({ role: "doctor" }).lean()) || fallbackMatch || null;
    }

    if (!doctor) {
      return res.status(404).json({ message: "Selected doctor not found" });
    }

    const doctorObjectId = mongoose.Types.ObjectId.isValid(doctor._id)
      ? doctor._id
      : (await User.findOne({ role: "doctor" }).select("_id").lean())?._id || null;

    if (!doctorObjectId) {
      return res.status(400).json({
        message:
          "No doctor account exists in the database yet. Please create a doctor user first or select a database doctor.",
      });
    }

    const patientUser = await User.findById(req.user.userId).select("email name phone").lean();

    const conflict = await Appointment.findOne({
      doctorId: doctorObjectId,
      $or: [{ slotDate: dateValue }, { appointmentDate: dateValue }],
      $and: [{ $or: [{ timeSlot: slotValue }, { slotTime: slotValue }] }],
      status: { $ne: "cancelled" },
    }).lean();

    if (conflict) {
      return res
        .status(409)
        .json({ message: "This time slot is already booked for the selected doctor" });
    }

    const amount = Number(
      doctor.consultationFee ?? body.amount ?? body.consultationFee ?? 500
    );
    const orderId = `appt_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const recipientEmail = emailInput || patientUser?.email || "";

    const appointment = await Appointment.create({
      patientId: req.user.userId,
      doctorId: doctorObjectId,
      doctorName: fallbackMatch?.name || doctor.name || "",
      department,
      slotDate: dateValue,
      appointmentDate: dateValue,
      slotTime: slotValue,
      timeSlot: slotValue,
      amount,
      currency: "INR",
      reason,
      status: "pending_payment",
      paymentStatus: "pending",
      cashfreeOrderId: orderId,
      patientDetails: {
        fullName,
        email: recipientEmail,
        phone,
        age,
        reason,
        notes,
      },
    });

    const cleanPhone = String(phone || patientUser?.phone || "9999999999")
      .replace(/\D/g, "")
      .slice(-10)
      .padStart(10, "9");

    if (!process.env.CASHFREE_APP_ID || !process.env.CASHFREE_SECRET_KEY) {
      return res.status(500).json({
        message: "Cashfree credentials are not configured on the server",
        appointment,
      });
    }

    const returnUrl = `${
      process.env.APP_BASE_URL || "http://localhost:5173"
    }/appointments?order_id={order_id}`;

    const notifyUrl = `${
      process.env.API_BASE_URL || "http://localhost:5000"
    }/api/payments/cashfree/webhook`;

    const cfRes = await fetch(`${getCashfreeBaseUrl()}/orders`, {
      method: "POST",
      headers: getCashfreeHeaders(),
      body: JSON.stringify({
        order_id: orderId,
        order_amount: Number(amount.toFixed(2)),
        order_currency: "INR",
        order_note: `Appointment with ${doctor.name} (${department}) on ${dateValue} at ${slotValue}`,
        customer_details: {
          customer_id: String(req.user.userId),
          customer_name: fullName,
          customer_email: recipientEmail || "patient@sanmateo.local",
          customer_phone: cleanPhone,
        },
        order_meta: {
          return_url: returnUrl,
          notify_url: notifyUrl,
        },
      }),
    });

    const cfData = await cfRes.json().catch(() => ({}));
    if (!cfRes.ok) {
      appointment.status = "cancelled";
      appointment.paymentStatus = "failed";
      appointment.cancelledAt = new Date();
      await appointment.save();
      return res.status(502).json({
        message: cfData.message || "Failed to initiate Cashfree payment",
      });
    }

    appointment.cfOrderId = cfData.cf_order_id || "";
    appointment.paymentSessionId = cfData.payment_session_id || "";
    await appointment.save();

    const isProd = String(process.env.CASHFREE_ENV || "").toLowerCase() === "production";

    return res.status(201).json({
      appointment,
      orderId,
      paymentSessionId: cfData.payment_session_id,
      cashfreeEnv: isProd ? "production" : "sandbox",
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyAppointmentPayment(req, res, next) {
  try {
    const { orderId } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ message: "orderId is required" });
    }

    const appointment = await Appointment.findOne({ cashfreeOrderId: orderId }).populate(
      "doctorId",
      "name email specialization consultationFee"
    );

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found for this order" });
    }

    const cfRes = await fetch(`${getCashfreeBaseUrl()}/orders/${orderId}`, {
      method: "GET",
      headers: getCashfreeHeaders(),
    });

    const cfData = await cfRes.json().catch(() => ({}));
    if (!cfRes.ok) {
      return res.status(502).json({
        message: cfData.message || "Failed to verify payment with Cashfree",
      });
    }

    let emailSent = false;
    let emailError;

    if (cfData.order_status === "PAID") {
      const wasAlreadyPaid = String(appointment.paymentStatus || "").toLowerCase() === "paid";
      appointment.paymentStatus = "paid";
      if (appointment.status !== "completed" && appointment.status !== "cancelled") {
        appointment.status = "confirmed";
      }
      if (!appointment.paidAt) {
        appointment.paidAt = new Date();
      }
      await appointment.save();

      if (!wasAlreadyPaid) {
        const patientUser = await User.findById(appointment.patientId).select("email").lean();
        const toEmail = (appointment.patientDetails?.email || patientUser?.email || "").trim();
        const doctorName = appointment.doctorId?.name || appointment.doctorName || "Assigned Doctor";

        const emailResult = await sendAppointmentConfirmationEmail({
          toEmail,
          patientName: appointment.patientDetails?.fullName || "Patient",
          doctorName,
          department: appointment.department,
          appointmentDate: appointment.appointmentDate || appointment.slotDate,
          timeSlot: appointment.timeSlot || appointment.slotTime,
          reason: appointment.patientDetails?.reason || appointment.reason || "",
        });
        emailSent = emailResult.sent;
        emailError = emailResult.sent ? undefined : emailResult.reason;
        if (!emailSent) {
          console.warn("Appointment confirmation email not sent:", emailError);
        }
      }
    } else if (cfData.order_status === "EXPIRED") {
      appointment.paymentStatus = "expired";
      appointment.status = "cancelled";
      appointment.cancelledAt = new Date();
      await appointment.save();
    }

    return res.status(200).json({
      orderStatus: cfData.order_status,
      appointment,
      emailSent,
      emailError,
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelAppointment(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid appointment ID" });
    }

    const appointment = await Appointment.findById(id).populate(
      "doctorId",
      "name email specialization consultationFee"
    );

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    const isOwner = String(appointment.patientId) === String(req.user.userId);
    const isAssignedDoctor =
      req.user.role === "doctor" &&
      String(appointment.doctorId?._id || appointment.doctorId) === String(req.user.userId);

    if (!isOwner && !isAssignedDoctor) {
      return res.status(403).json({ message: "Not authorized to cancel this appointment" });
    }

    if (appointment.status === "completed") {
      return res.status(400).json({ message: "Completed appointments cannot be cancelled" });
    }

    if (appointment.status === "cancelled") {
      return res.status(200).json({ appointment });
    }

    appointment.status = "cancelled";
    appointment.cancelledAt = new Date();
    await appointment.save();

    return res.status(200).json({ appointment });
  } catch (error) {
    next(error);
  }
}

export async function rescheduleAppointment(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid appointment ID" });
    }

    const nextDate = String(req.body?.appointmentDate || req.body?.slotDate || "").trim();
    const nextSlot = String(req.body?.timeSlot || req.body?.slotTime || "").trim();

    if (!nextDate || !nextSlot) {
      return res.status(400).json({ message: "New appointment date and time slot are required" });
    }

    if (!DEFAULT_SLOTS.includes(nextSlot)) {
      return res.status(400).json({ message: "Invalid time slot selected" });
    }

    const appointment = await Appointment.findById(id).populate(
      "doctorId",
      "name email specialization consultationFee"
    );

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    const isOwner = String(appointment.patientId) === String(req.user.userId);
    const isAssignedDoctor =
      req.user.role === "doctor" &&
      String(appointment.doctorId?._id || appointment.doctorId) === String(req.user.userId);

    if (!isOwner && !isAssignedDoctor) {
      return res.status(403).json({ message: "Not authorized to reschedule this appointment" });
    }

    if (appointment.status === "cancelled" || appointment.status === "completed") {
      return res.status(400).json({
        message: `${appointment.status.replace("_", " ")} appointments cannot be rescheduled`,
      });
    }

    const doctorObjectId = appointment.doctorId?._id || appointment.doctorId;
    if (doctorObjectId && mongoose.Types.ObjectId.isValid(doctorObjectId)) {
      const conflict = await Appointment.findOne({
        _id: { $ne: appointment._id },
        doctorId: doctorObjectId,
        $or: [{ slotDate: nextDate }, { appointmentDate: nextDate }],
        $and: [{ $or: [{ timeSlot: nextSlot }, { slotTime: nextSlot }] }],
        status: { $ne: "cancelled" },
      }).lean();

      if (conflict) {
        return res
          .status(409)
          .json({ message: "Selected date and time slot is already booked for this doctor" });
      }
    }

    appointment.appointmentDate = nextDate;
    appointment.slotDate = nextDate;
    appointment.timeSlot = nextSlot;
    appointment.slotTime = nextSlot;
    appointment.rescheduledAt = new Date();
    await appointment.save();

    return res.status(200).json({ appointment });
  } catch (error) {
    next(error);
  }
}

export async function getPatientAppointments(req, res, next) {
  try {
    const appointments = await Appointment.find({ patientId: req.user.userId })
      .populate("doctorId", "name email specialization consultationFee")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ appointments });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorAssignedPatients(req, res, next) {
  try {
    const appointments = await Appointment.find({
      doctorId: req.user.userId,
      status: { $ne: "cancelled" },
    })
      .populate("patientId", "name email thresholds")
      .sort({ slotDate: 1, timeSlot: 1 })
      .lean();

    return res.status(200).json({ appointments });
  } catch (error) {
    next(error);
  }
}
