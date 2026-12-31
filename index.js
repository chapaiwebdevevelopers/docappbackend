import express from 'express';
import cors from 'cors'
import createSettingsRouter from './module/doctor/settings.js';
import paymentRouter from './routes/payments/index.js';
import { verifyToken } from './middleware/verifyToken.js';
import { connectToMongoDB } from './db/mongodb.js';
import {
  usersCollection,
  doctorSettingsCollection,
  doctorScheduleCollection,
  BookingCollection,
  PaymentCollection,
  PrescriptionCollection,
  chatbotCollection
} from './db/collection.js';
import chatbotRouter from './module/chatbot/chat.js';
import {
  getDoctorApiContext,
  getDoctorById,
  getDoctorSchedule,
  getDoctorSettings,
  getDoctors
} from './module/doctor/doctors.js';
import 'dotenv/config'
import { ObjectId } from 'mongodb';

const app = express();
const port = process.env.PORT || 5000;
// middleware
app.use(cors());
app.use(paymentRouter);
app.use(express.json());
app.use('/chatbot', verifyToken, chatbotRouter);

 await connectToMongoDB()
await chatbotCollection.createIndex({ userId: 1 }, { unique: true });
/**
 * Doctor API  Public API
 * 
 */
app.get("/doctors", async (req, res) => {
  const result = await getDoctors(usersCollection, req.query);
  res.send(result);
})

app.get("/doctors/:doctorId", async (req, res) => {
  const { doctorId } = req.params;
  if (!ObjectId.isValid(doctorId)) {
    return res.status(400).json({ success: false, message: "Invalid doctorId" });
  }

  const doctor = await getDoctorById(usersCollection, doctorId);
  if (!doctor) {
    return res.status(404).json({ success: false, message: "Doctor not found" });
  }

  return res.json(doctor);
});

/**
 *   Public API
 * 
 */
app.get("/doctor/settings", async (req, res) => {
  const { userId } = req.query;

  if (!ObjectId.isValid(userId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid or missing userId"
    });
  }

  const publicProfileProjection = {
    name: 1,
    image: 1,
    role: 1,
    achievements: 1,
    degrees: 1,
    experienceYears: 1,
    experiences: 1,
    gender: 1,
    profileVisibility: 1,
    qualifications: 1,
    speciality: 1,
    subSpeciality: 1,
    verificationStatus: 1,
    tags: 1
  };

  const [profile, settings] = await Promise.all([
    usersCollection.findOne(
      { _id: new ObjectId(userId), role: "doctor" },
      { projection: publicProfileProjection }
    ),
    getDoctorSettings(doctorSettingsCollection, userId)
  ]);

  if (!profile) {
    return res.status(404).json({
      success: false,
      message: "Doctor not found"
    });
  }

  const publicSettings = settings
    ? {
        defaultDurationMinutes: settings.defaultDurationMinutes,
        followUpDurationMinutes: settings.followUpDurationMinutes,
        followUpEligibilityDays: settings.followUpEligibilityDays,
        followUpInstructions: settings.followUpInstructions,
        bufferBeforeMinutes: settings.bufferBeforeMinutes,
        bufferAfterMinutes: settings.bufferAfterMinutes,
        consultationMode: settings.consultationMode,
        onlinePrice: settings.onlinePrice,
        onlineFollowUpPrice: settings.onlineFollowUpPrice,
        hospitals: Array.isArray(settings.hospitals)
          ? settings.hospitals
              .filter((hospital) => hospital && typeof hospital === "object")
              .map((hospital) => ({
                id: hospital.id,
                name: hospital.name,
                location: hospital.location,
                chamber: hospital.chamber,
                price: hospital.price,
                followUpPrice: hospital.followUpPrice,
              }))
          : [],
        maxAdvanceDays: settings.maxAdvanceDays,
        allowOnlineBooking: settings.allowOnlineBooking,
        bookingInstructions: settings.bookingInstructions,
      }
    : null;

  res.json({
    profile,
    settings: publicSettings
  });
})

// Keep protected settings writes behind authentication without blocking the public read above.
app.use("/doctor/settings", verifyToken, createSettingsRouter(doctorSettingsCollection));

/**
 *   Public API
 * 
 */
