import { Router } from "express";
import { protectRoute } from "../middleware/authMiddleware.js";
import { allowRoles } from "../middleware/roleMiddleware.js";
import { getMyCarePlan, upsertCarePlan } from "../controllers/carePlanController.js";

const router = Router();

router.get("/me", protectRoute, allowRoles("patient"), getMyCarePlan);
router.post("/", protectRoute, allowRoles("doctor"), upsertCarePlan);

export default router;