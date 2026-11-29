import express from "express";
import pool from "../db.js";
import { authenticate, requireOwner } from "../middleware/auth.js";

const router = express.Router();

router.get("/turfs", authenticate, requireOwner, async (req, res, next) => {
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
      turfs: result.rows
    });
  } catch (error) {
    next(error);
  }
});

export default router;
