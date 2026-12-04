import { sql } from "../db.js";

export async function createSlots(req, res) {
  try {
    const {
      turf_id,
      court_id,
      slot_date,
      start_time,
      end_time,
      price
    } = req.body;

    const [court] = await sql`
      SELECT c.id
      FROM turf_courts c
      JOIN turfs t ON t.id = c.turf_id
      JOIN owner_profiles op ON op.id = t.owner_id
      WHERE c.id = ${court_id}
      AND t.id = ${turf_id}
      AND op.user_id = ${req.user.id}
    `;

    if (!court) {
      return res.status(403).json({
        success: false,
        message: "You can only add slots to your own turf"
      });
    }

    const [slot] = await sql`
      INSERT INTO turf_slots (
        turf_id,
        court_id,
        slot_date,
        start_time,
        end_time,
        price,
        status
      )
      VALUES (
        ${turf_id},
        ${court_id},
        ${slot_date},
        ${start_time},
        ${end_time},
        ${price},
        'available'
      )
      RETURNING *
    `;

    res.status(201).json({
      success: true,
      message: "Slot created successfully",
      slot
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "This slot already exists"
      });
    }

    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

export async function getAvailableSlots(req, res) {
  try {
    const { turf_id, court_id, date } = req.query;

    if (!turf_id || !court_id || !date) {
      return res.status(400).json({
        success: false,
        message: "Turf ID, court ID and date are required"
      });
    }

    // Release slots stuck in 'pending' for over 15 minutes with no paid booking
    await sql`
      UPDATE turf_slots ts
      SET status = 'available'
      FROM bookings b
      WHERE ts.id = b.slot_id
      AND ts.status = 'pending'
      AND b.payment_status = 'pending'
      AND b.created_at < NOW() - INTERVAL '15 minutes'
    `;

    const slots = await sql`
      SELECT
        id,
        turf_id,
        court_id,
        to_char(slot_date::date, 'YYYY-MM-DD') AS slot_date,
        start_time,
        end_time,
        price,
        status,
        (status <> 'available') AS is_booked
      FROM turf_slots
      WHERE turf_id = ${turf_id}
      AND court_id = ${court_id}
      AND slot_date::date = ${date}::date
      ORDER BY start_time ASC
    `;

    res.json({
      success: true,
      count: slots.length,
      slots
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

export async function getUpcomingSlots(req, res) {
  try {
    const { turf_id, court_id } = req.query;
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 90);

    if (!turf_id || !court_id) {
      return res.status(400).json({
        success: false,
        message: "Turf ID and court ID are required"
      });
    }

    // Release slots stuck in 'pending' for over 15 minutes with no paid booking
    await sql`
      UPDATE turf_slots ts
      SET status = 'available'
      FROM bookings b
      WHERE ts.id = b.slot_id
      AND ts.status = 'pending'
      AND b.payment_status = 'pending'
      AND b.created_at < NOW() - INTERVAL '15 minutes'
    `;

    const slots = await sql`
      SELECT
        id,
        turf_id,
        court_id,
        to_char(slot_date::date, 'YYYY-MM-DD') AS slot_date,
        start_time,
        end_time,
        price,
        status,
        (status <> 'available') AS is_booked
      FROM turf_slots
      WHERE turf_id = ${turf_id}
      AND court_id = ${court_id}
      AND slot_date::date >= (NOW() AT TIME ZONE 'Africa/Nairobi')::date
      AND slot_date::date < (NOW() AT TIME ZONE 'Africa/Nairobi')::date + ${days}::int
      ORDER BY slot_date::date ASC, start_time ASC
    `;

    res.json({
      success: true,
      count: slots.length,
      slots
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}
