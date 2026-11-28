import { Router } from "express";
import {
  getAllUsers,
  updateUserStatus,
  getPendingTurfs,
  approveTurf,
  rejectTurf,
  getAllTurfs,
  getAllBookings,
  getDashboardStats
} from "../controllers/adminController.js";
import { protect, adminOnly } from "../middleware/auth.js";

const router = Router();

router.use(protect, adminOnly);

router.get("/users", getAllUsers);
router.patch("/users/:id/status", updateUserStatus);

router.get("/turfs", getAllTurfs);
router.get("/turfs/pending", getPendingTurfs);
router.patch("/turfs/:id/approve", approveTurf);
router.patch("/turfs/:id/reject", rejectTurf);

router.get("/bookings", getAllBookings);

router.get("/dashboard", getDashboardStats);

export default router;
