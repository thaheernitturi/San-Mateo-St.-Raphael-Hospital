import mongoose from "mongoose";

const medicationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    dosage: { type: String, required: true, trim: true },
    timesOfDay: [{ type: String, trim: true }],
    mealRelation: {
      type: String,
      enum: ["before_meal", "after_meal", "any"],
      default: "any",
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    startDate: Date,
    endDate: Date,
  },
  { _id: false }
);

const carePlanSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    prescribedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    diagnosis: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["active", "completed", "paused"],
      default: "active",
    },
    medications: [medicationSchema],
    redFlagSymptoms: [{ type: String, lowercase: true, trim: true }],
    sentReminderKeys: [{ type: String }],
  },
  { timestamps: true }
);

export default mongoose.model("CarePlan", carePlanSchema);