import crypto from "crypto";
import Appointment from "../models/Appointment.js";
import User from "../models/User.js";

function getCashfreeBaseUrl() {
  return process.env.CASHFREE_ENV === "production"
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

export async function createAppointmentOrder(req, res, next) {
  try {
    const body = req.body || {};
    const doctorId = body.doctorId;
    const dateValue = String(body.slotDate || body.appointmentDate || "").trim();
    const slotValue = String(body.timeSlot || body.slotTime || "").trim();
    const reason = String(body.reason || body.patientDetails?.reason || "").trim();
    const consultationFee = Number(body.consultationFee || 500);

    if (!doctorId || !dateValue || !slotValue) {
      return res
        .status(400)
        .json({ message: "doctorId, date, and time slot are required" });
    }

    const [patient, doctor] = await Promise.all([
      User.findById(req.user.userId).lean(),
      User.findById(doctorId).lean(),
    ]);

    if (!patient) {
      return res.status(404).json({ message: "Patient not found" });
    }
    if (!doctor || doctor.role !== "doctor") {
      return res.status(404).json({ message: "Doctor not found" });
    }

    const amount = Number(doctor.consultationFee || consultationFee || 500);
    const orderId = `appt_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

    const appointment = await Appointment.create({
      patientId: patient._id,
      doctorId: doctor._id,
      slotDate: dateValue,
      appointmentDate: dateValue,
      slotTime: slotValue,
      timeSlot: slotValue,
      patientDetails: {
        fullName: patient.name || "Patient",
        email: patient.email || "",
        phone: patient.phone || "",
        reason,
      },
      amount,
      currency: "INR",
      status: "pending_payment",
      paymentStatus: "pending",
      cashfreeOrderId: orderId,
    });

    const cleanPhone = String(patient.phone || "9999999999")
      .replace(/\D/g, "")
      .slice(-10)
      .padStart(10, "9");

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
        order_note: `Appointment with ${doctor.name} on ${dateValue} at ${slotValue}`,
        customer_details: {
          customer_id: String(patient._id),
          customer_name: patient.name || "Patient",
          customer_email: patient.email,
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
      await appointment.save();
      return res.status(502).json({
        message: cfData.message || "Failed to create Cashfree payment order",
      });
    }

    appointment.cfOrderId = cfData.cf_order_id || "";
    appointment.paymentSessionId = cfData.payment_session_id || "";
    await appointment.save();

    return res.status(201).json({
      appointment,
      orderId,
      paymentSessionId: cfData.payment_session_id,
      cashfreeEnv: process.env.CASHFREE_ENV === "production" ? "production" : "sandbox",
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

    const appointment = await Appointment.findOne({ cashfreeOrderId: orderId });
    if (!appointment) {
      return res.status(404).json({ message: "Appointment order not found" });
    }

    const cfRes = await fetch(`${getCashfreeBaseUrl()}/orders/${orderId}`, {
      method: "GET",
      headers: getCashfreeHeaders(),
    });

    const cfData = await cfRes.json().catch(() => ({}));
    if (!cfRes.ok) {
      return res.status(502).json({
        message: cfData.message || "Failed to fetch order status from Cashfree",
      });
    }

    if (cfData.order_status === "PAID") {
      appointment.paymentStatus = "paid";
      appointment.status = "confirmed";
      if (!appointment.paidAt) {
        appointment.paidAt = new Date();
      }
      await appointment.save();
    } else if (cfData.order_status === "EXPIRED") {
      appointment.paymentStatus = "expired";
      appointment.status = "cancelled";
      await appointment.save();
    }

    return res.status(200).json({
      orderStatus: cfData.order_status,
      appointment,
    });
  } catch (error) {
    next(error);
  }
}

export async function handleCashfreeWebhook(req, res, next) {
  try {
    const signature = req.headers["x-webhook-signature"];
    const timestamp = req.headers["x-webhook-timestamp"];
    const rawBody = req.rawBody || JSON.stringify(req.body || {});

    if (signature && timestamp && process.env.CASHFREE_SECRET_KEY) {
      const signedPayload = `${timestamp}${rawBody}`;
      const expectedSig = crypto
        .createHmac("sha256", process.env.CASHFREE_SECRET_KEY)
        .update(signedPayload)
        .digest("base64");

      if (signature !== expectedSig) {
        return res.status(401).json({ message: "Invalid webhook signature" });
      }
    }

    const orderId = req.body?.data?.order?.order_id;
    const orderStatus = req.body?.data?.order?.order_status;

    if (orderId && orderStatus === "PAID") {
      await Appointment.findOneAndUpdate(
        { cashfreeOrderId: orderId },
        {
          $set: {
            paymentStatus: "paid",
            status: "confirmed",
            paidAt: new Date(),
          },
        }
      );
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    next(error);
  }
}