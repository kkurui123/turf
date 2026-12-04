import express from "express";
import crypto from "crypto";
import { sql } from "../db.js";
import { protect } from "../middleware/auth.js";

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

async function confirmPayment(reference, userId = null) {
  const paystackData = await paystackRequest(
    `/transaction/verify/${encodeURIComponent(reference)}`,
    "GET"
  );

  const payment = paystackData.data;

  if (payment.status !== "success") {
    return {
      ok: false,
      status: 400,
      message: "Payment was not successful"
    };
  }

  const [booking] = userId
    ? await sql`
        SELECT *
        FROM bookings
        WHERE paystack_reference = ${reference}
        AND user_id = ${userId}
      `
    : await sql`
        SELECT *
        FROM bookings
        WHERE paystack_reference = ${reference}
      `;

  if (!booking) {
    return {
      ok: false,
      status: 404,
      message: "Booking not found"
    };
  }

  const expectedAmount = Math.round(Number(booking.total_amount) * 100);

  if (Number(payment.amount) !== expectedAmount) {
    console.error(
      `Amount mismatch for ${reference}: paid ${payment.amount}, expected ${expectedAmount}`
    );

    return {
      ok: false,
      status: 400,
      message: "Payment amount does not match the booking"
    };
  }

  if (booking.payment_status === "paid") {
    return { ok: true, booking };
  }

  const [updatedBooking] = await sql`
    UPDATE bookings
    SET payment_status = 'paid',
        booking_status = 'confirmed'
    WHERE id = ${booking.id}
    RETURNING *
  `;

  if (updatedBooking.slot_id) {
    await sql`
      UPDATE turf_slots
      SET status = 'booked'
      WHERE id = ${updatedBooking.slot_id}
    `;
  }

  return { ok: true, booking: updatedBooking };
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

    const amountInSubunit = Math.round(Number(booking.total_amount) * 100);

    const paystackData = await paystackRequest(
      "/transaction/initialize",
      "POST",
      {
        email: req.user.email,
        amount: amountInSubunit,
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
// CANCEL UNPAID BOOKING
// POST /api/payments/cancel/:bookingId
// Access: Logged-in user
// =========================================
router.post("/cancel/:bookingId", protect, async (req, res) => {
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
        message: "This booking is already paid and cannot be cancelled"
      });
    }

    await sql`
      UPDATE bookings
      SET payment_status = 'failed',
          booking_status = 'cancelled'
      WHERE id = ${booking.id}
    `;

    if (booking.slot_id) {
      await sql`
        UPDATE turf_slots
        SET status = 'available'
        WHERE id = ${booking.slot_id}
        AND status = 'pending'
      `;
    }

    res.json({
      success: true,
      message: "Booking cancelled and slot released"
    });
  } catch (error) {
    console.error("Cancel booking error:", error);

    res.status(500).json({
      success: false,
      message: error.message || "Could not cancel booking"
    });
  }
});

// =========================================
// CANCEL UNPAID BOOKING BY REFERENCE
// POST /api/payments/cancel-reference/:reference
// Access: Logged-in user
// =========================================
router.post("/cancel-reference/:reference", protect, async (req, res) => {
  try {
    const [booking] = await sql`
      SELECT *
      FROM bookings
      WHERE paystack_reference = ${req.params.reference}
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
        message: "This booking is already paid and cannot be cancelled"
      });
    }

    await sql`
      UPDATE bookings
      SET payment_status = 'failed',
          booking_status = 'cancelled'
      WHERE id = ${booking.id}
    `;

    if (booking.slot_id) {
      await sql`
        UPDATE turf_slots
        SET status = 'available'
        WHERE id = ${booking.slot_id}
        AND status = 'pending'
      `;
    }

    res.json({
      success: true,
      message: "Booking cancelled and slot released"
    });
  } catch (error) {
    console.error("Cancel booking by reference error:", error);

    res.status(500).json({
      success: false,
      message: error.message || "Could not cancel booking"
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
    const result = await confirmPayment(req.params.reference, req.user.id);

    if (!result.ok) {
      return res.status(result.status).json({
        success: false,
        message: result.message
      });
    }

    res.json({
      success: true,
      message: "Payment successful",
      booking: result.booking
    });
  } catch (error) {
    console.error("Paystack verify error:", error);

    res.status(500).json({
      success: false,
      message: error.message || "Could not verify payment"
    });
  }
});

// =========================================
// PAYSTACK WEBHOOK
// POST /api/payments/webhook
// Access: Paystack only
// =========================================
router.post("/webhook", async (req, res) => {
  try {
    const key = process.env.PAYSTACK_SECRET_KEY || "";

    if (key.startsWith("sk_")) {
      const raw = req.rawBody || JSON.stringify(req.body);
      const hash = crypto.createHmac("sha512", key).update(raw).digest("hex");

      if (hash !== req.headers["x-paystack-signature"]) {
        return res.status(401).send("Invalid signature");
      }
    }

    const event = req.body;

    if (event?.event !== "charge.success" || !event?.data?.reference) {
      return res.sendStatus(200);
    }

    const result = await confirmPayment(event.data.reference);

    if (!result.ok) {
      console.error("Webhook not confirmed:", result.message);
    }

    res.sendStatus(200);
  } catch (error) {
    console.error("Paystack webhook error:", error);
    res.sendStatus(500);
  }
});

export default router;
