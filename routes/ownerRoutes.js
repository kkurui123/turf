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
        description,
        address,
        city,
        area,
        sport_types,
        amenities,
        photos,
        status,
        rating_avg,
        review_count,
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

router.post("/turfs", protect, ownerOnly, async (req, res, next) => {
  try {
    const {
      name,
      description,
      address,
      city,
      area,
      sport_types,
      amenities,
      photos,
      rules,
      status
    } = req.body;

    if (!name || !address || !city) {
      return res.status(400).json({
        success: false,
        message: "Turf name, address and city are required"
      });
    }

    const turfs = await sql`
      INSERT INTO turfs
        (
          owner_id,
          name,
          description,
          address,
          city,
          area,
          sport_types,
          amenities,
          photos,
          rules,
          status
        )
      VALUES
        (
          ${req.user.id},
          ${name},
          ${description || null},
          ${address},
          ${city},
          ${area || null},
          ${JSON.stringify(sport_types || [])}::jsonb,
          ${JSON.stringify(amenities || [])}::jsonb,
          ${JSON.stringify(photos || [])}::jsonb,
          ${rules || null},
          ${status || "active"}
        )
      RETURNING
        id,
        name,
        description,
        address,
        city,
        area,
        sport_types,
        amenities,
        photos,
        rules,
        status,
        created_at
    `;

    res.status(201).json({
      success: true,
      message: "Turf added successfully",
      turf: turfs[0]
    });
  } catch (error) {
    next(error);
  }
});

export default router;
