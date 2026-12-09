import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { createVitals, getVitals } from "../controllers/vitalsController.js";

const router = Router();

router.use(requireAuth);

router.get("/", getVitals);
router.post("/", createVitals);

export default router;