app.get("/doctor/schedule", async (req, res) => {
  const { userId } = req.query;

  if (!ObjectId.isValid(userId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid or missing userId"
    });
  }

  const schedule = await getDoctorSchedule(doctorScheduleCollection, userId);

  if (!schedule) {
    return res.status(404).json({
      success: false,
      message: "Doctor schedule not found"
    });
  }

  res.json(schedule);
});

// isUserId,verifyRole:doctor
app.patch("/doctor/schedule",verifyToken, async (req,res)=>{  
  const {userId,...data}=req.body
  // console.log(userId,data)
  const result = await doctorScheduleCollection.updateOne(
    { userId },
    { $set: data },
    { upsert: true }
  )

  res.send(result)
})


 app.get("/users",verifyToken,async(req,res)=>{
    const query = {}
    if(req.query.role === "doctor"){
      query.role = req.query.role
    }
    if(req.query.role === "patient"){
      query.role = req.query.role
    }
    const result = await usersCollection.find(query).toArray()
    res.send(result)
 })
  app.patch("/users",verifyToken,async(req,res)=>{
    //email destruct because it's not changeable that's why remove before sending to to database
    const {userId,email,...profile}  = req.body
    // console.log(userId)
    const result = await usersCollection.updateOne(
      { _id:new ObjectId(userId) },
      { $set: profile },
      { upsert: true }
    )
    res.send(result)
 })
app.patch("/verifydoctor",verifyToken,async(req,res)=>{
  const {doctorId,verificationStatus}=req.query
  if(!doctorId || !verificationStatus){
    return res.status(400).json({
      error:"missing DoctorId or UpdateStatus"
    })
  }
  // console.log({doctorId,verificationStatus})
  const query ={}
  const result = await usersCollection.updateOne(
    { _id:new ObjectId(doctorId) },
    { $set: { verificationStatus } },
    { upsert: true }
    
  )
  res.send(result)

})

 // Booking Related Api 

 app.post("/booking",verifyToken, async (req, res) => {
 
    const booking = req.body;
    const result = await BookingCollection.insertOne(booking);
    // console.log(result)
    res.send(result)

  
});

 // check that PatientId or DoctorId exist ?
app.get("/booking",verifyToken,async(req,res)=>{
  const query = {}
  if(req.query.orderId){
    query._id= new ObjectId(req.query.orderId)
  }
  if(req.query.patientId){
    query.patientId = req.query.patientId
  }
  if(req.query.doctorId){
    query.doctorId = req.query.doctorId
  }
  // console.log(query)
  const appointment = await BookingCollection.find(query).toArray()
  // console.log(appointment)
  res.send(appointment)
})
// Here I will implement later for Refund option
app.patch("/cancelappoinment",verifyToken, async (req, res) => {
  try {
    const { appointmentId } = req.query
    if (typeof appointmentId !== "string" || !ObjectId.isValid(appointmentId)) {
      return res.status(400).json({ error: "A valid appointmentId is required" })
    }

    const id = new ObjectId(appointmentId)
    const result = await BookingCollection.updateOne(
      { _id: id, status: "pending" },
      { $set: { status: "cancelled" ,cancelTime:new Date()},$inc: {
    cancelCount: 1
  } },
      
    )

    if (result.matchedCount === 0) {
      const booking = await BookingCollection.findOne(
        { _id: id },
        { projection: { status: 1 } }
      )
      if (!booking) {
        return res.status(404).json({ error: "Appointment not found" })
      }
      return res.status(409).json({
        error: "Only pending appointments can be cancelled",
        status: booking.status,
      })
    }

    return res.status(200).json({
      success: true,
      appointmentId,
      status: "cancelled",
    })
  } catch (error) {
    console.error("Failed to cancel appointment:", error)
    return res.status(500).json({ error: "Failed to cancel appointment" })
  }
})
app.patch("/booking/update-status",verifyToken,async(req,res)=>{
  const {appointmentId,status} = req.query
  const id = new ObjectId(appointmentId)
    const result = await BookingCollection.updateOne(
      {_id:id},
      {$set:{
        status:status
      }}
    )
    // console.log(result)
    res.send(result)
  
})

