import { sql } from "../db.js";

function generateBookingCode() {
  return "TURF-" + Math.random().toString(36).substring(2, 10).toUpperCase();
}

export async function createBooking(req, res) {
  try {
    const { slot_id, payment_method } = req.body;

    const [slot] = await sql`
      SELECT *
      FROM turf_slots
      WHERE id = ${slot_id}
      AND status = 'available'
    `;

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: "This slot is no longer available"
      });
    }

    const bookingCode = generateBookingCode();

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
        ${payment_method || "online"},
        ${payment_method === "cash" ? "pending" : "pending"},
        'pending'
      )
      RETURNING *
    `;

    await sql`
      UPDATE turf_slots
      SET status = 'booked'
      WHERE id = ${slot.id}
    `;

    res.status(201).json({
      success: true,
      message: "Booking created successfully",
      booking
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

export async function getMyBookings(req, res) {
  try {
    const bookings = await sql`
      SELECT
        b.*,
        t.name AS turf_name,
        t.address,
        t.city,
        c.court_name
      FROM bookings b
      JOIN turfs t ON t.id = b.turf_id
      LEFT JOIN turf_courts c ON c.id = b.court_id
      WHERE b.user_id = ${req.user.id}
      ORDER BY b.booking_date DESC, b.start_time DESC
    `;

    res.json({
      success: true,
      count: bookings.length,
      bookings
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

export async function cancelBooking(req, res) {
  try {
    const [booking] = await sql`
      SELECT *
      FROM bookings
      WHERE id = ${req.params.id}
      AND user_id = ${req.user.id}
    `;

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    if (["cancelled", "completed"].includes(booking.booking_status)) {
      return res.status(400).json({
        success: false,
        message: "This booking cannot be cancelled"
      });
    }

    await sql`
      UPDATE bookings
      SET booking_status = 'cancelled',
          updated_at = NOW()
      WHERE id = ${booking.id}
    `;

    await sql`
      UPDATE turf_slots
      SET status = 'available'
      WHERE id = ${booking.slot_id}
    `;

    res.json({
      success: true,
      message: "Booking cancelled successfully"
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

export async function getOwnerBookings(req, res) {
  try {
    const bookings = await sql`
      SELECT
        b.*,
        u.full_name AS customer_name,
        u.phone AS customer_phone,
        t.name AS turf_name,
        c.court_name
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      JOIN turfs t ON t.id = b.turf_id
      JOIN owner_profiles op ON op.id = t.owner_id
      LEFT JOIN turf_courts c ON c.id = b.court_id
      WHERE op.user_id = ${req.user.id}
      ORDER BY b.booking_date DESC, b.start_time DESC
    `;

    res.json({
      success: true,
      count: bookings.length,
      bookings
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}