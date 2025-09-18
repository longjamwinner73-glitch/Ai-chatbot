// server.js
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const axios = require('axios');
const path = require('path');

dotenv.config();

const PORT = process.env.PORT || 3000;
const MODEL = process.env.GEMINI_MODEL || 'gemini-1.5-flash';
const API_KEY = process.env.GEMINI_API_KEY;

if (!API_KEY) {
  console.error('ERROR: GEMINI_API_KEY not set in .env');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());

// Serve frontend (public/index.html)
app.use(express.static(path.join(__dirname, 'public')));

// Simple health route
app.get('/ping', (req, res) => res.json({ ok: true }));

// Chat endpoint — accepts { message: "..." }
app.post('/chat', async (req, res) => {
  try {
    const userMessage = (req.body && req.body.message) || '';
    if (!userMessage || userMessage.trim().length === 0) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Build request for Google Generative Language API (generateContent)
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

    const payload = {
      contents: [
        {
          role: 'user',
          parts: [
            { text: userMessage }
          ]
        }
      ]
    };

    const apiRes = await axios.post(url, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 20000
    });

    // Extract reply robustly
    let aiReply = 'Sorry — no response.';
    const data = apiRes.data || {};

    // Common response shapes: data.candidates[0].content.parts[0].text
    if (data.candidates && data.candidates[0]) {
      const parts = data.candidates[0].content?.parts;
      if (Array.isArray(parts) && parts[0]?.text) aiReply = parts[0].text;
    }

    // fallback: some variants return text fields or top-level text
    if ((!aiReply || aiReply.startsWith('Sorry')) && data?.output?.text) {
      aiReply = data.output.text;
    }

    // Very last fallback: stringify small preview
    if (!aiReply || aiReply.trim() === '') {
      aiReply = JSON.stringify(data).slice(0, 800);
    }

    return res.json({ reply: aiReply });
  } catch (err) {
    console.error('Error talking to Gemini:', err.response?.data || err.message || err);
    return res.status(500).json({ error: 'Failed to contact Gemini API' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT} (model=${MODEL})`);
});