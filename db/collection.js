import { client } from "./mongodb.js";

const db = client.db("docapps");

export const usersCollection = db.collection("user");
export const doctorSettingsCollection = db.collection("doctorsettings");
export const doctorScheduleCollection = db.collection("doctorschedule");
export const BookingCollection = db.collection("appointment");
export const PaymentCollection = db.collection("payment");
export const PrescriptionCollection = db.collection("prescription");
export const SessionCollection = db.collection("session");
export const chatbotCollection = db.collection("chatbot");