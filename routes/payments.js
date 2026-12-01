import express from "express";
import { sql } from "../db.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

const PAYSTACK_BASE_URL = "https://api.paystack.co";

async function paystackRequest(path, method, body = null) {
  const options = {
    method,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json"
    }
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${PAYSTACK_BASE_URL}${path}`, options);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Paystack request failed");
  }

  return data;
}

// =========================================
// INITIALIZE PAYSTACK PAYMENT
// POST /api/payments/initialize/:bookingId
// Access: Logged-in user
// =========================================
router.post("/initialize/:bookingId", protect, async (req, res) => {
  try {
    const [booking] = await sql`
      SELECT *
      FROM bookings
      WHERE id = ${req.params.bookingId}
      AND user_id = ${req.user.id}
    `;

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    if (booking.payment_status === "paid") {
      return res.status(400).json({
        success: false,
        message: "This booking is already paid"
      });
    }

    const amountInKobo = Math.round(Number(booking.total_amount) * 100);

    const paystackData = await paystackRequest(
      "/transaction/initialize",
      "POST",
      {
        email: req.user.email,
        amount: amountInKobo,
        reference: booking.booking_code,
        callback_url: `${process.env.FRONTEND_URL}/payment/callback`,
        metadata: {
          booking_id: booking.id,
          user_id: req.user.id
        }
      }
    );

    const payment = paystackData.data;

    await sql`
      UPDATE bookings
      SET paystack_reference = ${payment.reference}
      WHERE id = ${booking.id}
    `;

    res.json({
      success: true,
      message: "Payment initialized successfully",
      authorization_url: payment.authorization_url,
      reference: payment.reference
    });
  } catch (error) {
    console.error("Paystack initialize error:", error);

    res.status(500).json({
      success: false,
      message: error.message || "Could not start payment"
    });
  }
});

// =========================================
// VERIFY PAYSTACK PAYMENT
// GET /api/payments/verify/:reference
// Access: Logged-in user
// =========================================
router.get("/verify/:reference", protect, async (req, res) => {
  try {
    const paystackData = await paystackRequest(
      `/transaction/verify/${req.params.reference}`,
      "GET"
    );

    const payment = paystackData.data;

    if (payment.status !== "success") {
      return res.status(400).json({
        success: false,
        message: "Payment was not successful"
      });
    }

    const [booking] = await sql`
      UPDATE bookings
      SET payment_status = 'paid',
          booking_status = 'confirmed'
      WHERE paystack_reference = ${req.params.reference}
      AND user_id = ${req.user.id}
      RETURNING *
    `;

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    await sql`
      UPDATE turf_slots
      SET status = 'booked'
      WHERE id = ${booking.slot_id}
    `;

    res.json({
      success: true,
      message: "Payment successful",
      booking
    });
  } catch (error) {
    console.error("Paystack verify error:", error);

    res.status(500).json({
      success: false,
      message: error.message || "Could not verify payment"
    });
  }
});

export default router;
