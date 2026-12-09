import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    doctorName: {
      type: String,
      default: "",
    },
    department: {
      type: String,
      default: "",
    },
    slotDate: {
      type: String,
      default: "",
      index: true,
    },
    appointmentDate: {
      type: String,
      required: true,
      index: true,
    },
    slotTime: {
      type: String,
      default: "",
    },
    timeSlot: {
      type: String,
      required: true,
    },
    amount: {
      type: Number,
      default: 500,
    },
    currency: {
      type: String,
      default: "INR",
    },
    reason: {
      type: String,
      default: "",
    },
    patientDetails: {
      fullName: { type: String, default: "" },
      email: { type: String, default: "" },
      phone: { type: String, default: "" },
      age: { type: Number },
      reason: { type: String, default: "" },
      notes: { type: String, default: "" },
    },
    status: {
      type: String,
      enum: ["pending_payment", "confirmed", "completed", "cancelled"],
      default: "pending_payment",
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "expired", "PENDING", "PAID", "FAILED"],
      default: "pending",
    },
    cashfreeOrderId: {
      type: String,
      default: "",
    },
    cfOrderId: {
      type: String,
      default: "",
    },
    paymentSessionId: {
      type: String,
      default: "",
    },
    paidAt: {
      type: Date,
    },
    cancelledAt: {
      type: Date,
    },
    rescheduledAt: {
      type: Date,
    },
    consultationNotes: {
      diagnosis: { type: String, default: "" },
      clinicalAdvice: { type: String, default: "" },
      followUpDate: { type: String, default: "" },
      updatedAt: { type: Date },
    },
  },
  { timestamps: true }
);

export default mongoose.model("Appointment", appointmentSchema);