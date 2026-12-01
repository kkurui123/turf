import { Router } from "express";
import {
  createTurf,
  getTurfs,
  getTurfById,
  createCourt,
  getMyTurfs,
  getMyCourts,
  updateTurf,
  deleteTurf,
  getPendingTurfs,
  approveTurf,
  rejectTurf
} from "../controllers/turfController.js";
import { protect, ownerOnly } from "../middleware/auth.js";
import { adminOnly } from "../middleware/admin.js";
import upload from "../middleware/upload.js";

const router = Router();

// Public: browse all turfs
router.get("/", getTurfs);

// Owner: get turfs belonging to logged-in owner
// MUST come before /:id
router.get("/my", protect, ownerOnly, getMyTurfs);

// Owner: get courts belonging to logged-in owner
// MUST come before /:id
router.get("/courts/my", protect, ownerOnly, getMyCourts);

// Admin: get pending turfs
router.get(
  "/admin/pending",
  protect,
  adminOnly,
  getPendingTurfs
);

// Admin: approve turf
router.patch(
  "/admin/:id/approve",
  protect,
  adminOnly,
  approveTurf
);

// Admin: reject turf
router.patch(
  "/admin/:id/reject",
  protect,
  adminOnly,
  rejectTurf
);

// Public: get one turf by ID
router.get("/:id", getTurfById);

// Owner: create turf with photo upload
router.post(
  "/",
  protect,
  ownerOnly,
  upload.array("photos", 6),
  createTurf
);

// Owner: create court
router.post("/courts", protect, ownerOnly, createCourt);

// Owner: update turf
router.patch(
  "/:id",
  protect,
  ownerOnly,
  upload.array("photos", 6),
  updateTurf
);

// Owner: delete turf
router.delete("/:id", protect, ownerOnly, deleteTurf);

export default router;
