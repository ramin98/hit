/**
 * Hit Hunters — Admin panel
 * Fetches participant data from Telegram getUpdates, parses and displays.
 * Protect with ?key=XXXX or prompt(). Same bot token as app.js.
 */

(function () {
  'use strict';

  // Must match app.js (same bot)
  var TELEGRAM_BOT_TOKEN = '8547965161:AAFiBeu9bU935k3ja0RUKx0jtCxtcWfg8CA';
  var TELEGRAM_CHAT_ID = '-1003606890826';
  var ADMIN_KEY = '1234';
  var REFRESH_MS = 4000;

  // URL API раунда (тот же, что в app.js ROUND_API_URL). При «Start new round» POST с key → бот шлёт в Telegram.
  var ROUND_API_URL = 'https://hit-hunters.netlify.app/api/round';
  var ROUND_API_KEY = ADMIN_KEY;

  var ROUND_STORAGE_KEY = 'hit_hunters_round_start_update_id';

  var panelEl = document.getElementById('admin-panel');
  var deniedEl = document.getElementById('admin-denied');
  var tbodyEl = document.getElementById('admin-tbody');
  var emptyEl = document.getElementById('admin-empty');
  var btnNewRound = document.getElementById('admin-btn-new-round');
  var refreshTimer = null;
  /** Keep last known first 3 so the list does not disappear when getUpdates returns empty (e.g. updates consumed elsewhere). Cleared only on "Start new round". */
  var cachedFirstThree = [];

  function getRoundStartUpdateId() {
    var v = localStorage.getItem(ROUND_STORAGE_KEY);
    return v ? parseInt(v, 10) : 0;
  }

  function setRoundStartUpdateId(id) {
    localStorage.setItem(ROUND_STORAGE_KEY, String(id));
  }

  function getAdminKeyFromUrl() {
    var params = new URLSearchParams(window.location.search);
    return params.get('key');
  }

  function checkAccess() {
    var key = getAdminKeyFromUrl();
    if (key !== null && key !== '') {
      return key === ADMIN_KEY;
    }
    var entered = prompt('Admin key:');
    return entered === ADMIN_KEY;
  }

  function showDenied() {
    if (deniedEl) deniedEl.removeAttribute('hidden');
    if (panelEl) panelEl.setAttribute('hidden', '');
  }

  function showPanel() {
    if (deniedEl) deniedEl.setAttribute('hidden', '');
    if (panelEl) panelEl.removeAttribute('hidden');
  }

  /**
   * Parse one Telegram message text into participant fields.
   * Supports current format with Registration + Time, and legacy (Time only).
   */
  function parseMessageText(text) {
    if (!text || text.indexOf('HIT HUNTERS PRESENT') === -1) return null;
    var name = '';
    var table = '';
    var registration = '';
    var time = '';
    var lines = text.split('\n');
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (line.indexOf('Name:') === 0) name = line.replace(/^Name:\s*/i, '').trim();
      else if (line.indexOf('Table:') === 0) table = line.replace(/^Table:\s*/i, '').trim();
      else if (line.indexOf('Registration:') === 0) registration = line.replace(/^Registration:\s*/i, '').trim();
      else if (line.indexOf('Time:') === 0) time = line.replace(/^Time:\s*/i, '').trim();
    }
    if (!name && !table && !time) return null;
    return { name: name, table: table, registration: registration || null, time: time || null };
  }

  function formatTelegramDate(unixSeconds) {
    if (unixSeconds == null) return '—';
    try {
      var d = new Date(unixSeconds * 1000);
      return isNaN(d.getTime()) ? '—' : d.toISOString();
    } catch (e) {
      return '—';
    }
  }

  function formatCell(value) {
    return value != null && String(value).trim() !== '' ? String(value).trim() : '—';
  }

  /**
   * Fetch getUpdates once, filter by chat and format, sort by message.date ascending.
   * Callback: cb(list, maxUpdateIdFromServer). maxUpdateIdFromServer is the max update_id in this response (so we never need a second getUpdates).
   */
  function fetchParticipants(cb) {
    var url = 'https://api.telegram.org/bot' + TELEGRAM_BOT_TOKEN + '/getUpdates?limit=100';
    fetch(url)
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (!data.ok || !Array.isArray(data.result)) {
          cb([], 0);
          return;
        }
        var chatIdStr = String(TELEGRAM_CHAT_ID);
        var roundStart = getRoundStartUpdateId();
        var list = [];
        var maxUpdateIdFromServer = 0;
        data.result.forEach(function (up) {
          if (up.update_id > maxUpdateIdFromServer) maxUpdateIdFromServer = up.update_id;
          if (up.update_id <= roundStart) return;
          var msg = up.message;
          if (!msg || !msg.text || msg.chat.id.toString() !== chatIdStr) return;
          var parsed = parseMessageText(msg.text);
          if (!parsed) return;
          list.push({
            updateId: up.update_id,
            name: parsed.name,
            table: parsed.table,
            registration: parsed.registration,
            buttonClick: parsed.time,
            telegramDate: msg.date
          });
        });
        list.sort(function (a, b) { return (a.telegramDate || 0) - (b.telegramDate || 0); });
        cb(list, maxUpdateIdFromServer);
      })
      .catch(function () { cb([], 0); });
  }

  function render(list) {
    if (!tbodyEl) return;
    tbodyEl.innerHTML = '';
    var firstThree = list.slice(0, 3);
    if (firstThree.length === 0) {
      if (emptyEl) {
        emptyEl.removeAttribute('hidden');
        emptyEl.textContent = 'No participants in this round yet.';
      }
      return;
    }
    if (emptyEl) emptyEl.setAttribute('hidden', '');
    firstThree.forEach(function (p, index) {
      var order = index + 1;
      var isWinner = order === 1;
      var tr = document.createElement('tr');
      if (isWinner) tr.className = 'winner';
      tr.innerHTML =
        '<td>' + order + '</td>' +
        '<td>' + formatCell(p.name) + '</td>' +
        '<td>' + formatCell(p.table) + '</td>' +
        '<td>' + formatCell(p.registration) + '</td>' +
        '<td>' + formatCell(p.buttonClick) + '</td>' +
        '<td>' + formatTelegramDate(p.telegramDate) + '</td>';
      tbodyEl.appendChild(tr);
    });
  }

  function getMaxUpdateId(list) {
    var max = 0;
    list.forEach(function (p) {
      if (p.updateId > max) max = p.updateId;
    });
    return max;
  }

  function refresh() {
    fetchParticipants(function (list) {
      if (list.length > 0) {
        cachedFirstThree = list.slice(0, 3);
      }
      render(cachedFirstThree);
    });
  }

  function notifyNewRoundApi() {
    if (!ROUND_API_URL) return;
    fetch(ROUND_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: ROUND_API_KEY })
    }).catch(function (e) { console.warn('Round API failed:', e); });
  }

  function startNewRound() {
    cachedFirstThree = [];
    notifyNewRoundApi();
    fetchParticipants(function (list, maxUpdateIdFromServer) {
      var maxId = getMaxUpdateId(list);
      if (maxId > 0) {
        setRoundStartUpdateId(maxId);
      } else if (maxUpdateIdFromServer > 0) {
        setRoundStartUpdateId(maxUpdateIdFromServer);
      } else {
        setRoundStartUpdateId(getRoundStartUpdateId() + 10000);
      }
      refresh();
    });
  }

  function startRefresh() {
    refresh();
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(refresh, REFRESH_MS);
  }

  function init() {
    if (!checkAccess()) {
      showDenied();
      return;
    }
    showPanel();
    if (btnNewRound) {
      btnNewRound.addEventListener('click', startNewRound);
    }
    startRefresh();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

