import { sql } from "../db.js";
import { uploadToCloudinary } from "../utils/uploadToCloudinary.js";

// =========================================
// CREATE A NEW TURF
// POST /api/turfs
// Access: Owner only
// =========================================
export async function createTurf(req, res) {
  try {
    const {
      name,
      description,
      address,
      city,
      area,
      latitude,
      longitude,
      sport_types,
      amenities,
      rules
    } = req.body;

    if (!name || !address || !city) {
      return res.status(400).json({
        success: false,
        message: "Name, address and city are required"
      });
    }

    const [owner] = await sql`
      SELECT id
      FROM owner_profiles
      WHERE user_id = ${req.user.id}
    `;

    if (!owner) {
      return res.status(403).json({
        success: false,
        message: "Owner profile not found"
      });
    }

    let photoUrls = [];

    if (req.files && req.files.length > 0) {
      const uploads = await Promise.all(
        req.files.map((file) =>
          uploadToCloudinary(file.buffer, "turf_photos")
        )
      );

      photoUrls = uploads.map((upload) => upload.secure_url);
    }

    const sportTypes = sport_types
      ? JSON.parse(sport_types)
      : [];

    const amenitiesList = amenities
      ? JSON.parse(amenities)
      : [];

    const [turf] = await sql`
      INSERT INTO turfs (
        owner_id,
        name,
        description,
        address,
        city,
        area,
        latitude,
        longitude,
        sport_types,
        amenities,
        photos,
        rules,
        status
      )
      VALUES (
        ${owner.id},
        ${name},
        ${description},
        ${address},
        ${city},
        ${area},
        ${latitude},
        ${longitude},
        ${JSON.stringify(sportTypes)}::jsonb,
        ${JSON.stringify(amenitiesList)}::jsonb,
        ${JSON.stringify(photoUrls)}::jsonb,
        ${rules},
        'pending'
      )
      RETURNING *
    `;

    res.status(201).json({
      success: true,
      message: "Turf created successfully and submitted for approval",
      turf
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: error.message || "Server error"
    });
  }
}

