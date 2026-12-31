# docappbackend

## Public doctor booking details

`GET /doctor/settings?userId=<doctorId>` returns the doctor's public profile and booking details, including visit duration, hospitals, locations, consultation fees, consultation mode, and patient-facing instructions. Private booking restrictions and other internal settings are not included. Updates through `PATCH /doctor/settings` still require authentication.

## Gemini chatbot

Configure the backend environment (do not expose the API key in frontend code):

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_AI_MODEL=gemma-4-26b-a4b-it
GEMINI_AI_FALLBACK_MODEL=gemini-3.5-flash-lite
```

If the primary model returns a 503, the backend retries it once and then automatically tries the configured fallback model.

For doctor recommendations, the chatbot uses up to 20 approved doctor records and their settings/schedules from the same data sources as:

- `GET /doctors/:doctorId`
- `GET /doctor/settings?userId=:doctorId`
- `GET /doctor/schedule?userId=:doctorId`

No separate API URL is needed for these routes. If you later want another external API connected, provide its read-only endpoint, a sanitized response example, and its authentication method; keep its credential in the backend environment only.

The chatbot saves the most recent 10 messages for each authenticated user in MongoDB's `chatbot` collection. It loads the profile, settings, and schedule for up to 20 approved doctors as Gemini context. Retrieve saved messages when opening the chat:

```js
const historyResponse = await fetch("http://localhost:5000/chatbot", {
  headers: { Authorization: `Bearer ${token}` },
});
const { messages } = await historyResponse.json();
```

Send a message with an authenticated `POST` request to the same route. The backend loads the user's saved context, sends it to Gemini, and stores the new user and model messages. A successful response is `{ "reply": "..." }`.

Example frontend request (replace `token` with the signed-in user's existing session token):

```js
const response = await fetch("http://localhost:5000/chatbot", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  },
  body: JSON.stringify({ message }),
});

const data = await response.json();
if (!response.ok) throw new Error(data.error);
console.log(data.reply);
```
