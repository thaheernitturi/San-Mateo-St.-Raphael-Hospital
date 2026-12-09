import { Router } from "express";
import {
  getMyAdherenceLogs,
  upsertDoseAdherence,
} from "../controllers/adherenceController.js";
import { protectRoute } from "../middleware/authMiddleware.js";
import { allowRoles } from "../middleware/roleMiddleware.js";

const router = Router();

router.get("/me", protectRoute, allowRoles("patient"), getMyAdherenceLogs);
router.post("/", protectRoute, allowRoles("patient"), upsertDoseAdherence);

export default router;