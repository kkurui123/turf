import { Router } from "express";
import {
  createBooking,
  getMyBookings,
  cancelBooking,
  getOwnerBookings
} from "../controllers/bookingController.js";
import { protect, ownerOnly } from "../middleware/auth.js";

const router = Router();

router.post("/", protect, createBooking);
router.get("/my", protect, getMyBookings);
router.patch("/:id/cancel", protect, cancelBooking);

router.get("/owner", protect, ownerOnly, getOwnerBookings);

export default router;