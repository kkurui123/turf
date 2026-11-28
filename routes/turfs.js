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

// Public routes
router.get("/", getTurfs);
router.get("/:id", getTurfById);

// Owner routes
router.post(
  "/",
  protect,
  ownerOnly,
  upload.array("photos", 6),
  createTurf
);

router.post("/courts", protect, ownerOnly, createCourt);
router.get("/my", protect, ownerOnly, getMyTurfs);

router.patch(
  "/:id",
  protect,
  ownerOnly,
  upload.array("photos", 6),
  updateTurf
);

router.delete("/:id", protect, ownerOnly, deleteTurf);

export default router;