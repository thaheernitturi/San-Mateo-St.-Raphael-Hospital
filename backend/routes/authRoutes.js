import { Router } from "express";
import { signup, login, getMe } from "../controllers/authController.js";
import { protectRoute } from "../middleware/authMiddleware.js";

const router = Router();

router.post("/signup", signup);
router.post("/login", login);
router.get("/me", protectRoute, getMe);

export default router;