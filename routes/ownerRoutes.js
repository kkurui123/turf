import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { sql } from "../db.js";
import { protect, ownerOnly } from "../middleware/auth.js";

const router = express.Router();

/* =========================
   PHOTO UPLOAD SETUP
========================= */

const uploadFolder = path.join(process.cwd(), "uploads");

if (!fs.existsSync(uploadFolder)) {
  fs.mkdirSync(uploadFolder, { recursive: true });
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadFolder);
  },
  filename(req, file, cb) {
    const uniqueName = `${Date.now()}-${Math.round(
      Math.random() * 1000000000
    )}${path.extname(file.originalname)}`;

    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter(req, file, cb) {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  }
});

/* =========================
   OWNER PROFILE HELPER
========================= */

async function getOwnerProfileId(userId) {
  const owner = await sql`
    SELECT id
    FROM owner_profiles
    WHERE user_id = ${userId}
    LIMIT 1
  `;

  return owner[0]?.id || null;
}

/* =========================
   TURFS
========================= */

router.get("/turfs", protect, ownerOnly, async (req, res, next) => {
  try {
    const ownerId = await getOwnerProfileId(req.user.id);

    if (!ownerId) {
      return res.status(403).json({
        success: false,
        message: "Owner profile not found"
      });
    }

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
      WHERE owner_id = ${ownerId}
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

router.post(
  "/turfs",
  protect,
  ownerOnly,
  upload.array("photos", 6),
  async (req, res, next) => {
    try {
      const ownerId = await getOwnerProfileId(req.user.id);

      if (!ownerId) {
        return res.status(403).json({
          success: false,
          message: "Owner profile not found"
        });
      }

      const {
        name,
        description,
        address,
        city,
        area,
        rules,
        status
      } = req.body;

      const sportTypes = (req.body.sport_types || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      const amenities = (req.body.amenities || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      const backendUrl =
        process.env.BACKEND_URL || "https://turf-ga2c.onrender.com";

      const photos = (req.files || []).map(
        (file) => `${backendUrl}/uploads/${file.filename}`
      );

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
            ${ownerId},
            ${name},
            ${description || null},
            ${address},
            ${city},
            ${area || null},
            ${JSON.stringify(sportTypes)}::jsonb,
            ${JSON.stringify(amenities)}::jsonb,
            ${JSON.stringify(photos)}::jsonb,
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
  }
);

router.put(
  "/turfs/:id",
  protect,
  ownerOnly,
  upload.array("photos", 6),
  async (req, res, next) => {
    try {
      const ownerId = await getOwnerProfileId(req.user.id);

      if (!ownerId) {
        return res.status(403).json({
          success: false,
          message: "Owner profile not found"
        });
      }

      const { id } = req.params;
      const {
        name,
        description,
        address,
        city,
        area,
        rules,
        status
      } = req.body;

      const sportTypes = (req.body.sport_types || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      const amenities = (req.body.amenities || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      const backendUrl =
        process.env.BACKEND_URL || "https://turf-ga2c.onrender.com";

      const newPhotos = (req.files || []).map(
        (file) => `${backendUrl}/uploads/${file.filename}`
      );

      const existing = await sql`
        SELECT id, photos
        FROM turfs
        WHERE id = ${id}
        AND owner_id = ${ownerId}
      `;

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Turf not found or not owned by you"
        });
      }

      const oldPhotos = existing[0].photos || [];
      const photos = [...oldPhotos, ...newPhotos];

      const updated = await sql`
        UPDATE turfs
        SET
          name = COALESCE(${name || null}, name),
          description = COALESCE(${description || null}, description),
          address = COALESCE(${address || null}, address),
          city = COALESCE(${city || null}, city),
          area = COALESCE(${area || null}, area),
          sport_types = ${JSON.stringify(sportTypes)}::jsonb,
          amenities = ${JSON.stringify(amenities)}::jsonb,
          photos = ${JSON.stringify(photos)}::jsonb,
          rules = COALESCE(${rules || null}, rules),
          status = COALESCE(${status || null}, status)
        WHERE id = ${id}
        AND owner_id = ${ownerId}
        RETURNING *
      `;

      res.json({
        success: true,
        message: "Turf updated successfully",
        turf: updated[0]
      });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  "/turfs/:id/deactivate",
  protect,
  ownerOnly,
  async (req, res, next) => {
    try {
      const ownerId = await getOwnerProfileId(req.user.id);

      if (!ownerId) {
        return res.status(403).json({
          success: false,
          message: "Owner profile not found"
        });
      }

      const { id } = req.params;

      const existing = await sql`
        SELECT id
        FROM turfs
        WHERE id = ${id}
        AND owner_id = ${ownerId}
      `;

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Turf not found or not owned by you"
        });
      }

      await sql`
        UPDATE turfs
        SET status = 'inactive'
        WHERE id = ${id}
      `;

      await sql`
        UPDATE turf_courts
        SET is_active = FALSE
        WHERE turf_id = ${id}
      `;

      await sql`
        UPDATE turf_slots
        SET status = 'inactive'
        WHERE court_id IN (
          SELECT id FROM turf_courts WHERE turf_id = ${id}
        )
      `;

      res.json({
        success: true,
        message: "Turf deactivated successfully"
      });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  "/turfs/:id/activate",
  protect,
  ownerOnly,
  async (req, res, next) => {
    try {
      const ownerId = await getOwnerProfileId(req.user.id);

      if (!ownerId) {
        return res.status(403).json({
          success: false,
          message: "Owner profile not found"
        });
      }

      const { id } = req.params;

      const existing = await sql`
        SELECT id
        FROM turfs
        WHERE id = ${id}
        AND owner_id = ${ownerId}
      `;

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Turf not found or not owned by you"
        });
      }

      await sql`
        UPDATE turfs
        SET status = 'active'
        WHERE id = ${id}
      `;

      res.json({
        success: true,
        message: "Turf activated successfully"
      });
    } catch (error) {
      next(error);
    }
  }
);

router.delete("/turfs/:id", protect, ownerOnly, async (req, res, next) => {
  try {
    const ownerId = await getOwnerProfileId(req.user.id);

    if (!ownerId) {
      return res.status(403).json({
        success: false,
        message: "Owner profile not found"
      });
    }

    const { id } = req.params;

    const existing = await sql`
      SELECT id
      FROM turfs
      WHERE id = ${id}
      AND owner_id = ${ownerId}
    `;

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Turf not found or not owned by you"
      });
    }

    const [booking] = await sql`
      SELECT b.id
      FROM bookings b
      JOIN turf_slots s ON s.id = b.slot_id
      JOIN turf_courts c ON c.id = s.court_id
      WHERE c.turf_id = ${id}
      LIMIT 1
    `;

    if (booking) {
      return res.status(409).json({
        success: false,
        message:
          "This turf has bookings and cannot be deleted. Deactivate it instead."
      });
    }

    await sql`
      DELETE FROM turf_slots
      WHERE court_id IN (
        SELECT id FROM turf_courts WHERE turf_id = ${id}
      )
    `;

    await sql`
      DELETE FROM turf_courts
      WHERE turf_id = ${id}
    `;

    await sql`
      DELETE FROM turfs
      WHERE id = ${id}
      AND owner_id = ${ownerId}
    `;

    res.json({
      success: true,
      message: "Turf deleted permanently"
    });
  } catch (error) {
    next(error);
  }
});