app.get("/payments",verifyToken,async(req,res)=>{
  const {patientId,doctorId,adminId} = req.query
  console.log({patientId,doctorId,adminId})
  try {
    const query = {}
    if (patientId) {
      query.patientId = req.query.patientId
    }
    if (doctorId) {
      query.doctorId = req.query.doctorId
    }
    if (adminId) {
      isAdmin = await usersCollection.findOne({ _id: new ObjectId(adminId), role: "admin" })
      if (!isAdmin) {
        return res.status(403).json({ error: "Access denied. Admin role required." })
      }
      query={}
    }
    // console.log(query)
    const paymentRecords = await PaymentCollection.find(query)
    // console.log(paymentRecords)
      .sort({ paidAt: -1 })
      .toArray()
    const result = await Promise.all(
      paymentRecords.map(async (payment) => {
        const bookingId = payment.bookingId ? String(payment.bookingId) : ""
        const booking = ObjectId.isValid(bookingId)
          ? await BookingCollection.findOne({ _id: new ObjectId(bookingId) })
          : null
        const doctorId = booking?.doctorId ?? payment.doctorId
        const doctorIdString = doctorId ? String(doctorId) : ""
        const doctorQuery = ObjectId.isValid(doctorIdString)
          ? {
              $or: [
                { _id: new ObjectId(doctorIdString) },
                { id: doctorIdString },
              ],
            }
          : { id: doctorIdString }
        const doctor = doctorIdString
          ? await usersCollection.findOne(doctorQuery, {
              projection: { name: 1, speciality: 1, specialty: 1 },
            })
          : null
        const paidAt =
          payment.paidAt instanceof Date
            ? payment.paidAt.toISOString()
            : payment.paidAt ?? ""

        return {
          _id: payment._id.toString(),
          date: booking?.date ?? paidAt,
          doctorName: doctor?.name ?? "Doctor",
          specialty: doctor?.speciality ?? doctor?.specialty ?? "General",
          amount: booking?.totalAmount ?? payment.amount ?? null,
          status: booking?.paymentStatus ?? payment.status ?? "paid",
          orderId: booking?._id?.toString() ?? bookingId,
        }
      })
    )
    // console.log(result)

     res.send(result)
  } catch (error) {
    console.error("Failed to load payment history:", error)
    return res.status(500).json({ error: "Failed to load payment history" })
  }
})

// give payment details for Admin Role
app.get("/payments/admin",verifyToken, async(req,res)=>{
  const {adminId}= req.query
  // console.log(adminId)
  if (!adminId){
    return res.status(400).json({ error: "Admin ID is required" })
  }
  const isAdmin = await usersCollection.findOne({ _id: new ObjectId(adminId), role: "admin" })
  if (!isAdmin) {
    return res.status(403).json({ error: "Access denied. Admin role required." })
  }

  const payments = await PaymentCollection.find().toArray()
  // console.log(payments)
  res.send(payments)

})


