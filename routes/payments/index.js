import express, { Router } from "express"
import { BookingCollection } from "../../db/collection.js"
import { stripe } from "../../db/stripe.js"
import { ObjectId } from "mongodb"

const router = Router()

router.post('/create-checkout-session', express.json(), async (req, res) => {
  try {
    const payload = req.body
    console.log(payload)
    if (!ObjectId.isValid(payload._id)) {
      return res.status(400).json({
        error: "Invalid Booking ID"
      })
    }

    const service = await BookingCollection.findOne({
      _id: new ObjectId(payload._id)
    })

    if (!service) {
      // console.log("service")
      return res.status(404).json({
        error: "Appointment Not Found"
      })
    }
    if(!service.doctorId){
      return res.status(404).json({
        error: "DoctorsId Not Found"
      })
    }
    if(!service.patientId){
      return res.status(404).json({
        error: "patientId Not Found"
      })
    }
    const session = await stripe.checkout.sessions.create({
      mode: "payment",

      line_items: [
        {
          price_data: {
            currency: "bdt",
            product_data: {
              name: "Doctor Consultation",
              description: `Appointment on ${service.date} at ${service.slot}`,
            },
            unit_amount: service.totalAmount * 100,
          },
          quantity: 1,
        },
      ],

      metadata: {
        bookingId: service._id.toString(),
        doctorId: service.doctorId,
        patientId: service.patientId,
      },

      success_url: `${process.env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,

      cancel_url: `${process.env.CLIENT_URL}/payment/cancel`,
    })
    // console.log(session)
    // Update BookingCollection
    const result =await BookingCollection.updateOne(
      { _id: service._id },
      {
        $set: {
          paymentStatus: "pending",
          paymentMethod: "stripe",
          stripeSessionId: session.id,
        }
      }
    )
    // console.log("res",result)

    res.send({
      success: true,
      url: session.url,
      sessionId: session.id,
    })

  } catch (error) {
    console.error(error)

    res.status(500).json({
      error: "Unable to create checkout session"
    })
  }
})

router.post(
  "/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature = req.headers["stripe-signature"]

    if (!signature) {
      return res.status(400).json({ error: "Missing Stripe signature" })
    }

    let event

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET
      )
    } catch (error) {
      console.error("Invalid Stripe webhook signature:", error)
      return res.status(400).json({ error: "Invalid Stripe webhook signature" })
    }

    if (event.type !== "checkout.session.completed") {
      return res.json({ received: true })
    }

    const session = event.data.object

    if (session.payment_status !== "paid") {
      return res.json({ received: true })
    }

    const bookingId = session.metadata?.bookingId

    if (!bookingId || !ObjectId.isValid(bookingId)) {
      console.error("Stripe webhook has an invalid bookingId:", bookingId)
      return res.status(400).json({ error: "Invalid bookingId" })
    }

    try {
      const result = await BookingCollection.updateOne(
        { _id: new ObjectId(bookingId) },
        {
          $set: {
            paymentStatus: "paid",
            stripePaymentIntentId: session.payment_intent,
            paidAt: new Date(),
          }
        }
      )

      if (result.matchedCount === 0) {
        console.error("Stripe webhook booking not found:", bookingId)
        return res.status(404).json({ error: "Booking not found" })
      }

      return res.json({ received: true })
    } catch (error) {
      console.error("Unable to update paid booking:", error)
      return res.status(500).json({ error: "Unable to update booking" })
    }
  }
)

export default router


// TODO: Implement this endpoint on your Express backend:
      // POST `${server}${PAYMENT_ENDPOINTS.createCheckoutSession}`
      // 1. Verify authenticated user & role (patient or admin).
      // 2. Re-fetch doctor settings/schedule prices on the server (never trust URL fees).
      // 3. Re-verify follow-up eligibility if `payload.isFollowUp` is true.
      // 4. Create the appointment record with status: "pending".
      // 5. Create a Stripe Checkout Session and return `{ url: session.url }`.
      // 6. On Stripe webhook (`checkout.session.completed`), update status to "paid".
      //