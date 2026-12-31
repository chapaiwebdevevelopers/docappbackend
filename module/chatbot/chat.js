import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import { chatbotCollection, usersCollection } from "../../db/collection.js";
import { getDoctors } from "../doctor/doctors.js";
import "dotenv/config";

const router = Router();
const model = process.env.GEMINI_AI_MODEL || "gemma-4-26b-a4b-it";
const fallbackModel =
  process.env.GEMINI_AI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
const maxMessageLength = 4000;
const maxHistoryLength = 10;

function getGeminiStatus(error) {
  return error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
    ? error.status
    : undefined;
}

router.get("/", async (req, res) => {
  try {
    const chat = await chatbotCollection.findOne(
      { userId: req.user._id },
      { projection: { _id: 0, messages: 1 } }
    );
    return res.json({
      messages: (chat?.messages ?? []).slice(-maxHistoryLength),
    });
  } catch (error) {
    console.error(
      "Failed to load chatbot history:",
      error instanceof Error ? error.message : String(error)
    );
    return res.status(500).json({ error: "Unable to load chatbot history" });
  }
});

router.post("/", async (req, res) => {
  const { message } = req.body ?? {};

  if (typeof message !== "string" || !message.trim() || message.length > maxMessageLength) {
    return res.status(400).json({
      error: `message must be a non-empty string of at most ${maxMessageLength} characters`,
    });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: "Chatbot is not configured" });
  }

  let history;
  let doctors;
  try {
    const [chat, doctorList] = await Promise.all([
      chatbotCollection.findOne(
        { userId: req.user._id },
        { projection: { messages: 1 } }
      ),
      getDoctors(
        usersCollection,
        {},
        {
          projection: {
            _id: 0,
            name: 1,
            intro: 1,
            degrees: 1,
            experienceYears: 1,
            qualifications: 1,
            speciality: 1,
            subSpeciality: 1,
            verificationStatus: 1,
            tags: 1,
            availability: 1,
          },
          limit: 20,
        }
      ),
    ]);
    history = (chat?.messages ?? []).slice(-maxHistoryLength);
    doctors = doctorList;
  } catch (error) {
    console.error(
      "Failed to load chatbot context:",
      error instanceof Error ? error.message : String(error)
    );
    return res.status(500).json({ error: "Unable to load chatbot context" });
  }

  let reply;
  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { retryOptions: { attempts: 2 } },
    });
    const request = {
      config: {
        systemInstruction: {
          parts: [
            {
              text: [
                "You are the doctor-finding assistant for this platform.",
                "Use general knowledge for general questions, but only use the supplied directory for platform doctor facts.",
                "Do not invent doctors, specialties, credentials, or availability.",
                "If the directory does not contain a suitable doctor, say so and ask what specialty or other detail would help.",
                "The platform doctor directory data is:",
                JSON.stringify(doctors),
              ].join("\n\n"),
            },
          ],
        },
      },
      contents: [
        ...history.map(({ role, text }) => ({
          role,
          parts: [{ text }],
        })),
        { role: "user", parts: [{ text: message.trim() }] },
      ],
    };
    let response;
    try {
      response = await ai.models.generateContent({ model, ...request });
    } catch (error) {
      if (getGeminiStatus(error) !== 503 || fallbackModel === model) {
        throw error;
      }

      console.warn(
        `Gemini model ${model} is unavailable; retrying with ${fallbackModel}.`
      );
      response = await ai.models.generateContent({
        model: fallbackModel,
        ...request,
      });
    }

    reply = response.text?.trim();

    if (!reply) {
      return res.status(502).json({ error: "Gemini returned an empty response" });
    }
  } catch (error) {
    console.error(
      "Gemini chatbot request failed:",
      error instanceof Error ? error.message : String(error)
    );

    const status = getGeminiStatus(error);

    if (status === 503) {
      return res.status(503).json({
        error: "Gemini is temporarily unavailable due to high demand. Please try again shortly.",
      });
    }

    if (status === 429) {
      return res.status(429).json({
        error: "Gemini rate limit reached. Please try again shortly.",
      });
    }

    return res.status(502).json({ error: "Unable to get a response from Gemini" });
  }

  const timestamp = new Date();
  try {
    await chatbotCollection.updateOne(
      { userId: req.user._id },
      {
        $setOnInsert: { createdAt: timestamp },
        $set: { updatedAt: timestamp },
        $push: {
          messages: {
            $each: [
              { role: "user", text: message.trim(), createdAt: timestamp },
              { role: "model", text: reply, createdAt: timestamp },
            ],
            $slice: -maxHistoryLength,
          },
        },
      },
      { upsert: true }
    );
  } catch (error) {
    console.error(
      "Failed to save chatbot conversation:",
      error instanceof Error ? error.message : String(error)
    );
    return res.status(500).json({ error: "Unable to save chatbot conversation" });
  }

  return res.json({ reply });
});

export default router;