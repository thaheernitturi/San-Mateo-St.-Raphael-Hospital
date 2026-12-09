import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      default: "",
    },
    password: {
      type: String,
      default: "",
    },
    role: {
      type: String,
      enum: ["patient", "doctor", "admin"],
      default: "patient",
    },
    specialization: {
      type: String,
      default: "",
      trim: true,
    },
    thresholds: {
      systolicHigh: { type: Number, default: 140 },
      systolicLow: { type: Number, default: 90 },
      diastolicHigh: { type: Number, default: 90 },
      fastingSugarHigh: { type: Number, default: 126 },
      postMealSugarHigh: { type: Number, default: 180 },
    },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);