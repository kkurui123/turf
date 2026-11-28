import { sql } from "../db.js";

export async function getAllUsers(req, res) {
  try {
    const users = await sql`
      SELECT
        id,
        full_name,
        email,
        phone,
        role,
        status,
        created_at
      FROM users
      ORDER BY created_at DESC
    `;

    res.json({
      success: true,
      count: users.length,
      users
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

export async function updateUserStatus(req, res) {
  try {
    const { status } = req.body;

    if (!["active", "suspended", "deleted"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status"
      });
    }

    const [user] = await sql`
      UPDATE users
      SET status = ${status},
          updated_at = NOW()
      WHERE id = ${req.params.id}
      RETURNING id, full_name, email, role, status
    `;

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    res.json({
      success: true,
      message: `User status updated to ${status}`,
      user
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

export async function getPendingTurfs(req, res) {
  try {
    const turfs = await sql`
      SELECT
        t.*,
        op.business_name,
        u.email AS owner_email,
        u.phone AS owner_phone
      FROM turfs t
      JOIN owner_profiles op ON op.id = t.owner_id
      JOIN users u ON u.id = op.user_id
      WHERE t.status = 'pending'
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

export async function approveTurf(req, res) {
  try {
    const [turf] = await sql`
      UPDATE turfs
      SET status = 'approved',
          updated_at = NOW()
      WHERE id = ${req.params.id}
      RETURNING id, name, status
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
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

export async function rejectTurf(req, res) {
  try {
    const [turf] = await sql`
      UPDATE turfs
      SET status = 'rejected',
          updated_at = NOW()
      WHERE id = ${req.params.id}
      RETURNING id, name, status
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
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}

export async function getAllTurfs(req, res) {
  try {
    const turfs = await sql`
      SELECT
        t.*,
        op.business_name,
        u.email AS owner_email
      FROM turfs t
      JOIN owner_profiles op ON op.id = t.owner_id
      JOIN users u ON u.id = op.user_id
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

export async function getAllBookings(req, res) {
  try {
    const bookings = await sql`
      SELECT
        b.*,
        u.full_name AS customer_name,
        u.email AS customer_email,
        t.name AS turf_name,
        c.court_name
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      JOIN turfs t ON t.id = b.turf_id
      LEFT JOIN turf_courts c ON c.id = b.court_id
      ORDER BY b.created_at DESC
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

export async function getDashboardStats(req, res) {
  try {
    const [stats] = await sql`
      SELECT
        (SELECT COUNT(*) FROM users) AS total_users,
        (SELECT COUNT(*) FROM users WHERE role = 'owner') AS total_owners,
        (SELECT COUNT(*) FROM users WHERE role = 'player') AS total_players,
        (SELECT COUNT(*) FROM turfs) AS total_turfs,
        (SELECT COUNT(*) FROM turfs WHERE status = 'pending') AS pending_turfs,
        (SELECT COUNT(*) FROM turfs WHERE status = 'approved') AS approved_turfs,
        (SELECT COUNT(*) FROM bookings) AS total_bookings,
        (SELECT COUNT(*) FROM bookings WHERE booking_status = 'pending') AS pending_bookings,
        (SELECT COUNT(*) FROM bookings WHERE booking_status = 'confirmed') AS confirmed_bookings,
        (SELECT COUNT(*) FROM bookings WHERE booking_status = 'cancelled') AS cancelled_bookings,
        (SELECT COALESCE(SUM(total_amount), 0)
         FROM bookings
         WHERE payment_status = 'paid') AS total_revenue
    `;

    res.json({
      success: true,
      stats
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
}
