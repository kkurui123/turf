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

    const slots = await sql`
      SELECT
        ts.*,
        CASE
          WHEN b.id IS NULL THEN false
          ELSE true
        END AS is_booked
      FROM turf_slots ts
      LEFT JOIN bookings b
        ON b.time_slot_id = ts.id
        AND b.status = 'confirmed'
      WHERE ts.turf_id = ${turf_id}
      AND ts.court_id = ${court_id}
      AND ts.slot_date = ${date}
      ORDER BY ts.start_time ASC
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
