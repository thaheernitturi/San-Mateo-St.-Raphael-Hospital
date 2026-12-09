import mongoose from "mongoose";

const adherenceLogSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    carePlanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CarePlan",
      default: null,
    },
    medicationName: {
      type: String,
      required: true,
      trim: true,
    },
    dosage: {
      type: String,
      default: "",
      trim: true,
    },
    scheduledTime: {
      type: String,
      required: true,
      trim: true,
    },
    dateKey: {
      type: String,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["taken", "missed"],
      default: "taken",
    },
    takenAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

adherenceLogSchema.index(
  { patientId: 1, medicationName: 1, scheduledTime: 1, dateKey: 1 },
  { unique: true }
);

const AdherenceLog =
  mongoose.models.AdherenceLog || mongoose.model("AdherenceLog", adherenceLogSchema);

export default AdherenceLog;