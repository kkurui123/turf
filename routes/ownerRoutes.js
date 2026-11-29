import express from "express";
import { sql } from "../db.js";
import { protect, ownerOnly } from "../middleware/auth.js";

const router = express.Router();

router.get("/turfs", protect, ownerOnly, async (req, res, next) => {
  try {
    const turfs = await sql`
      SELECT
        id,
        name,
        location,
        description,
        price_per_hour,
        image_url,
        created_at
      FROM turfs
      WHERE owner_id = ${req.user.id}
      ORDER BY created_at DESC
    `;

    res.json({
      success: true,
      turfs
    });
  } catch (error) {
    next(error);
  }
});

export default router;
