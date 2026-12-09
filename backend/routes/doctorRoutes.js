import { Router } from "express";
import {
  acknowledgeVitalAlert,
  completeAppointmentConsultation,
  getAssignedPatients,
  getDoctorSchedule,
  getEscalationQueue,
  getPatientDetailsForDoctor,
  recordAdherence,
  updatePatientThresholds,
} from "../controllers/doctorController.js";

const router = Router();

router.get("/patients", getAssignedPatients);
router.get("/patients/:patientId", getPatientDetailsForDoctor);
router.patch("/patients/:patientId/thresholds", updatePatientThresholds);

router.get("/schedule", getDoctorSchedule);
router.patch("/appointments/:appointmentId/complete", completeAppointmentConsultation);

router.get("/escalations", getEscalationQueue);
router.patch("/vitals/:vitalId/acknowledge", acknowledgeVitalAlert);

router.post("/adherence", recordAdherence);

export default router;