// 
app.get("/payments/:paymentId/invoice", verifyToken,async (req, res) => {
  try {
    const { paymentId } = req.params
    const { patientId } = req.query

    if (
      typeof patientId !== "string" ||
      !patientId ||
      !ObjectId.isValid(paymentId)
    ) {
      return res.status(400).json({ error: "A valid payment and patient ID are required" })
    }

    const payment = await PaymentCollection.findOne({
      _id: new ObjectId(paymentId),
      patientId,
    })
    if (!payment) {
      return res.status(404).json({ error: "Payment not found" })
    }

    const bookingId = payment.bookingId ? String(payment.bookingId) : ""
    const booking = ObjectId.isValid(bookingId)
      ? await BookingCollection.findOne({
          _id: new ObjectId(bookingId),
          patientId,
        })
      : null
    if (!booking) {
      return res.status(404).json({ error: "Appointment not found" })
    }

    const lookupUser = async (id, projection) => {
      const idString = id ? String(id) : ""
      if (!idString) return null

      const userIds = [{ _id: idString }, { id: idString }]
      if (ObjectId.isValid(idString)) {
        userIds.unshift({ _id: new ObjectId(idString) })
      }

      return usersCollection.findOne(
        { $or: userIds },
        { projection }
      )
    }
    const [patient, doctor] = await Promise.all([
      lookupUser(patientId, {
        name: 1,
        firstName: 1,
        lastName: 1,
        email: 1,
        phone: 1,
        gender: 1,
        address: 1,
      }),
      lookupUser(booking.doctorId, {
        name: 1,
        degrees: 1,
        qualifications: 1,
        speciality: 1,
      }),
    ])

    const toAmount = (value) => {
      if (value === undefined || value === null || value === "") return null
      const amount = Number(value)
      return Number.isFinite(amount) ? amount : null
    }
    const consultationFee =
      toAmount(booking.consultationFee) ?? toAmount(booking.totalAmount) ?? 0
    const platformFee = toAmount(booking.platformFee) ?? 0
    const serviceCharge = toAmount(booking.serviceCharge) ?? 0
    const discount = Math.abs(toAmount(booking.discount) ?? 0)
    const totalAmount =
      toAmount(booking.totalAmount) ??
      Math.max(consultationFee + platformFee + serviceCharge - discount, 0)
    const status = booking.paymentStatus ?? payment.status ?? "unknown"
    const amountPaid =
      toAmount(payment.amount) ??
      (status.toLowerCase() === "paid" ? totalAmount : 0)
    const rawPaymentDate =
      payment.paidAt ?? booking.paidAt ?? payment.createdAt ?? booking.createdAt
    const paymentDate =
      rawPaymentDate instanceof Date
        ? rawPaymentDate.toISOString()
        : typeof rawPaymentDate === "string"
          ? rawPaymentDate
          : null
    const paymentDateValue = paymentDate ? new Date(paymentDate) : null
    const invoiceYear =
      paymentDateValue && Number.isFinite(paymentDateValue.getTime())
        ? paymentDateValue.getUTCFullYear()
        : new Date().getUTCFullYear()
    const patientName =
      patient?.name ||
      [patient?.firstName, patient?.lastName].filter(Boolean).join(" ") ||
      "Not provided"
    const paymentIntentId =
      payment.paymentIntentId ?? booking.paymentIntentId ?? null

    return res.json({
      invoiceNumber:
        payment.invoiceNumber ??
        `INV-${invoiceYear}-${payment._id.toString().toUpperCase()}`,
      invoiceDate: paymentDate,
      orderNumber:
        booking.orderNumber ?? `ORD-${booking._id.toString().toUpperCase()}`,
      paymentDate,
      patient: {
        id: patientId,
        name: patientName,
        phone: patient?.phone ?? "Not provided",
        email: patient?.email ?? "Not provided",
        gender: patient?.gender ?? "Not provided",
        address: patient?.address ?? "Not provided",
      },
      doctor: {
        id: String(booking.doctorId ?? ""),
        name: doctor?.name ?? "Doctor",
        credentials: doctor?.degrees ?? doctor?.qualifications ?? "",
        specialty: doctor?.speciality ?? "Not provided",
      },
      appointment: {
        id: booking._id.toString(),
        date: booking.date ?? "",
        slot: booking.slot ?? "",
        endTime: booking.endTime ?? "",
        visitType: booking.visitType ?? "consultation",
        hospital: booking.hospitalName ?? booking.chamber ?? "Not specified",
        location: booking.hospitalLocation ?? "",
        room: booking.room ?? booking.roomNumber ?? "Not assigned",
      },
      charges: {
        consultationFee,
        platformFee,
        serviceCharge,
        discount,
        totalAmount,
        amountPaid,
        dueAmount: Math.max(totalAmount - amountPaid, 0),
      },
      payment: {
        method: booking.paymentMethod ?? "Stripe",
        status,
        paymentIntentId,
        transactionId:
          payment.transactionId ?? booking.stripeSessionId ?? "Not available",
        currency: (payment.currency ?? "bdt").toUpperCase(),
      },
    })
  } catch (error) {
    console.error("Failed to load payment invoice:", error)
    return res.status(500).json({ error: "Failed to load payment invoice" })
  }
})



app.post("/prescriptions",verifyToken,async(req,res)=>{
  const prescription = req.body
  // console.log(prescription)
  const prescriptionFields = { ...prescription }
  delete prescriptionFields.updateCount
  const result = await PrescriptionCollection.updateOne(
    {appointment:prescription.appointmentId},
    {$set:{
      ...prescriptionFields,
      updatedAt:new Date()
      
    },
    $inc: { updateCount: 1 }},
    {upsert:true},

  )
  res.send(result)
})



app.get('/', (req, res) => {
  res.send('Doctors App Server Running');
});

app.listen(port, () => {
  console.log(`Doctor Appointment app listening on port ${port}`);
});