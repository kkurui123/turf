import { Router } from "express";
import {
  createCourt,
  getCourtsByTurf,
  bookSlot,
  getMyBookings,
  getOwnerBookings
} from "../controllers/courtController.js";

import { protect, ownerOnly } from "../middleware/auth.js";

const router = Router();

// Public: courts for one turf
router.get("/turf/:turfId", getCourtsByTurf);

// Owner: create court
router.post("/", protect, ownerOnly, createCourt);

// Customer: book a slot
router.post("/:courtId/book", protect, bookSlot);

// Customer: my bookings
router.get("/bookings/my", protect, getMyBookings);

// Owner: bookings for their turfs
router.get("/bookings/owner", protect, ownerOnly, getOwnerBookings);

export default router;