/* =========================
   COURTS
========================= */

router.get(
  "/turfs/:turfId/courts",
  protect,
  ownerOnly,
  async (req, res, next) => {
    try {
      const ownerId = await getOwnerProfileId(req.user.id);

      if (!ownerId) {
        return res.status(403).json({
          success: false,
          message: "Owner profile not found"
        });
      }

      const { turfId } = req.params;

      const courts = await sql`
        SELECT
          c.id,
          c.turf_id,
          c.court_name,
          c.sport_type,
          c.capacity,
          c.is_active,
          c.created_at
        FROM turf_courts c
        JOIN turfs t ON t.id = c.turf_id
        WHERE c.turf_id = ${turfId}
        AND t.owner_id = ${ownerId}
        ORDER BY c.created_at DESC
      `;

      res.json({
        success: true,
        courts
      });
    } catch (error) {
      next(error);
    }
  }
);

router.put("/courts/:id", protect, ownerOnly, async (req, res, next) => {
  try {
    const ownerId = await getOwnerProfileId(req.user.id);

    if (!ownerId) {
      return res.status(403).json({
        success: false,
        message: "Owner profile not found"
      });
    }

    const { id } = req.params;
    const {
      court_name,
      sport_type,
      capacity
    } = req.body;

    const existing = await sql`
      SELECT c.id
      FROM turf_courts c
      JOIN turfs t ON t.id = c.turf_id
      WHERE c.id = ${id}
      AND t.owner_id = ${ownerId}
    `;

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Court not found or not owned by you"
      });
    }

    const updated = await sql`
      UPDATE turf_courts
      SET
        court_name = COALESCE(${court_name || null}, court_name),
        sport_type = COALESCE(${sport_type || null}, sport_type),
        capacity = COALESCE(${capacity || null}, capacity)
      WHERE id = ${id}
      RETURNING *
    `;

    res.json({
      success: true,
      message: "Court updated successfully",
      court: updated[0]
    });
  } catch (error) {
    next(error);
  }
});

