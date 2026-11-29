import { sql } from "../db.js";

// =========================================
// CREATE COURT
// POST /api/courts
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
    console.error("Create court error:", error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// GET COURTS FOR A TURF
// GET /api/courts/turf/:turfId
// Access: Public
// =========================================
export async function getCourtsByTurf(req, res) {
  try {
    const courts = await sql`
      SELECT *
      FROM turf_courts
      WHERE turf_id = ${req.params.turfId}
      AND is_active = true
      ORDER BY created_at ASC
    `;

    res.json({
      success: true,
      count: courts.length,
      courts
    });
  } catch (error) {
    console.error("Get courts error:", error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// CREATE TIME SLOTS
// POST /api/courts/:courtId/slots
// Access: Owner only
// =========================================
export async function createTimeSlot(req, res) {
  try {
    const {
      slot_date,
      start_time,
      end_time,
      price_per_slot
    } = req.body;

    if (!slot_date || !start_time || !end_time || !price_per_slot) {
      return res.status(400).json({
        success: false,
        message: "Date, start time, end time and price are required"
      });
    }

    const [court] = await sql`
      SELECT c.id
      FROM turf_courts c
      JOIN turfs t ON t.id = c.turf_id
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE c.id = ${req.params.courtId}
      AND op.user_id = ${req.user.id}
    `;

    if (!court) {
      return res.status(403).json({
        success: false,
        message: "You can only add slots to your own court"
      });
    }

    const [slot] = await sql`
      INSERT INTO time_slots (
        court_id,
        slot_date,
        start_time,
        end_time,
        price_per_slot
      )
      VALUES (
        ${req.params.courtId},
        ${slot_date},
        ${start_time},
        ${end_time},
        ${price_per_slot}
      )
      RETURNING *
    `;

    res.status(201).json({
      success: true,
      message: "Time slot added successfully",
      slot
    });
  } catch (error) {
    console.error("Create time slot error:", error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// GET TIME SLOTS
// GET /api/courts/:courtId/slots?date=YYYY-MM-DD
// Access: Public
// =========================================
export async function getTimeSlots(req, res) {
  try {
    const { date } = req.query;

    if (!date) {
      return res.status(400).json({
        success: false,
        message: "Date is required"
      });
    }

    const slots = await sql`
      SELECT
        ts.*,
        CASE
          WHEN b.id IS NULL THEN true
          ELSE false
        END AS is_booked
      FROM time_slots ts
      LEFT JOIN bookings b
        ON b.time_slot_id = ts.id
        AND b.status = 'confirmed'
      WHERE ts.court_id = ${req.params.courtId}
      AND ts.slot_date = ${date}
      ORDER BY ts.start_time ASC
    `;

    res.json({
      success: true,
      count: slots.length,
      slots
    });
  } catch (error) {
    console.error("Get time slots error:", error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// BOOK A TIME SLOT
// POST /api/courts/:courtId/book
// Access: Logged-in user
// =========================================
export async function bookSlot(req, res) {
  try {
    const { time_slot_id } = req.body;

    if (!time_slot_id) {
      return res.status(400).json({
        success: false,
        message: "Time slot is required"
      });
    }

    const [slot] = await sql`
      SELECT
        ts.*,
        c.turf_id
      FROM time_slots ts
      JOIN turf_courts c ON c.id = ts.court_id
      WHERE ts.id = ${time_slot_id}
      AND ts.court_id = ${req.params.courtId}
    `;

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: "Time slot not found"
      });
    }

    const [existingBooking] = await sql`
      SELECT id
      FROM bookings
      WHERE time_slot_id = ${time_slot_id}
      AND status = 'confirmed'
    `;

    if (existingBooking) {
      return res.status(409).json({
        success: false,
        message: "This slot has already been booked"
      });
    }

    const [booking] = await sql`
      INSERT INTO bookings (
        user_id,
        turf_id,
        court_id,
        time_slot_id,
        booking_date,
        start_time,
        end_time,
        total_amount,
        status
      )
      VALUES (
        ${req.user.id},
        ${slot.turf_id},
        ${slot.court_id},
        ${slot.id},
        ${slot.slot_date},
        ${slot.start_time},
        ${slot.end_time},
        ${slot.price_per_slot},
        'confirmed'
      )
      RETURNING *
    `;

    await sql`
      UPDATE time_slots
      SET is_available = false
      WHERE id = ${time_slot_id}
    `;

    res.status(201).json({
      success: true,
      message: "Booking successful",
      booking
    });
  } catch (error) {
    console.error("Booking error:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "This slot has already been booked"
      });
    }

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// GET MY BOOKINGS
// GET /api/courts/bookings/my
// Access: Logged-in user
// =========================================
export async function getMyBookings(req, res) {
  try {
    const bookings = await sql`
      SELECT
        b.*,
        t.name AS turf_name,
        t.address,
        t.city,
        c.court_name,
        c.sport_type
      FROM bookings b
      JOIN turfs t ON t.id = b.turf_id
      JOIN turf_courts c ON c.id = b.court_id
      WHERE b.user_id = ${req.user.id}
      ORDER BY b.booking_date DESC, b.start_time DESC
    `;

    res.json({
      success: true,
      count: bookings.length,
      bookings
    });
  } catch (error) {
    console.error("Get my bookings error:", error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

// =========================================
// GET OWNER BOOKINGS
// GET /api/courts/bookings/owner
// Access: Owner only
// =========================================
export async function getOwnerBookings(req, res) {
  try {
    const bookings = await sql`
      SELECT
        b.*,
        t.name AS turf_name,
        c.court_name,
        u.name AS customer_name,
        u.email AS customer_email
      FROM bookings b
      JOIN turfs t ON t.id = b.turf_id
      JOIN turf_courts c ON c.id = b.court_id
      JOIN users u ON u.id = b.user_id
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE op.user_id = ${req.user.id}
      ORDER BY b.booking_date DESC, b.start_time DESC
    `;

    res.json({
      success: true,
      count: bookings.length,
      bookings
    });
  } catch (error) {
    console.error("Get owner bookings error:", error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}
