/**
 * Hit Hunters — Round API (for Vercel serverless)
 * GET  /api/round → { roundId: number } — участники опрашивают, при смене roundId сбрасывают кнопку
 * POST /api/round → body: { key: "admin_key" } — админ запускает новый раунд; бот шлёт сообщение в Telegram
 *
 * Env: ROUND_API_ADMIN_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
 */

var roundId = 0;

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendTelegram(text) {
  var token = process.env.TELEGRAM_BOT_TOKEN;
  var chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return Promise.resolve();
  return fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: text, disable_web_page_preview: true })
  }).catch(function () {});
}

module.exports = function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json');
    res.status(200).send(JSON.stringify({ roundId: roundId }));
    return;
  }

  if (req.method === 'POST') {
    var key = process.env.ROUND_API_ADMIN_KEY || process.env.ADMIN_KEY;
    var body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (e) { body = {}; }
    }
    if (!key || body.key !== key) {
      res.setHeader('Content-Type', 'application/json');
      res.status(401).send(JSON.stringify({ ok: false, error: 'unauthorized' }));
      return;
    }
    roundId = Date.now();
    sendTelegram('🔄 New round started! / Новый раунд! / Yeni raund!').then(function () {
      res.setHeader('Content-Type', 'application/json');
      res.status(200).send(JSON.stringify({ ok: true, roundId: roundId }));
    });
    return;
  }

  res.status(405).end();
};
