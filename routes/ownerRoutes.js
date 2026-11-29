import express from "express";
import { pool } from "../db.js";
import { protect, ownerOnly } from "../middleware/auth.js";

const router = express.Router();

router.get("/turfs", protect, ownerOnly, async (req, res, next) => {
  try {
    const result = await pool.query(
      `
      SELECT
        id,
        name,
        location,
        description,
        price_per_hour,
        image_url,
        created_at
      FROM turfs
      WHERE owner_id = $1
      ORDER BY created_at DESC
      `,
      [req.user.id]
    );

    res.json({
      success: true,
      turfs: result.rows
    });
  } catch (error) {
    next(error);
  }
});

export default router;
