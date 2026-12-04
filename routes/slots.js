import { Router } from "express";
import {
  createSlots,
  getAvailableSlots,
  getUpcomingSlots
} from "../controllers/slotController.js";
import { protect, ownerOnly } from "../middleware/auth.js";

const router = Router();

router.get("/upcoming", getUpcomingSlots);
router.get("/", getAvailableSlots);
router.post("/", protect, ownerOnly, createSlots);

export default router;
