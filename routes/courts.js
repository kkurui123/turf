import { Router } from "express";
import {
  createCourt,
  getCourtsByTurf,
  createTimeSlot,
  getTimeSlots,
  bookSlot,
  getMyBookings,
  getOwnerBookings
} from "../controllers/courtController.js";

import { protect, ownerOnly } from "../middleware/auth.js";

const router = Router();

// Public: courts for one turf
router.get("/turf/:turfId", getCourtsByTurf);

// Public: available slots for one court and date
router.get("/:courtId/slots", getTimeSlots);

// Owner: create court
router.post("/", protect, ownerOnly, createCourt);

// Owner: create time slots
router.post("/:courtId/slots", protect, ownerOnly, createTimeSlot);

// Customer: book a slot
router.post("/:courtId/book", protect, bookSlot);

// Customer: my bookings
router.get("/bookings/my", protect, getMyBookings);

// Owner: bookings for their turfs
router.get("/bookings/owner", protect, ownerOnly, getOwnerBookings);

export default router;
