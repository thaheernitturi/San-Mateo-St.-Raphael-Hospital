import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { connectDB } from "../backend/config/db.js";
import authRoutes from "../backend/routes/authRoutes.js";
import appointmentRoutes from "../backend/routes/appointmentRoutes.js";
import vitalsRoutes from "../backend/routes/vitalsRoutes.js";
import doctorRoutes from "../backend/routes/doctorRoutes.js";
import carePlanRoutes from "../backend/routes/carePlanRoutes.js";
import reminderRoutes from "../backend/routes/reminderRoutes.js";
import adherenceRoutes from "../backend/routes/adherenceRoutes.js";
import {
  createAppointment,
  verifyAppointmentPayment,
} from "../backend/controllers/appointmentController.js";
import { requireAuth } from "../backend/middleware/authMiddleware.js";
import { runMedicineReminderCron } from "../backend/services/reminderService.js";

dotenv.config();

const app = express();

const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      const normalizedOrigin = origin ? origin.replace(/\/+$/, "") : "";
      if (
        !normalizedOrigin ||
        allowedOrigins.includes("*") ||
        allowedOrigins.includes(normalizedOrigin)
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "2mb" }));

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
});

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden: insufficient permissions" });
    }
    return next();
  };
}

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", hospital: "San Mateo St. Raphael Hospital" });
});

app.use("/api/auth", authRoutes);
app.use("/api/appointments", appointmentRoutes);
app.post("/api/appointments/book", requireAuth, createAppointment);
app.post("/api/payments/cashfree/verify", requireAuth, verifyAppointmentPayment);
app.use("/api/vitals", vitalsRoutes);
app.use("/api/doctor", requireAuth, requireRole("doctor"), doctorRoutes);
app.use("/api/care-plan", carePlanRoutes);
app.use("/api/care-plans", carePlanRoutes);
app.use("/api/reminders", reminderRoutes);
app.use("/api/adherence", adherenceRoutes);

app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

app.use((err, req, res, next) => {
  const statusCode = err.statusCode || err.status || 500;
  console.error(err);
  res.status(statusCode).json({
    message: err.message || "Internal server error",
  });
});

const PORT = process.env.PORT || 5000;
if (process.env.VERCEL !== "1" && !process.env.VITEST) {
  connectDB()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`API server listening on http://localhost:${PORT}`);
        runMedicineReminderCron({ timeZone: "Asia/Kolkata" }).catch(console.error);
        setInterval(() => {
          runMedicineReminderCron({ timeZone: "Asia/Kolkata" }).catch(console.error);
        }, 60 * 1000);
      });
    })
    .catch((err) => {
      console.error("MongoDB connection error:", err);
    });
}

export default app;
