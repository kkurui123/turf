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
      FROM turf_slots ts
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

    if (slot.status !== "available") {
      return res.status(409).json({
        success: false,
        message: "This slot has already been booked"
      });
    }

    const bookingCode = `TB-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const [booking] = await sql`
      INSERT INTO bookings (
        booking_code,
        user_id,
        turf_id,
        court_id,
        slot_id,
        booking_date,
        start_time,
        end_time,
        total_amount,
        payment_method,
        payment_status,
        booking_status
      )
      VALUES (
        ${bookingCode},
        ${req.user.id},
        ${slot.turf_id},
        ${slot.court_id},
        ${slot.id},
        ${slot.slot_date},
        ${slot.start_time},
        ${slot.end_time},
        ${slot.price},
        'online',
        'pending',
        'pending'
      )
      RETURNING *
    `;

    await sql`
      UPDATE turf_slots
      SET status = 'pending'
      WHERE id = ${time_slot_id}
    `;

    res.status(201).json({
      success: true,
      message: "Booking created. Complete payment to confirm.",
      booking
    });
  } catch (error) {
    console.error("Booking error:", error);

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
