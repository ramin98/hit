/**
 * Hit Hunters — Present
 * Pure frontend: HTML, CSS, Vanilla JS. No frameworks, no build.
 * Telegram Bot API used as backend (sendMessage). No real server.
 */

(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Configuration (replace with real values for production)
  // ---------------------------------------------------------------------------
  var TELEGRAM_BOT_TOKEN = '8547965161:AAFiBeu9bU935k3ja0RUKx0jtCxtcWfg8CA';
  var TELEGRAM_CHAT_ID = '@hit_hunters';
  var LOGO_URL = ''; // optional: URL to "Hit Hunters" logo image

  // Round API — для авто-сброса кнопки, когда админ нажимает «Start new round». Должен указывать на ваш api/round (например Vercel).
  // GET возвращает { roundId }, POST с key запускает раунд и бот шлёт сообщение в Telegram.
  var ROUND_API_URL = 'https://hit-hunters.netlify.app/api/round'; // e.g. https://your-app.vercel.app/api/round
  var ROUND_POLL_MS = 3000;

  // ---------------------------------------------------------------------------
  // i18n dictionary
  // ---------------------------------------------------------------------------
  var LANG_KEY = 'hit_hunters_lang';
  var STORAGE_KEY = 'hit_hunters_guest';

  var dict = {
    en: {
      registerTitle: 'Registration',
      guestName: 'Name for the night',
      tableNumber: 'Table Number',
      continue: 'Continue',
      present: 'Present',
      pressButton: 'Press the button',
      nextRound: 'Next round',
      confirmSent: 'Sent! Thank you.',
      errorSend: 'Could not send. Check connection.',
      validationName: 'Please enter your name.',
      validationTable: 'Please enter a valid table number (1–9999).'
    },
    ru: {
      registerTitle: 'Регистрация',
      guestName: 'Имя на вечер',
      tableNumber: 'Номер стола',
      continue: 'Продолжить',
      present: 'Присутствую',
      pressButton: 'Нажмите на кнопку',
      nextRound: 'Следующий раунд',
      confirmSent: 'Отправлено! Спасибо.',
      errorSend: 'Не удалось отправить. Проверьте связь.',
      validationName: 'Введите ваше имя.',
      validationTable: 'Введите номер стола от 1 до 9999.'
    },
    az: {
      registerTitle: 'Qeydiyyat',
      guestName: 'Axmaq üçün adınız',
      tableNumber: 'Stol nömrəsi',
      continue: 'Davam et',
      present: 'İştirak',
      pressButton: 'Düyməyə basın',
      nextRound: 'Növbəti raund',
      confirmSent: 'Göndərildi! Təşəkkürlər.',
      errorSend: 'Göndərilmədi. Bağlantını yoxlayın.',
      validationName: 'Adınızı daxil edin.',
      validationTable: 'Stol nömrəsini (1–9999) daxil edin.'
    }
  };

  var currentLang = localStorage.getItem(LANG_KEY) || 'en';
  if (!dict[currentLang]) currentLang = 'en';

  function t(key) {
    return dict[currentLang][key] || dict.en[key] || key;
  }

  function applyLanguage() {
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (key && t(key)) el.textContent = t(key);
    });
    document.querySelectorAll('.lang-btn').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-lang') === currentLang ? 'true' : 'false');
    });
  }

  function setLang(lang) {
    if (!dict[lang]) return;
    currentLang = lang;
    localStorage.setItem(LANG_KEY, lang);
    applyLanguage();
  }

  // ---------------------------------------------------------------------------
  // DOM references (set after DOM ready)
  // ---------------------------------------------------------------------------
  var screenSplash, screenRegister, screenButton, formRegister, inputName, inputTable, btnContinue;
  var btnPresent, confirmEl, logoEl, btnSplashContinue, btnNextRound;
  var lastSeenRoundId = null;
  var roundPollTimer = null;

  function getGuest() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function setGuest(name, table, registeredAt) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      name: String(name).trim(),
      table: parseInt(table, 10),
      registeredAt: registeredAt || null
    }));
  }

  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(function (s) {
      s.classList.toggle('screen--active', s.id === id);
    });
  }

  function showSplashFirstTime() {
    var seen = localStorage.getItem('hit_hunters_splash_seen');
    if (seen) {
      showScreen('screen-register');
      return;
    }
    showScreen('screen-splash');
  }

  function getTimezone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch (e) {
      return '';
    }
  }

  /**
   * Send participant data to Telegram (single request; order preserved by one-click).
   */
  function sendToTelegram(guest, timestamp, timezone, onSuccess, onError) {
    var url = 'https://api.telegram.org/bot' + TELEGRAM_BOT_TOKEN + '/sendMessage';
    var text =
      '🔥 HIT HUNTERS PRESENT 🔥\n\n' +
      'Name: ' + (guest.name || '') + '\n' +
      'Table: ' + (guest.table || '') + '\n' +
      (guest.registeredAt ? 'Registration: ' + guest.registeredAt + '\n' : '') +
      'Time: ' + timestamp + '\n' +
      (timezone ? 'Timezone: ' + timezone + '\n' : '');

    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: text,
        disable_web_page_preview: true
      })
    })
      .then(function (res) {
        if (!res.ok) throw new Error('Telegram API ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data.ok) throw new Error(data.description || 'Telegram error');
        onSuccess();
      })
      .catch(function () {
        onError();
      });
  }

  function initRegister() {
    formRegister.addEventListener('submit', function (e) {
      e.preventDefault();

      var name = (inputName && inputName.value) ? inputName.value.trim() : '';
      var tableRaw = inputTable && inputTable.value;
      var table = tableRaw ? parseInt(tableRaw, 10) : NaN;

      if (!name) {
        alert(t('validationName'));
        if (inputName) inputName.focus();
        return;
      }
      if (!Number.isInteger(table) || table < 1 || table > 9999) {
        alert(t('validationTable'));
        if (inputTable) inputTable.focus();
        return;
      }

      setGuest(name, table, new Date().toISOString());
      showScreen('screen-button');
      initButtonScreen();
    });
  }

  function resetButtonForNewRound() {
    if (btnPresent) {
      btnPresent.disabled = false;
      btnPresent.removeAttribute('disabled');
      btnPresent.textContent = t('pressButton');
    }
    if (confirmEl) {
      confirmEl.setAttribute('hidden', '');
      confirmEl.textContent = '';
    }
    if (btnNextRound) {
      btnNextRound.setAttribute('hidden', '');
    }
  }

  function pollRoundId() {
    if (!ROUND_API_URL) return;
    fetch(ROUND_API_URL)
      .then(function (res) { return res.json(); })
      .then(function (data) {
        var roundId = data && (data.roundId != null) ? Number(data.roundId) : 0;
        if (lastSeenRoundId !== null && roundId !== lastSeenRoundId && roundId > 0) {
          resetButtonForNewRound();
        }
        if (roundId > 0) lastSeenRoundId = roundId;
      })
      .catch(function () {});
  }

  function startRoundIdListener() {
    if (!ROUND_API_URL) return;
    lastSeenRoundId = null;
    pollRoundId();
    if (roundPollTimer) clearInterval(roundPollTimer);
    roundPollTimer = setInterval(pollRoundId, ROUND_POLL_MS);
  }

  function stopRoundIdListener() {
    if (roundPollTimer) {
      clearInterval(roundPollTimer);
      roundPollTimer = null;
    }
  }

  function initButtonScreen() {
    var guest = getGuest();
    if (!guest) {
      showScreen('screen-register');
      return;
    }

    var clicked = false;
    if (btnPresent) {
      btnPresent.disabled = false;
      btnPresent.removeAttribute('disabled');
      btnPresent.textContent = t('pressButton');
    }
    if (confirmEl) {
      confirmEl.setAttribute('hidden', '');
      confirmEl.textContent = '';
    }
    if (btnNextRound) {
      btnNextRound.setAttribute('hidden', '');
    }

    startRoundIdListener();

    function onPresentClick() {
      if (clicked) return;
      clicked = true;

      if (btnPresent) {
        btnPresent.disabled = true;
        btnPresent.setAttribute('disabled', '');
      }

      var timestamp = new Date().toISOString();
      var timezone = getTimezone();

      sendToTelegram(
        guest,
        timestamp,
        timezone,
        function () {
          if (confirmEl) {
            confirmEl.textContent = t('confirmSent');
            confirmEl.removeAttribute('hidden');
          }
          if (btnNextRound) {
            btnNextRound.removeAttribute('hidden');
          }
        },
        function () {
          clicked = false;
          if (btnPresent) {
            btnPresent.disabled = false;
            btnPresent.removeAttribute('disabled');
          }
          alert(t('errorSend'));
        }
      );
    }

    if (btnPresent) {
      btnPresent.onclick = onPresentClick;
      btnPresent.addEventListener('click', function (e) {
        e.preventDefault();
        if (btnPresent.disabled) e.stopImmediatePropagation();
      }, true);
    }

    if (btnNextRound) {
      btnNextRound.onclick = function () {
        clicked = false;
        resetButtonForNewRound();
      };
    }
  }

  function bindLangSwitchers() {
    document.querySelectorAll('.lang-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var lang = this.getAttribute('data-lang');
        if (lang) setLang(lang);
      });
    });
  }

  function init() {
    screenSplash = document.getElementById('screen-splash');
    screenRegister = document.getElementById('screen-register');
    screenButton = document.getElementById('screen-button');
    formRegister = document.getElementById('form-register');
    inputName = document.getElementById('guest-name');
    inputTable = document.getElementById('table-number');
    btnContinue = document.getElementById('btn-continue');
    btnSplashContinue = document.getElementById('btn-splash-continue');
    btnPresent = document.getElementById('btn-present');
    confirmEl = document.getElementById('present-confirmation');
    btnNextRound = document.getElementById('btn-next-round');
    logoEl = document.getElementById('logo-hit-hunters');

    var brandEl = document.getElementById('brand-hit-hunters');
    if (logoEl && LOGO_URL) {
      logoEl.src = LOGO_URL;
      logoEl.removeAttribute('hidden');
      logoEl.alt = 'Hit Hunters';
      if (brandEl) brandEl.style.display = 'none';
    } else if (brandEl) {
      brandEl.style.display = '';
    }

    applyLanguage();

    // Placeholder for inputs
    if (inputName) inputName.setAttribute('placeholder', t('guestName'));
    if (inputTable) inputTable.setAttribute('placeholder', t('tableNumber'));

    bindLangSwitchers();
    initRegister();

    if (btnSplashContinue) {
      btnSplashContinue.addEventListener('click', function () {
        localStorage.setItem('hit_hunters_splash_seen', '1');
        showScreen('screen-register');
      });
    }

    showSplashFirstTime();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

