import { Router } from "express"
import { BookingCollection } from "../../db/collection.js"
import { stripe } from "../../db/stripe.js"

const router = Router()

router.post('/create-checkout-session', async (req, res) => {
  const payload = req.body
  // console.log(payload)
  const service = await BookingCollection.findOne({ _id: payload._id })
  console.log(service)
  if (!service) {
    return res.status(404).json({ error: "Appointment Not Found" })
    // throw new Error("Service not Found")
  }
  const booking = {

  }
  const result = await BookingCollection.insertOne(booking)

  const session = await stripe.checkout.sessions.create({
    success_url: `${process.env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.CLIENT_URL}/payment/cancel?session_id={CHECKOUT_SESSION_ID}`,
    line_items: [
      {
        price: service.totalAmount,

      },
    ],
    metadata: {
      data: service.date,
      hospitalId: service.hospitalId,
      patientId: service.patientId,
      doctorId: service.doctorId,
      consultantFee: service.consultantFee,
      platformFee: service.platformFee,

    },
    mode: 'payment',
  })
  console.log("session", session)

  res.send(session)
})

export default router


