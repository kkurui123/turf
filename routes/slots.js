import { Router } from "express";
import {
  createSlots,
  getAvailableSlots
} from "../controllers/slotController.js";
import { protect, ownerOnly } from "../middleware/auth.js";

const router = Router();

router.get("/", getAvailableSlots);
router.post("/", protect, ownerOnly, createSlots);

export default router;