import { Router } from "express";
import { sql } from "../db.js";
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

/* =========================
   DASHBOARD
========================= */

router.get("/dashboard", getDashboardStats);

/* =========================
   USERS
========================= */

router.get("/users", getAllUsers);

router.get("/users/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    const [user] = await sql`
      SELECT
        u.id,
        u.full_name,
        u.email,
        u.phone,
        u.role,
        u.status,
        u.created_at,
        op.business_name,
        op.contact_phone
      FROM users u
      LEFT JOIN owner_profiles op ON op.user_id = u.id
      WHERE u.id = ${id}
    `;

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    const bookings = await sql`
      SELECT
        b.id,
        b.booking_code,
        b.booking_status,
        b.payment_status,
        b.total_amount,
        b.created_at,
        t.name AS turf_name,
        c.court_name
      FROM bookings b
      JOIN turfs t ON t.id = b.turf_id
      LEFT JOIN turf_courts c ON c.id = b.court_id
      WHERE b.user_id = ${id}
      ORDER BY b.created_at DESC
    `;

    const listings = await sql`
      SELECT
        t.id,
        t.name,
        t.city,
        t.status,
        t.rating_avg,
        t.review_count,
        t.created_at
      FROM turfs t
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE op.user_id = ${id}
      ORDER BY t.created_at DESC
    `;

    res.json({
      success: true,
      user,
      bookings,
      listings
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/users/:id/role", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!["player", "owner", "admin"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role"
      });
    }

    const updated = await sql`
      UPDATE users
      SET role = ${role},
          updated_at = NOW()
      WHERE id = ${id}
      RETURNING id, full_name, email, role
    `;

    if (updated.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    res.json({
      success: true,
      message: `User role updated to ${role}`,
      user: updated[0]
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/users/:id/status", updateUserStatus);

/* =========================
   TURF LISTINGS
========================= */

router.get("/turfs", getAllTurfs);

router.get("/turfs/pending", getPendingTurfs);

router.patch("/turfs/:id/approve", approveTurf);

router.patch("/turfs/:id/reject", rejectTurf);

/* =========================
   BOOKINGS
========================= */

router.get("/bookings", getAllBookings);

export default router;
