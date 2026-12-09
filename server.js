import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import authRoutes from "./backend/routes/authRoutes.js";
import appointmentRoutes from "./backend/routes/appointmentRoutes.js";
import vitalsRoutes from "./backend/routes/vitalsRoutes.js";
import doctorRoutes from "./backend/routes/doctorRoutes.js";
import carePlanRoutes from "./backend/routes/carePlanRoutes.js";
import adherenceRoutes from "./backend/routes/adherenceRoutes.js";
import {
  createAppointment,
  verifyAppointmentPayment,
} from "./backend/controllers/appointmentController.js";
import { requireAuth } from "./backend/middleware/authMiddleware.js";
import { runMedicineReminderCron } from "./backend/services/reminderService.js";

dotenv.config();

const app = express();
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
    credentials: true,
  })
);
app.use(express.json());

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden: insufficient permissions" });
    }
    return next();
  };
}

app.use("/api/auth", authRoutes);
app.use("/api/appointments", appointmentRoutes);
app.post("/api/appointments/book", requireAuth, createAppointment);
app.post("/api/payments/cashfree/verify", requireAuth, verifyAppointmentPayment);
app.use("/api/vitals", vitalsRoutes);
app.use("/api/doctor", requireAuth, requireRole("doctor"), doctorRoutes);
app.use("/api/care-plan", carePlanRoutes);
app.use("/api/adherence", adherenceRoutes);

app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || "Internal server error" });
});

const PORT = process.env.PORT || 5000;
const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;

mongoose
  .connect(mongoUri)
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      runMedicineReminderCron({ timeZone: "Asia/Kolkata" }).catch(console.error);
      setInterval(() => {
        runMedicineReminderCron({ timeZone: "Asia/Kolkata" }).catch(console.error);
      }, 60 * 1000);
    });
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
  });