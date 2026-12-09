import mongoose from "mongoose";

const vitalSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    assignedDoctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    systolic: {
      type: Number,
      default: null,
    },
    diastolic: {
      type: Number,
      default: null,
    },
    fastingSugar: {
      type: Number,
      default: null,
    },
    postMealSugar: {
      type: Number,
      default: null,
    },
    flag: {
      type: String,
      enum: ["normal", "alert", "critical", "escalation"],
      default: "normal",
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
    acknowledged: {
      type: Boolean,
      default: false,
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    reviewed: {
      type: Boolean,
      default: false,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    doctorNote: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Vital", vitalSchema);