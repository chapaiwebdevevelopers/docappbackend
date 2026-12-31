import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const router = Router();
const model = process.env.GEMINI_AI_MODEL || "gemma-4-26b-a4b-it";
const maxMessageLength = 4000;
const maxHistoryLength = 12;

router.post("/", async (req, res) => {
  const { message, history = [] } = req.body ?? {};

  if (typeof message !== "string" || !message.trim() || message.length > maxMessageLength) {
    return res.status(400).json({
      error: `message must be a non-empty string of at most ${maxMessageLength} characters`,
    });
  }

  if (
    !Array.isArray(history) ||
    history.length > maxHistoryLength ||
    history.some(
      (item) =>
        !item ||
        !["user", "model"].includes(item.role) ||
        typeof item.text !== "string" ||
        !item.text.trim() ||
        item.text.length > maxMessageLength
    )
  ) {
    return res.status(400).json({
      error: `history must contain up to ${maxHistoryLength} { role, text } messages`,
    });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: "Chatbot is not configured" });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model,
      contents: [
        ...history.map(({ role, text }) => ({
          role,
          parts: [{ text }],
        })),
        { role: "user", parts: [{ text: message.trim() }] },
      ],
    });
    const reply = response.text?.trim();

    if (!reply) {
      return res.status(502).json({ error: "Gemini returned an empty response" });
    }

    return res.json({ reply });
  } catch (error) {
    console.error(
      "Gemini chatbot request failed:",
      error instanceof Error ? error.message : String(error)
    );
    return res.status(502).json({ error: "Unable to get a response from Gemini" });
  }
});

export default router;