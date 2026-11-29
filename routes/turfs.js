import { Router } from "express";
import {
  createTurf,
  getTurfs,
  getTurfById,
  createCourt,
  getMyTurfs,
  updateTurf,
  deleteTurf
} from "../controllers/turfController.js";
import { protect, ownerOnly } from "../middleware/auth.js";
import upload from "../middleware/upload.js";

const router = Router();

// Public: browse all turfs
router.get("/", getTurfs);

// Owner: get turfs belonging to logged-in owner
// MUST come before /:id
router.get("/my", protect, ownerOnly, getMyTurfs);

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