// =========================================
// GET ALL PUBLIC TURFS
// GET /api/turfs
// Access: Public
// =========================================
export async function getTurfs(req, res) {
  try {
    const { city, sport, search } = req.query;

    let query = sql`
      SELECT
        t.*,
        op.business_name,
        op.contact_phone
      FROM turfs t
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE t.status IN ('approved', 'active')
    `;

    if (city) {
      query = sql`${query} AND t.city ILIKE ${"%" + city + "%"}`;
    }

    if (search) {
      query = sql`${query} AND (
        t.name ILIKE ${"%" + search + "%"}
        OR t.city ILIKE ${"%" + search + "%"}
        OR t.area ILIKE ${"%" + search + "%"}
      )`;
    }

    const turfs = await query;

    const filteredTurfs = sport
      ? turfs.filter((turf) =>
          turf.sport_types.includes(sport)
        )
      : turfs;

    res.json({
      success: true,
      count: filteredTurfs.length,
      turfs: filteredTurfs
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// GET ONE PUBLIC TURF BY ID
// GET /api/turfs/:id
// Access: Public
// =========================================
export async function getTurfById(req, res) {
  try {
    const [turf] = await sql`
      SELECT
        t.*,
        op.business_name,
        op.contact_phone
      FROM turfs t
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE t.id = ${req.params.id}
      AND t.status IN ('approved', 'active')
    `;

    if (!turf) {
      return res.status(404).json({
        success: false,
        message: "Turf not found"
      });
    }

    const courts = await sql`
      SELECT *
      FROM turf_courts
      WHERE turf_id = ${turf.id}
      AND is_active = true
    `;

    res.json({
      success: true,
      turf,
      courts
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// CREATE A COURT / PITCH
// POST /api/turfs/courts
// Access: Owner only
// =========================================
export async function createCourt(req, res) {
  try {
    const {
      turf_id,
      court_name,
      sport_type,
      capacity
    } = req.body;

    if (!turf_id || !court_name || !sport_type) {
      return res.status(400).json({
        success: false,
        message: "Turf ID, court name and sport type are required"
      });
    }

    const [turf] = await sql`
      SELECT t.id
      FROM turfs t
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE t.id = ${turf_id}
      AND op.user_id = ${req.user.id}
    `;

    if (!turf) {
      return res.status(403).json({
        success: false,
        message: "You can only add courts to your own turf"
      });
    }

    const [court] = await sql`
      INSERT INTO turf_courts (
        turf_id,
        court_name,
        sport_type,
        capacity
      )
      VALUES (
        ${turf_id},
        ${court_name},
        ${sport_type},
        ${capacity}
      )
      RETURNING *
    `;

    res.status(201).json({
      success: true,
      message: "Court added successfully",
      court
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: error.message || "Server error"
    });
  }
}

// =========================================
// GET OWNER'S OWN TURFS
// GET /api/turfs/my
// Access: Owner only
// =========================================
export async function getMyTurfs(req, res) {
  try {
    const turfs = await sql`
      SELECT
        t.*,
        op.business_name
      FROM turfs t
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE op.user_id = ${req.user.id}
      ORDER BY t.created_at DESC
    `;

    res.json({
      success: true,
      count: turfs.length,
      turfs
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// GET OWNER'S OWN COURTS
// GET /api/turfs/courts/my
// Access: Owner only
// =========================================
export async function getMyCourts(req, res) {
  try {
    const courts = await sql`
      SELECT
        c.*,
        t.name AS turf_name
      FROM turf_courts c
      JOIN turfs t ON t.id = c.turf_id
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE op.user_id = ${req.user.id}
      AND c.is_active = true
      ORDER BY t.name, c.court_name
    `;

    res.json({
      success: true,
      count: courts.length,
      courts
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// UPDATE TURF DETAILS
// PATCH /api/turfs/:id
// Access: Owner only
// =========================================
export async function updateTurf(req, res) {
  try {
    const {
      name,
      description,
      address,
      city,
      area,
      latitude,
      longitude,
      sport_types,
      amenities,
      rules
    } = req.body;

    const [turf] = await sql`
      SELECT t.id
      FROM turfs t
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE t.id = ${req.params.id}
      AND op.user_id = ${req.user.id}
    `;

    if (!turf) {
      return res.status(403).json({
        success: false,
        message: "You can only update your own turf"
      });
    }

    let photoUrls = [];

    if (req.files && req.files.length > 0) {
      const uploads = await Promise.all(
        req.files.map((file) =>
          uploadToCloudinary(file.buffer, "turf_photos")
        )
      );

      photoUrls = uploads.map((upload) => upload.secure_url);
    }

    const [updatedTurf] = await sql`
      UPDATE turfs
      SET
        name = COALESCE(${name}, name),
        description = COALESCE(${description}, description),
        address = COALESCE(${address}, address),
        city = COALESCE(${city}, city),
        area = COALESCE(${area}, area),
        latitude = COALESCE(${latitude}, latitude),
        longitude = COALESCE(${longitude}, longitude),
        sport_types = COALESCE(
          ${sport_types ? JSON.stringify(JSON.parse(sport_types)) : null}::jsonb,
          sport_types
        ),
        amenities = COALESCE(
          ${amenities ? JSON.stringify(JSON.parse(amenities)) : null}::jsonb,
          amenities
        ),
        photos = CASE
          WHEN ${photoUrls.length > 0} THEN
            photos || ${JSON.stringify(photoUrls)}::jsonb
          ELSE
            photos
        END,
        rules = COALESCE(${rules}, rules),
        updated_at = NOW()
      WHERE id = ${req.params.id}
      RETURNING *
    `;

    res.json({
      success: true,
      message: "Turf updated successfully",
      turf: updatedTurf
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: error.message || "Server error"
    });
  }
}

// =========================================
// DELETE A TURF
// DELETE /api/turfs/:id
// Access: Owner only
// =========================================
export async function deleteTurf(req, res) {
  try {
    const [turf] = await sql`
      SELECT t.id
      FROM turfs t
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE t.id = ${req.params.id}
      AND op.user_id = ${req.user.id}
    `;

    if (!turf) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own turf"
      });
    }

    await sql`
      DELETE FROM turfs
      WHERE id = ${req.params.id}
    `;

    res.json({
      success: true,
      message: "Turf deleted successfully"
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: error.message || "Server error"
    });
  }
}

// =========================================
// GET PENDING TURFS
// GET /api/turfs/admin/pending
// Access: Admin only
// =========================================
export async function getPendingTurfs(req, res) {
  try {
    const turfs = await sql`
      SELECT
        t.*,
        op.business_name,
        op.contact_phone
      FROM turfs t
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE t.status = 'pending'
      ORDER BY t.created_at DESC
    `;

    res.json({
      success: true,
      count: turfs.length,
      turfs
    });
  } catch (error) {
    console.error("Get pending turfs error:", error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// APPROVE A TURF
// PATCH /api/turfs/admin/:id/approve
// Access: Admin only
// =========================================
export async function approveTurf(req, res) {
  try {
    const [turf] = await sql`
      UPDATE turfs
      SET status = 'approved'
      WHERE id = ${req.params.id}
      RETURNING *
    `;

    if (!turf) {
      return res.status(404).json({
        success: false,
        message: "Turf not found"
      });
    }

    res.json({
      success: true,
      message: "Turf approved successfully",
      turf
    });
  } catch (error) {
    console.error("Approve turf error:", error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// REJECT A TURF
// PATCH /api/turfs/admin/:id/reject
// Access: Admin only
// =========================================
export async function rejectTurf(req, res) {
  try {
    const [turf] = await sql`
      UPDATE turfs
      SET status = 'rejected'
      WHERE id = ${req.params.id}
      RETURNING *
    `;

    if (!turf) {
      return res.status(404).json({
        success: false,
        message: "Turf not found"
      });
    }

    res.json({
      success: true,
      message: "Turf rejected successfully",
      turf
    });
  } catch (error) {
    console.error("Reject turf error:", error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}
