import mongoose from "mongoose";

const vitalLogSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: ["bp", "blood_sugar", "heart_rate", "symptom_checkin"],
      required: true,
    },
    readings: {
      systolic: Number,
      diastolic: Number,
      value: Number,
      context: {
        type: String,
        enum: ["fasting", "post_meal", "random"],
      },
      unit: String,
    },
    symptoms: [{ type: String, lowercase: true, trim: true }],
    alertLevel: {
      type: String,
      enum: ["normal", "warning", "critical"],
      default: "normal",
    },
    escalationReason: { type: String, default: null },
    doctorReviewed: { type: Boolean, default: false },
    recordedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

vitalLogSchema.index({ patientId: 1, type: 1, recordedAt: -1 });

export default mongoose.model("VitalLog", vitalLogSchema);