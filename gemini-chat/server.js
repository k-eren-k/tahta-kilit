require('dotenv').config();
const express = require('express');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/videos', express.static(path.join(__dirname, 'videos')));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ─── Gemini Setup ─────────────────────────────────────────────────────────────
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

// In-memory sohbet geçmişi (session bazlı)
const sessions = new Map();

function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      id: sessionId,
      title: 'Yeni Sohbet',
      history: [],
      createdAt: new Date()
    });
  }
  return sessions.get(sessionId);
}

// ─── Ana Sayfa ────────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  const sessionId = uuidv4();
  res.render('index', { sessionId });
});

app.get('/chat/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const session = getSession(sessionId);
  res.render('index', { sessionId });
});

// ─── Oturumlar API ───────────────────────────────────────────────────────────
app.get('/api/sessions', (req, res) => {
  const list = Array.from(sessions.values()).map(s => ({
    id: s.id,
    title: s.title,
    createdAt: s.createdAt,
    messageCount: s.history.length
  })).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(list);
});

app.get('/api/sessions/:sessionId/history', (req, res) => {
  const session = sessions.get(req.params.sessionId);
  if (!session) return res.json({ history: [] });
  res.json({ history: session.history });
});

app.delete('/api/sessions/:sessionId', (req, res) => {
  sessions.delete(req.params.sessionId);
  res.json({ ok: true });
});

// ─── Chat API (SSE Streaming) ─────────────────────────────────────────────────
app.post('/api/chat', async (req, res) => {
  const { message, sessionId } = req.body;

  if (!message || !sessionId) {
    return res.status(400).json({ error: 'Mesaj ve sessionId gerekli' });
  }

  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'your_gemini_api_key_here') {
    return res.status(500).json({ error: 'GEMINI_API_KEY ayarlanmamış! .env dosyasını düzenleyin.' });
  }

  // SSE başlıkları
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  const session = getSession(sessionId);

  // Oturum başlığını ilk mesajdan al
  if (session.history.length === 0) {
    session.title = message.length > 40 ? message.substring(0, 40) + '...' : message;
  }

  // Kullanıcı mesajını geçmişe ekle
  session.history.push({ role: 'user', content: message });

  try {
    // Gemini modeli - Thinking destekli
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash-preview-05-20',
      systemInstruction: `Sen yardımcı, zeki ve dürüst bir AI asistansın. 
Kullanıcının dilinde yanıt ver (Türkçe sorulursa Türkçe cevap ver).
Markdown formatını kullanabilirsin - başlıklar, listeler, kod blokları vb.
Kod yazarken her zaman dil belirt (örn: \`\`\`python).
Eğer kullanıcı video üretmeni isterse, şu özel komutu kullan:
[VIDEO_GENERATE: açıklama buraya]
Video açıklaması İngilizce olsun ve detaylı olsun.`
    });

    // Önceki mesajlardan chat geçmişi oluştur
    const chatHistory = session.history.slice(0, -1).map(msg => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.content }]
    }));

    const chat = model.startChat({
      history: chatHistory,
      generationConfig: {
        temperature: 1,
        topP: 0.95,
        maxOutputTokens: 8192,
        thinkingConfig: {
          thinkingBudget: 8000,
          includeThoughts: true
        }
      }
    });

    const result = await chat.sendMessageStream(message);

    let fullThinking = '';
    let fullResponse = '';
    let inThinking = true;

    for await (const chunk of result.stream) {
      if (chunk.candidates?.[0]?.content?.parts) {
        for (const part of chunk.candidates[0].content.parts) {
          if (part.thought === true && part.text) {
            fullThinking += part.text;
            res.write(`data: ${JSON.stringify({ type: 'thinking', content: part.text })}\n\n`);
          } else if (part.text) {
            if (inThinking && fullThinking) {
              // Thinking bitti, response başlıyor
              res.write(`data: ${JSON.stringify({ type: 'thinking_done' })}\n\n`);
              inThinking = false;
            }
            fullResponse += part.text;
            res.write(`data: ${JSON.stringify({ type: 'text', content: part.text })}\n\n`);
          }
        }
      }
    }

    // Video üretme komutu var mı kontrol et
    const videoMatch = fullResponse.match(/\[VIDEO_GENERATE:\s*(.+?)\]/s);
    if (videoMatch) {
      const videoDesc = videoMatch[1].trim();
      res.write(`data: ${JSON.stringify({ type: 'video_generating', desc: videoDesc })}\n\n`);
      
      // Python ile video üret
      const videoId = uuidv4();
      const videoPath = path.join(__dirname, 'videos', `${videoId}.mp4`);
      
      await new Promise((resolve) => {
        exec(
          `python generate_video.py "${videoDesc.replace(/"/g, '\\"')}" "${videoPath}"`,
          { cwd: __dirname, timeout: 60000 },
          (err, stdout, stderr) => {
            if (err) {
              res.write(`data: ${JSON.stringify({ type: 'video_error', error: err.message })}\n\n`);
            } else {
              res.write(`data: ${JSON.stringify({ type: 'video_ready', videoId, path: `/videos/${videoId}.mp4` })}\n\n`);
            }
            resolve();
          }
        );
      });
    }

    // AI cevabını geçmişe ekle
    session.history.push({
      role: 'assistant',
      content: fullResponse,
      thinking: fullThinking
    });

    res.write(`data: ${JSON.stringify({ type: 'done', sessionTitle: session.title })}\n\n`);
    res.end();

  } catch (err) {
    console.error('Gemini API Hatası:', err);
    const errMsg = err.message?.includes('API key') 
      ? 'API anahtarı geçersiz. Lütfen .env dosyasını kontrol edin.'
      : err.message || 'Bilinmeyen hata';
    res.write(`data: ${JSON.stringify({ type: 'error', error: errMsg })}\n\n`);
    res.end();
  }
});

// ─── Video Üretme API ─────────────────────────────────────────────────────────
app.post('/api/generate-video', async (req, res) => {
  const { description } = req.body;
  if (!description) return res.status(400).json({ error: 'Açıklama gerekli' });

  const videoId = uuidv4();
  const videoPath = path.join(__dirname, 'videos', `${videoId}.mp4`);

  exec(
    `python generate_video.py "${description.replace(/"/g, '\\"')}" "${videoPath}"`,
    { cwd: __dirname, timeout: 60000 },
    (err, stdout, stderr) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json({ videoId, path: `/videos/${videoId}.mp4`, ok: true });
    }
  );
});

// ─── Sunucu Başlat ────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 Gemini Chat çalışıyor: http://localhost:${PORT}`);
  console.log(`📝 API Anahtarı: ${process.env.GEMINI_API_KEY ? '✅ Ayarlandı' : '❌ AYARLANMADI (.env dosyasını düzenle)'}\n`);
});
