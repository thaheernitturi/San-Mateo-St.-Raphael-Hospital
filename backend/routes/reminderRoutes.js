import express from "express";
import { runMedicineReminderCron } from "../services/reminderService.js";

const router = express.Router();

router.get("/cron", async (req, res, next) => {
  try {
    const secret = process.env.CRON_SECRET;
    if (secret && req.headers["x-cron-secret"] !== secret && req.headers.authorization !== `Bearer ${secret}`) {
      return res.status(401).json({ message: "Unauthorized cron trigger" });
    }

    const result = await runMedicineReminderCron();
    return res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

export default router;