router.patch(
  "/courts/:id/deactivate",
  protect,
  ownerOnly,
  async (req, res, next) => {
    try {
      const ownerId = await getOwnerProfileId(req.user.id);

      if (!ownerId) {
        return res.status(403).json({
          success: false,
          message: "Owner profile not found"
        });
      }

      const { id } = req.params;

      const existing = await sql`
        SELECT c.id
        FROM turf_courts c
        JOIN turfs t ON t.id = c.turf_id
        WHERE c.id = ${id}
        AND t.owner_id = ${ownerId}
      `;

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Court not found or not owned by you"
        });
      }

      await sql`
        UPDATE turf_courts
        SET is_active = FALSE
        WHERE id = ${id}
      `;

      await sql`
        UPDATE turf_slots
        SET status = 'inactive'
        WHERE court_id = ${id}
      `;

      res.json({
        success: true,
        message: "Court deactivated successfully"
      });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  "/courts/:id/activate",
  protect,
  ownerOnly,
  async (req, res, next) => {
    try {
      const ownerId = await getOwnerProfileId(req.user.id);

      if (!ownerId) {
        return res.status(403).json({
          success: false,
          message: "Owner profile not found"
        });
      }

      const { id } = req.params;

      const existing = await sql`
        SELECT c.id
        FROM turf_courts c
        JOIN turfs t ON t.id = c.turf_id
        WHERE c.id = ${id}
        AND t.owner_id = ${ownerId}
      `;

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Court not found or not owned by you"
        });
      }

      await sql`
        UPDATE turf_courts
        SET is_active = TRUE
        WHERE id = ${id}
      `;

      res.json({
        success: true,
        message: "Court activated successfully"
      });
    } catch (error) {
      next(error);
    }
  }
);

router.delete("/courts/:id", protect, ownerOnly, async (req, res, next) => {
  try {
    const ownerId = await getOwnerProfileId(req.user.id);

    if (!ownerId) {
      return res.status(403).json({
        success: false,
        message: "Owner profile not found"
      });
    }

    const { id } = req.params;

    const existing = await sql`
      SELECT c.id
      FROM turf_courts c
      JOIN turfs t ON t.id = c.turf_id
      WHERE c.id = ${id}
      AND t.owner_id = ${ownerId}
    `;

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Court not found or not owned by you"
      });
    }

    const [booking] = await sql`
      SELECT b.id
      FROM bookings b
      JOIN turf_slots s ON s.id = b.slot_id
      WHERE s.court_id = ${id}
      LIMIT 1
    `;

    if (booking) {
      return res.status(409).json({
        success: false,
        message:
          "This court has bookings and cannot be deleted. Deactivate it instead."
      });
    }

    await sql`
      DELETE FROM turf_slots
      WHERE court_id = ${id}
    `;

    await sql`
      DELETE FROM turf_courts
      WHERE id = ${id}
    `;

    res.json({
      success: true,
      message: "Court deleted permanently"
    });
  } catch (error) {
    next(error);
  }
});

/* =========================
   TIME SLOTS
========================= */

router.get(
  "/courts/:courtId/slots",
  protect,
  ownerOnly,
  async (req, res, next) => {
    try {
      const ownerId = await getOwnerProfileId(req.user.id);

      if (!ownerId) {
        return res.status(403).json({
          success: false,
          message: "Owner profile not found"
        });
      }

      const { courtId } = req.params;

      const slots = await sql`
        SELECT
          s.id,
          s.court_id,
          s.slot_date,
          s.start_time,
          s.end_time,
          s.price,
          s.status,
          s.created_at
        FROM turf_slots s
        JOIN turf_courts c ON c.id = s.court_id
        JOIN turfs t ON t.id = c.turf_id
        WHERE s.court_id = ${courtId}
        AND t.owner_id = ${ownerId}
        ORDER BY s.slot_date ASC, s.start_time ASC
      `;

      res.json({
        success: true,
        slots
      });
    } catch (error) {
      next(error);
    }
  }
);

