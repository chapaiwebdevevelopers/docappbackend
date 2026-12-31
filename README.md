# docappbackend

## Gemini chatbot

Configure the backend environment (do not expose the API key in frontend code):

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_AI_MODEL=gemma-4-26b-a4b-it
```

Send an authenticated `POST` request to `http://localhost:5000/chatbot` with JSON:

```json
{
  "message": "What can I do to prepare for my appointment?",
  "history": [
    { "role": "user", "text": "I have an appointment tomorrow." },
    { "role": "model", "text": "I can help you prepare." }
  ]
}
```

The `history` field is optional and may contain up to 12 prior `{ "role": "user" | "model", "text": "..." }` messages. A successful response is `{ "reply": "..." }`.

Example frontend request (replace `token` with the signed-in user's existing session token):

```js
const response = await fetch("http://localhost:5000/chatbot", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  },
  body: JSON.stringify({ message, history }),
});

const data = await response.json();
if (!response.ok) throw new Error(data.error);
console.log(data.reply);
```
