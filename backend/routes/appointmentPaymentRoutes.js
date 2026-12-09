import { Router } from "express";
import { protectRoute } from "../middleware/authMiddleware.js";
import { allowRoles } from "../middleware/roleMiddleware.js";
import {
  createAppointmentOrder,
  verifyAppointmentPayment,
  handleCashfreeWebhook,
} from "../controllers/appointmentPaymentController.js";

const router = Router();

router.post(
  "/appointments/book",
  protectRoute,
  allowRoles("patient"),
  createAppointmentOrder
);
router.post(
  "/payments/cashfree/verify",
  protectRoute,
  allowRoles("patient"),
  verifyAppointmentPayment
);
router.post("/payments/cashfree/webhook", handleCashfreeWebhook);

export default router;