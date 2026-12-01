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