router.put("/slots/:id", protect, ownerOnly, async (req, res, next) => {
  try {
    const ownerId = await getOwnerProfileId(req.user.id);

    if (!ownerId) {
      return res.status(403).json({
        success: false,
        message: "Owner profile not found"
      });
    }

    const { id } = req.params;
    const {
      slot_date,
      start_time,
      end_time,
      price
    } = req.body;

    const existing = await sql`
      SELECT s.id
      FROM turf_slots s
      JOIN turf_courts c ON c.id = s.court_id
      JOIN turfs t ON t.id = c.turf_id
      WHERE s.id = ${id}
      AND t.owner_id = ${ownerId}
    `;

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Time slot not found or not owned by you"
      });
    }

    const updated = await sql`
      UPDATE turf_slots
      SET
        slot_date = COALESCE(${slot_date || null}, slot_date),
        start_time = COALESCE(${start_time || null}, start_time),
        end_time = COALESCE(${end_time || null}, end_time),
        price = COALESCE(${price || null}, price)
      WHERE id = ${id}
      RETURNING *
    `;

    res.json({
      success: true,
      message: "Time slot updated successfully",
      slot: updated[0]
    });
  } catch (error) {
    next(error);
  }
});

router.patch(
  "/slots/:id/deactivate",
  protect,
  ownerOnly,
  async (req, res, next) => {
    try {
      const ownerId = await getOwnerProfileId(req.user.id);

      if (!ownerId) {
        return res.status(403).json({
          success: false,
          message: "Owner profile not found"
        });
      }

      const { id } = req.params;

      const existing = await sql`
        SELECT s.id
        FROM turf_slots s
        JOIN turf_courts c ON c.id = s.court_id
        JOIN turfs t ON t.id = c.turf_id
        WHERE s.id = ${id}
        AND t.owner_id = ${ownerId}
      `;

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Time slot not found or not owned by you"
        });
      }

      await sql`
        UPDATE turf_slots
        SET status = 'inactive'
        WHERE id = ${id}
      `;

      res.json({
        success: true,
        message: "Time slot deactivated successfully"
      });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  "/slots/:id/activate",
  protect,
  ownerOnly,
  async (req, res, next) => {
    try {
      const ownerId = await getOwnerProfileId(req.user.id);

      if (!ownerId) {
        return res.status(403).json({
          success: false,
          message: "Owner profile not found"
        });
      }

      const { id } = req.params;

      const existing = await sql`
        SELECT s.id
        FROM turf_slots s
        JOIN turf_courts c ON c.id = s.court_id
        JOIN turfs t ON t.id = c.turf_id
        WHERE s.id = ${id}
        AND t.owner_id = ${ownerId}
      `;

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Time slot not found or not owned by you"
        });
      }

      await sql`
        UPDATE turf_slots
        SET status = 'available'
        WHERE id = ${id}
      `;

      res.json({
        success: true,
        message: "Time slot activated successfully"
      });
    } catch (error) {
      next(error);
    }
  }
);

router.delete("/slots/:id", protect, ownerOnly, async (req, res, next) => {
  try {
    const ownerId = await getOwnerProfileId(req.user.id);

    if (!ownerId) {
      return res.status(403).json({
        success: false,
        message: "Owner profile not found"
      });
    }

    const { id } = req.params;

    const existing = await sql`
      SELECT s.id
      FROM turf_slots s
      JOIN turf_courts c ON c.id = s.court_id
      JOIN turfs t ON t.id = c.turf_id
      WHERE s.id = ${id}
      AND t.owner_id = ${ownerId}
    `;

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Time slot not found or not owned by you"
      });
    }

    const [booking] = await sql`
      SELECT id
      FROM bookings
      WHERE slot_id = ${id}
      LIMIT 1
    `;

    if (booking) {
      return res.status(409).json({
        success: false,
        message:
          "This time slot has bookings and cannot be deleted. Deactivate it instead."
      });
    }

    await sql`
      DELETE FROM turf_slots
      WHERE id = ${id}
    `;

    res.json({
      success: true,
      message: "Time slot deleted permanently"
    });
  } catch (error) {
    next(error);
  }
});

export default router;
