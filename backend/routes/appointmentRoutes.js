import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import {
  cancelAppointment,
  createAppointment,
  getAvailableSlots,
  getDepartmentsAndDoctors,
  getDoctorAssignedPatients,
  getPatientAppointments,
  rescheduleAppointment,
  verifyAppointmentPayment,
} from "../controllers/appointmentController.js";

const router = Router();

router.use(requireAuth);

router.get("/catalog", getDepartmentsAndDoctors);
router.get("/slots", getAvailableSlots);
router.get("/my", getPatientAppointments);
router.get("/doctor/assigned", getDoctorAssignedPatients);
router.post("/", createAppointment);
router.post("/verify-payment", verifyAppointmentPayment);
router.patch("/:id/cancel", cancelAppointment);
router.patch("/:id/reschedule", rescheduleAppointment);

export default router;