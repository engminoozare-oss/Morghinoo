/* مرغینو — راه‌اندازی برنامه، ورود کاربر، منو و مسیریابی تب‌ها */
(function (global) {
  'use strict';

  var J = global.J, Store = global.Store, Calc = global.Calc,
      Notify = global.Notify, UI = global.UI, Views = global.Views, Dialogs = global.Dialogs;
  var $ = UI.$, $$ = UI.$$, esc = UI.esc;

  var APP_VERSION = '1.7.1';
  var deferredInstall = null;

  /* ================= ورود ================= */

  var pinRole = null, pinValue = '';

  function showLogin() {
    $('#screen-app').classList.add('hidden');
    $('#screen-login').classList.remove('hidden');
    var setup = Store.needsSetup();
    $('#login-setup').classList.toggle('hidden', !setup);
    $('#login-roles').classList.toggle('hidden', setup);
    $('#login-pin').classList.add('hidden');
    $('#login-farm').textContent = Store.get().settings.farmName || 'مدیریت مرغداری';
    pinValue = '';
    drawPin();
  }

  function drawPin() {
    $$('#pin-dots i').forEach(function (d, i) { d.classList.toggle('on', i < pinValue.length); });
  }

  function buildKeypad() {
    var pad = $('#keypad');
    var keys = ['۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '⌫', '۰', '✔'];
    pad.innerHTML = keys.map(function (k, i) {
      var v = i === 9 ? 'del' : (i === 11 ? 'ok' : String(k === '۰' ? 0 : i + 1));
      return '<button type="button" data-key="' + v + '"' + (i > 8 ? ' class="wide"' : '') + '>' + k + '</button>';
    }).join('');
  }

  function tryLogin() {
    var remember = $('#pin-remember').checked;
    if (Store.login(pinRole, pinValue, remember)) {
      pinValue = '';
      showApp();
    } else {
      $('#pin-error').textContent = 'رمز درست نیست، دوباره امتحان کنید';
      pinValue = '';
      drawPin();
      if (navigator.vibrate) navigator.vibrate(200);
    }
  }

  function bindLogin() {
    buildKeypad();

    $('#login-roles').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-role]');
      if (!btn) return;
      pinRole = btn.getAttribute('data-role');
      pinValue = '';
      $('#pin-error').textContent = '';
      $('#pin-role-label').textContent = pinRole === 'manager' ? '👨‍💼 ورود مدیر' : '👷 ورود کارگر';
      $('#login-roles').classList.add('hidden');
      $('#login-pin').classList.remove('hidden');
      drawPin();
    });

    $('#pin-back').addEventListener('click', showLogin);

    $('#login-setup').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var val = function (id) { return J.latinDigits($(id).value).trim(); };
      var m = val('#s-mpin'), m2 = val('#s-mpin2'), w = val('#s-wpin');
      var err = $('#setup-error');
      if (!/^\d{4}$/.test(m) || !/^\d{4}$/.test(w)) { err.textContent = 'هر رمز باید دقیقا ۴ رقم باشد'; return; }
      if (m !== m2) { err.textContent = 'رمز مدیر و تکرارش یکی نیستند'; return; }
      if (m === w) { err.textContent = 'رمز مدیر و کارگر نباید یکی باشد'; return; }
      err.textContent = '';
      Store.setupPins($('#s-farm').value.trim(), m, w);
      $('#login-setup').reset();
      showApp();
    });

    $('#keypad').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-key]');
      if (!btn) return;
      var k = btn.getAttribute('data-key');
      $('#pin-error').textContent = '';
      if (k === 'del') pinValue = pinValue.slice(0, -1);
      else if (k === 'ok') { if (pinValue.length) tryLogin(); }
      else if (pinValue.length < 4) pinValue += k;
      drawPin();
      if (pinValue.length === 4) setTimeout(tryLogin, 120);
    });
  }

  /* ================= صفحه‌ی اصلی ================= */

  function showApp() {
    $('#screen-login').classList.add('hidden');
    $('#screen-app').classList.remove('hidden');
    var s = Store.get();
    if (!s.cycles.length) UI.state.tab = 'report';
    render();
    handleShortcut();
    maybeAskNotifications();
    // کسانی که از نسخه‌های قبل هنوز رمز پیش‌فرض دارند
    if (Store.isManager() && s.settings.managerPin === '1234') {
      setTimeout(function () { UI.toast('🔐 رمز مدیر هنوز ۱۲۳۴ است؛ لطفا در تنظیمات عوضش کنید'); }, 1500);
    }
    Notify.startWatching(Store.activeCycle, function () { return Store.get().settings; });

    // همگام‌سازی: وضعیتش در سربرگ دیده می‌شود و با رسیدن داده‌ی تازه،
    // صفحه خودش به‌روز می‌شود تا مدیر ثبت‌های کارگر را ببیند.
    global.Sync.onChange(refreshSyncButton);
    global.Sync.start(function () { render(); });
    refreshSyncButton();
  }

  function render() {
    var s = Store.get();
    var isManager = Store.isManager();
    var cycle = Store.activeCycle();

    // کارگر فقط تب «گزارش وضعیت» را دارد؛ تب هزینه و جمع‌بندی برایش نمایش داده نمی‌شود
    var tabs = isManager ? ['money', 'report', 'summary'] : ['report'];
    if (tabs.indexOf(UI.state.tab) < 0) UI.state.tab = 'report';
    $$('#tabbar .tab').forEach(function (t) {
      var tab = t.getAttribute('data-tab');
      t.classList.toggle('hidden', tabs.indexOf(tab) < 0);
      t.classList.toggle('is-active', tab === UI.state.tab);
    });
    // با یک تب، نوار پایین بی‌فایده است و صفحه را شلوغ می‌کند
    $('#tabbar').classList.toggle('hidden', tabs.length < 2);
    document.body.classList.toggle('no-tabs', tabs.length < 2);

    if (!cycle) {
      $('#cycle-name').textContent = 'مرغینو';
      $('#cycle-sub').textContent = isManager ? 'هنوز دوره‌ای تعریف نشده' : 'منتظر تعریف دوره توسط مدیر';
      $('#view').innerHTML =
        '<div class="card center" style="padding:36px 16px">' +
          '<div style="font-size:64px">🐣</div>' +
          '<h2 style="justify-content:center">هنوز دوره‌ای نداریم</h2>' +
          '<p class="muted">' + (isManager
            ? 'برای شروع، یک دوره‌ی پرورش جدید تعریف کنید.'
            : 'مدیر باید اول دوره‌ی پرورش را تعریف کند.') + '</p>' +
          (isManager ? '<button class="btn block" data-act="cycle-new" style="margin-top:12px">➕ تعریف دوره‌ی جدید</button>' : '') +
        '</div>';
      return;
    }

    var r = Calc.report(cycle);
    $('#cycle-name').textContent = cycle.name;
    $('#cycle-sub').textContent = 'روز ' + J.num(r.day) + ' از ' + J.num(r.duration) +
      ' • ' + (isManager ? 'مدیر' : 'کارگر') + (cycle.status === 'closed' ? ' • بسته‌شده' : '');

    $('#view').innerHTML = Views.render(UI.state.tab, cycle, isManager);
    UI.fit($('#view'));
    $('#view').scrollTop = 0;
    window.scrollTo(0, 0);
  }

  /** میان‌بُرهای صفحه‌ی خانه: index.html?do=mortality یا ?do=feed */
  function handleShortcut() {
    var m = /[?&]do=([a-z]+)/.exec(location.search);
    if (!m || !Store.activeCycle()) return;
    history.replaceState(null, '', location.pathname);
    if (m[1] === 'mortality') Dialogs.mortality();
    else if (m[1] === 'feed') Dialogs.feed();
    else if (m[1] === 'weight') Dialogs.weight();
  }

  /* ================= تعریف / ویرایش دوره ================= */

  function cycleWizard(edit) {
    var c = edit ? Store.activeCycle() : null;
    var s = c ? c.start : {};
    var defName = 'دوره ' + J.faDigits(J.isoToJ(J.todayISO()).jy) + '-' + J.faDigits(Store.get().cycles.length + 1);

    UI.modal({
      title: c ? '✎ ویرایش مشخصات دوره' : '🐣 دوره‌ی پرورش جدید',
      body:
        '<div class="field"><label>نام دوره</label>' +
          '<input type="text" id="f-name" value="' + esc(c ? c.name : defName) + '"></div>' +
        '<div class="field"><label>📅 تاریخ ورود جوجه</label>' +
          UI.jdateHTML('date', s.entryDate || J.todayISO()) + '</div>' +
        '<div class="grid-2">' +
          '<div class="field"><label>🧬 نژاد جوجه</label>' +
            '<input type="text" id="f-breed" value="' + esc(s.breed || '') + '" placeholder="راس ۳۰۸، کاب ۵۰۰…"></div>' +
          '<div class="field"><label>🏭 شرکت جوجه</label>' +
            '<input type="text" id="f-company" value="' + esc(s.company || '') + '" placeholder="نام شرکت"></div>' +
        '</div>' +
        '<div class="grid-2">' +
          '<div class="field"><label>🐥 تعداد گله (قطعه)</label>' +
            UI.numInput('f-count', s.flockCount || '', { mode: 'int', placeholder: 'مثلاً 10000' }) + '</div>' +
          '<div class="field"><label>⚖️ وزن اولیه (گرم)</label>' +
            UI.numInput('f-weight', s.initialWeight || '', { placeholder: 'مثلاً 42' }) + '</div>' +
        '</div>' +
        '<div class="field"><label>⏳ طول دوره (روز)</label>' +
          UI.numInput('f-days', s.durationDays || 90, { mode: 'int' }) +
          '<div class="hint">دوره‌ی پرورش معمولاً حدود ۹۰ روز (سه ماه) است.</div></div>',
      onOk: function (root) {
        var data = {
          name: $('#f-name', root).value.trim() || defName,
          entryDate: UI.readJDate(root, 'date'),
          breed: $('#f-breed', root).value.trim(),
          company: $('#f-company', root).value.trim(),
          flockCount: Store.num($('#f-count', root).value),
          initialWeight: Store.num($('#f-weight', root).value),
          durationDays: Store.num($('#f-days', root).value) || 90
        };
        if (!data.flockCount) { UI.toast('تعداد گله را وارد کنید'); return; }
        if (c) {
          Store.setCycle({ name: data.name });
          Store.setObject('start', {
            entryDate: data.entryDate, breed: data.breed, company: data.company,
            flockCount: data.flockCount, initialWeight: data.initialWeight,
            durationDays: data.durationDays
          });
        } else {
          Store.addCycle(data);
          UI.state.tab = 'report';
        }
        Dialogs.refresh(c ? 'ذخیره شد ✅' : 'دوره‌ی جدید ساخته شد 🐣');
      }
    });
  }

  /* ================= منو ================= */

  function menuDialog() {
    var isManager = Store.isManager();
    var cycles = Store.get().cycles;

    function item(act, ico, label, extra) {
      return '<button class="drawer-item" data-act="' + act + '">' +
        '<span class="ico">' + ico + '</span><span class="grow">' + esc(label) + '</span>' +
        (extra ? '<span class="badge">' + extra + '</span>' : '') + '</button>';
    }

    UI.modal({
      title: '☰ منو',
      body: '<div class="drawer-list">' +
        (isManager ? item('cycle-new', '🐣', 'تعریف دوره‌ی جدید') : '') +
        item('cycles', '📚', 'دوره‌ها', J.faDigits(cycles.length)) +
        (isManager ? item('cycle-edit', '✎', 'ویرایش مشخصات دوره') : '') +
        (isManager ? item('vaccine-add', '💉', 'افزودن واکسن') : '') +
        item('sync', '📡', 'همگام‌سازی با سرور',
             global.Sync.isOn() ? 'روشن' : 'خاموش') +
        item('notif', '🔔', 'اعلان‌ها و یادآوری') +
        (isManager ? item('settings', '⚙️', 'تنظیمات و رمزها') : '') +
        (global.Native.isApp ? '' : item('install', '📲', 'نصب برنامه روی گوشی/ویندوز')) +
        (isManager ? item('backup', '💾', 'پشتیبان‌گیری و بازیابی') : '') +
        item('about', 'ℹ️', 'راهنما') +
        item('contact', '✉️', 'درباره‌ی ما و تماس') +
        item('switch-user', '🔁', 'تعویض کاربر') +
        '</div>',
      footer: null
    });
  }

  function cyclesDialog() {
    var s = Store.get();
    var isManager = Store.isManager();
    var rows = s.cycles.slice().reverse().map(function (c) {
      var r = Calc.report(c);
      return '<div class="item tap" data-act="pick-cycle" data-id="' + c.id + '">' +
        '<span class="ico">' + (c.id === s.activeCycleId ? '✅' : '🐔') + '</span>' +
        '<div class="body"><div class="t">' + esc(c.name) + '</div>' +
        '<div class="s">' + J.fmt(c.start.entryDate) + ' • ' + J.num(c.start.flockCount) + ' قطعه • ' +
        (c.status === 'closed' ? 'بسته‌شده' : 'روز ' + J.num(r.day)) + '</div></div>' +
        (isManager ? '<button class="btn sm danger" data-act="del-cycle" data-id="' + c.id + '">🗑</button>' : '') +
        '</div>';
    }).join('');

    UI.modal({
      title: '📚 دوره‌ها',
      body: s.cycles.length ? '<div class="list">' + rows + '</div>' : UI.emptyBox('🐣', 'هنوز دوره‌ای ساخته نشده است.'),
      footer: '<button class="btn ghost" data-act="close-modal">بستن</button>' +
        (isManager ? '<button class="btn" data-act="cycle-new">➕ دوره‌ی جدید</button>' : ''),
      onAct: function (act, btn) {
        if (act === 'pick-cycle') {
          Store.setActiveCycle(btn.getAttribute('data-id'));
          Dialogs.refresh('دوره تغییر کرد');
        }
        if (act === 'del-cycle') {
          var id = btn.getAttribute('data-id');
          UI.confirmBox('حذف دوره', 'همه‌ی اطلاعات این دوره پاک می‌شود. مطمئنید؟', function () {
            Store.deleteCycle(id);
            Dialogs.refresh('دوره حذف شد');
          });
        }
      }
    });
  }

  function notifDialog() {
    var st = Store.get().settings;
    var perm = Notify.permission();
    var permText = perm === 'granted' ? '<span class="badge ok">فعال است</span>'
      : perm === 'denied' ? '<span class="badge bad">در مرورگر مسدود شده</span>'
      : perm === 'unsupported' ? '<span class="badge bad">این مرورگر پشتیبانی نمی‌کند</span>'
      : '<span class="badge">هنوز اجازه داده نشده</span>';

    var hours = '';
    for (var h = 6; h <= 22; h++) {
      hours += '<option value="' + h + '"' + (h === (st.reminderHour || 17) ? ' selected' : '') + '>' +
        J.faDigits(h) + ':۰۰</option>';
    }

    UI.modal({
      title: '🔔 اعلان‌ها و یادآوری',
      body:
        '<div class="alert info"><span class="ico">🔔</span><div class="body">' +
          '<div class="t">وضعیت اعلان: ' + permText + '</div>' +
          '<div class="s">یادآوری ثبت تلفات و دان هر روز، وزن‌کشی هر هفته و واکسن یک روز قبل فرستاده می‌شود.</div>' +
        '</div></div>' +
        (perm !== 'granted' ? '<button class="btn block" data-act="ask-perm" style="margin-bottom:12px">✅ اجازه‌ی نمایش اعلان</button>' : '') +
        '<div class="field"><label>ساعت یادآوری روزانه</label><select id="f-hour">' + hours + '</select></div>' +
        '<label class="remember" style="justify-content:flex-start">' +
          '<input type="checkbox" id="f-on"' + (st.notifications !== false ? ' checked' : '') + '>' +
          '<span>یادآورها روشن باشد</span></label>' +
        '<button class="btn ghost block" data-act="test" style="margin-top:12px">🔔 آزمایش اعلان</button>' +
        '<p class="tiny muted" style="margin-top:10px">نکته: در آیفون، اعلان فقط وقتی کار می‌کند که برنامه از طریق «افزودن به صفحه‌ی خانه» نصب شده باشد. یادآورها هر بار که برنامه را باز کنید هم روی صفحه نشان داده می‌شوند.</p>',
      onAct: function (act, btn, root) {
        if (act === 'ask-perm') {
          Notify.requestPermission().then(function (p) {
            UI.toast(p === 'granted' ? 'اعلان فعال شد ✅' : 'اجازه داده نشد');
            UI.closeModal();
          });
        }
        if (act === 'test') Notify.show('مرغینو', 'اعلان آزمایشی — همه‌چیز درست کار می‌کند ✅', 'test');
      },
      onOk: function (root) {
        var st2 = Store.get().settings;
        st2.reminderHour = +$('#f-hour', root).value;
        st2.notifications = $('#f-on', root).checked;
        Store.save();
        Dialogs.refresh('ذخیره شد ✅');
      }
    });
  }

  function settingsDialog() {
    var st = Store.get().settings;
    UI.modal({
      title: '⚙️ تنظیمات',
      body:
        '<div class="field"><label>نام مرغداری</label>' +
          '<input type="text" id="f-farm" value="' + esc(st.farmName || '') + '"></div>' +
        '<div class="grid-2">' +
          '<div class="field"><label>🔑 رمز مدیر (۴ رقم)</label>' +
            UI.numInput('f-mpin', st.managerPin, { mode: 'pin' }) + '</div>' +
          '<div class="field"><label>🔑 رمز کارگر (۴ رقم)</label>' +
            UI.numInput('f-wpin', st.workerPin, { mode: 'pin' }) + '</div>' +
        '</div>' +
        '<p class="tiny muted">رمزها فقط روی همین دستگاه ذخیره می‌شوند و جلوی دسترسی ساده را می‌گیرند؛ جای قفل واقعی گوشی را نمی‌گیرند.</p>',
      onOk: function (root) {
        var m = J.latinDigits($('#f-mpin', root).value).trim();
        var w = J.latinDigits($('#f-wpin', root).value).trim();
        if (!/^\d{4}$/.test(m) || !/^\d{4}$/.test(w)) { UI.toast('رمزها باید ۴ رقم باشند'); return; }
        if (m === w) { UI.toast('رمز مدیر و کارگر نباید یکی باشد'); return; }
        var s = Store.get().settings;
        s.farmName = $('#f-farm', root).value.trim();
        s.managerPin = m;
        s.workerPin = w;
        Store.save();
        Dialogs.refresh('تنظیمات ذخیره شد ✅');
      }
    });
  }

  function backupDialog() {
    UI.modal({
      title: '💾 پشتیبان‌گیری',
      body:
        '<p class="tiny muted">اطلاعات مرغینو فقط روی همین دستگاه ذخیره می‌شود. برای اینکه از بین نرود، هر چند وقت یک‌بار فایل پشتیبان بگیرید.</p>' +
        '<button class="btn block" data-act="export" style="margin:12px 0">⬇️ گرفتن فایل پشتیبان</button>' +
        '<div class="field"><label>بازیابی از فایل پشتیبان</label>' +
          '<input type="file" id="f-file" accept="application/json,.json"></div>' +
        '<p class="tiny muted">با بازیابی، اطلاعات فعلی این دستگاه جایگزین می‌شود.</p>',
      footer: '<button class="btn ghost" data-act="close-modal">بستن</button>',
      onMount: function (root) {
        $('#f-file', root).addEventListener('change', function (ev) {
          var file = ev.target.files[0];
          if (!file) return;
          var reader = new FileReader();
          reader.onload = function () {
            try {
              Store.importJSON(reader.result);
              Dialogs.refresh('اطلاعات بازیابی شد ✅');
            } catch (e) {
              UI.toast('فایل معتبر نیست');
            }
          };
          reader.readAsText(file);
        });
      },
      onAct: function (act) {
        if (act !== 'export') return;
        global.Native.saveTextFile('morghino-backup-' + J.todayISO() + '.json', Store.exportJSON(), 'application/json')
          .then(function (r) { if (r !== 'cancelled') UI.toast('فایل پشتیبان ساخته شد'); })
          .catch(function () { UI.toast('ساخت فایل پشتیبان ناموفق بود'); });
      }
    });
  }

  function installDialog() {
    var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    UI.modal({
      title: '📲 نصب مرغینو',
      body:
        (deferredInstall ? '<button class="btn block" data-act="do-install" style="margin-bottom:14px">📲 نصب روی این دستگاه</button>' : '') +
        '<div class="card"><h3>🤖 اندروید</h3><p class="tiny">در مرورگر کروم، منوی سه‌نقطه ← «افزودن به صفحه اصلی» یا «نصب برنامه».</p></div>' +
        '<div class="card"><h3>🍎 آیفون و آیپد</h3><p class="tiny">در مرورگر سافاری، دکمه‌ی اشتراک‌گذاری ⬆️ ← «Add to Home Screen / افزودن به صفحه خانه».</p></div>' +
        '<div class="card"><h3>🖥️ ویندوز</h3><p class="tiny">در کروم یا اِج، آیکن نصب ⊕ در نوار آدرس ← «Install / نصب».</p></div>' +
        (isIOS ? '<p class="tiny muted">در آیفون حتماً از سافاری استفاده کنید.</p>' : ''),
      footer: '<button class="btn ghost" data-act="close-modal">بستن</button>',
      onAct: function (act) {
        if (act === 'do-install' && deferredInstall) {
          deferredInstall.prompt();
          deferredInstall.userChoice.finally(function () { deferredInstall = null; UI.closeModal(); });
        }
      }
    });
  }

  /* ================= همگام‌سازی با سرور ================= */

  function syncStatusText() {
    var st = global.Sync.state;
    if (st.status === 'off') return { icon: '☁️', text: 'وصل نیست', cls: '' };
    if (st.status === 'syncing') return { icon: '🔄', text: 'در حال همگام‌سازی…', cls: 'info' };
    if (st.status === 'offline') return { icon: '📴', text: 'اینترنت نیست — ثبت‌ها محفوظ است', cls: 'bad' };
    if (st.status === 'error') return { icon: '⚠️', text: st.message || 'خطا', cls: 'bad' };
    return { icon: '✅', text: 'به‌روز — ' + relTime(st.lastOk), cls: 'ok' };
  }

  /** «۳ دقیقه پیش» */
  function relTime(t) {
    if (!t) return '—';
    var sec = Math.round((Date.now() - t) / 1000);
    if (sec < 60) return 'همین الان';
    var min = Math.round(sec / 60);
    if (min < 60) return J.num(min) + ' دقیقه پیش';
    var hr = Math.round(min / 60);
    if (hr < 24) return J.num(hr) + ' ساعت پیش';
    return J.num(Math.round(hr / 24)) + ' روز پیش';
  }

  function refreshSyncButton() {
    var btn = $('#btn-sync');
    if (!btn) return;
    var on = global.Sync.isOn();
    btn.classList.toggle('hidden', !on);
    if (on) btn.textContent = syncStatusText().icon;
  }

  function syncDialog() {
    var Sync = global.Sync;
    var cfg = Sync.config();
    var isManager = Store.isManager();

    if (Sync.isOn()) {
      var st = syncStatusText();
      UI.modal({
        title: '📡 همگام‌سازی',
        body:
          '<div class="alert ' + (st.cls === 'ok' ? 'ok' : st.cls === 'bad' ? 'due' : 'info') + '">' +
            '<span class="ico">' + st.icon + '</span><div class="body">' +
            '<div class="t">' + esc(st.text) + '</div>' +
            '<div class="s">گزارش کارگر و مدیر خودکار بین گوشی‌ها رد و بدل می‌شود.</div></div></div>' +
          '<div class="list">' +
            '<div class="item"><span class="ico">🔑</span><div class="body"><div class="s">کد مرغداری</div>' +
              '<div class="t" style="letter-spacing:1px">' + esc(cfg.farmId) + '</div></div></div>' +
            '<div class="item"><span class="ico">🌐</span><div class="body"><div class="s">آدرس سرور</div>' +
              '<div class="t tiny" style="word-break:break-all">' + esc(cfg.url) + '</div></div></div>' +
          '</div>' +
          '<button class="btn block" data-act="sync-now" style="margin-top:12px">🔄 همگام‌سازی همین حالا</button>' +
          '<button class="btn ghost block" data-act="sync-share" style="margin-top:8px">📨 فرستادن کد برای کارگر</button>' +
          (isManager ? '<button class="btn soft block" data-act="sync-off" style="margin-top:8px">قطع اتصال این گوشی</button>' : ''),
        footer: '<button class="btn ghost" data-act="close-modal">بستن</button>',
        onAct: function (act) {
          if (act === 'sync-now') {
            UI.toast('در حال همگام‌سازی…');
            Sync.run({ full: true }).then(function () {
              UI.closeModal();
              render();
              UI.toast(Sync.state.status === 'ok' ? 'به‌روز شد ✅' : (Sync.state.message || 'ناموفق'));
            });
          }
          if (act === 'sync-share') {
            var txt = 'برنامه‌ی مرغینو — برای اتصال:\nآدرس سرور: ' + cfg.url + '\nکد مرغداری: ' + cfg.farmId;
            shareOrCopy(txt, 'کد مرغداری');
          }
          if (act === 'sync-off') {
            UI.confirmBox('قطع اتصال', 'این گوشی دیگر با بقیه همگام نمی‌شود. اطلاعات روی خودش می‌ماند.', function () {
              Sync.disconnect();
              refreshSyncButton();
              Dialogs.refresh('اتصال قطع شد');
            }, 'بله، قطع کن');
          }
        }
      });
      return;
    }

    UI.modal({
      title: '📡 اتصال به سرور',
      body:
        '<p class="tiny muted">با اتصال به سرور، هرچه کارگر ثبت می‌کند خودکار روی گوشی مدیر هم دیده می‌شود. ' +
          'بدون اتصال هم برنامه کامل کار می‌کند، ولی اطلاعات هر گوشی جداست.</p>' +
        '<div class="field"><label>🌐 آدرس سرور</label>' +
          '<input type="text" id="f-url" dir="ltr" value="' + esc(cfg.url || '') + '" placeholder="https://morghino.liara.run"></div>' +
        '<hr class="sep">' +
        '<div class="field"><label>🔑 کد مرغداری</label>' +
          '<input type="text" id="f-farm" dir="ltr" placeholder="MRG-XXXX-XXXX" style="letter-spacing:1px"></div>' +
        '<div class="field"><label>رمز ۴ رقمی شما</label>' +
          UI.numInput('f-pin', '', { mode: 'pin', placeholder: '····' }) +
          '<div class="hint">همان رمزی که مدیر برای شما گفته است.</div></div>' +
        '<button class="btn block" data-act="sync-join">🔗 اتصال به این مرغداری</button>' +
        (isManager
          ? '<hr class="sep"><p class="tiny muted">اگر اولین بار است و هنوز مرغداری‌ای روی سرور ندارید:</p>' +
            '<button class="btn ghost block" data-act="sync-create">➕ ساخت مرغداری تازه روی سرور</button>'
          : ''),
      footer: '<button class="btn ghost" data-act="close-modal">بستن</button>',
      onAct: function (act, btn, root) {
        var url = $('#f-url', root).value.trim();
        if (!/^https?:\/\//i.test(url)) { UI.toast('آدرس سرور را با https:// بنویسید'); return; }

        if (act === 'sync-create') {
          var s = Store.get();
          UI.toast('در حال ساخت…');
          global.Sync.createFarm(url, s.settings.farmName, s.settings.managerPin, s.settings.workerPin)
            .then(function (data) {
              UI.closeModal();
              showFarmCode(data.farmId, url);
              global.Sync.run({ full: true }).then(refreshSyncButton);
            })
            .catch(function (e) { UI.toast(e.message || 'ساخت ناموفق بود'); });
          return;
        }

        if (act === 'sync-join') {
          var farmId = $('#f-farm', root).value.trim().toUpperCase();
          var pin = J.latinDigits($('#f-pin', root).value).trim();
          if (!farmId) { UI.toast('کد مرغداری را وارد کنید'); return; }
          if (!/^\d{4}$/.test(pin)) { UI.toast('رمز باید ۴ رقم باشد'); return; }

          var cfg2 = global.Sync.config();
          var old = { url: cfg2.url, farmId: cfg2.farmId };
          cfg2.url = url.replace(/\/+$/, '');
          cfg2.farmId = farmId;
          cfg2.stamp = 0;
          cfg2.lastAt = 0;
          Store.save();

          UI.toast('در حال اتصال…');
          global.Sync.request('/api/sync', { farmId: farmId, pin: pin, since: 0, cycles: [] })
            .then(function (data) {
              // رمز درست بود؛ همان را روی این گوشی هم ذخیره می‌کنیم تا ورود و
              // همگام‌سازی بعدی با آن انجام شود
              var st = Store.get().settings;
              if (data.role === 'manager') st.managerPin = pin; else st.workerPin = pin;
              Store.save();
              return global.Sync.run({ full: true }).then(function () {
                UI.closeModal();
                refreshSyncButton();
                render();
                UI.toast('وصل شد ✅ (' + (data.role === 'manager' ? 'مدیر' : 'کارگر') + ')');
              });
            })
            .catch(function (e) {
              cfg2.url = old.url;
              cfg2.farmId = old.farmId;
              Store.save();
              UI.toast(e.message || 'اتصال ناموفق بود');
            });
        }
      }
    });
  }

  function showFarmCode(farmId, url) {
    UI.modal({
      title: '✅ مرغداری ساخته شد',
      body:
        '<p>این کد را به کارگر بدهید تا در گوشی خودش وارد کند:</p>' +
        '<div class="stat hero ok"><span class="k">کد مرغداری</span>' +
          '<span class="v" style="letter-spacing:2px;font-size:26px">' + esc(farmId) + '</span></div>' +
        '<div class="field" style="margin-top:12px"><label>آدرس سرور</label>' +
          '<input type="text" dir="ltr" readonly value="' + esc(url) + '"></div>' +
        '<p class="tiny muted">کارگر باید در گوشی خودش: منو ← اتصال به سرور ← این آدرس و کد را بزند و رمز کارگر را وارد کند.</p>',
      footer: '<button class="btn ghost" data-act="close-modal">بستن</button>' +
              '<button class="btn" data-act="share-code">📨 فرستادن</button>',
      onAct: function (act) {
        if (act !== 'share-code') return;
        var txt = 'برنامه‌ی مرغینو — برای اتصال:\nآدرس سرور: ' + url + '\nکد مرغداری: ' + farmId;
        shareOrCopy(txt, 'کد مرغداری');
      }
    });
  }

  function aboutDialog() {
    UI.modal({
      title: 'ℹ️ راهنمای مرغینو',
      body:
        '<div class="card"><h3>👷 کارگر چه کار می‌کند؟</h3><p class="tiny">' +
          'هر روز دو دکمه: «تلفات امروز» و «دان امروز». هفته‌ای یک‌بار هم «وزن‌کشی». همین.</p></div>' +
        '<div class="card"><h3>👨‍💼 مدیر چه کار می‌کند؟</h3><p class="tiny">' +
          'تعریف دوره، ثبت هزینه‌ها، تعیین تاریخ واکسن، وارد کردن فی روز مرغ و دیدن سود دوره.</p></div>' +
        '<div class="card"><h3>🧮 نرخ تبدیل چطور حساب می‌شود؟</h3><p class="tiny">' +
          'کل دان مصرفی ÷ تعداد جوجه‌ی زنده = دان هر مرغ<br>' +
          'دان هر مرغ ÷ میانگین وزن (کیلوگرم) = نرخ تبدیل<br>' +
          'تعداد زنده = تعداد کل گله − کل تلفات</p></div>' +
        '<div class="card"><h3>💾 اطلاعات کجاست؟</h3><p class="tiny">' +
          'روی همین دستگاه. اینترنت لازم نیست. برای اطمینان، از منو فایل پشتیبان بگیرید.</p></div>' +
        '<p class="tiny muted center">مرغینو نسخه‌ی ' + J.faDigits(APP_VERSION) + '</p>',
      footer: '<button class="btn ghost" data-act="close-modal">بستن</button>'
    });
  }

  /** فرستادن متن با برنامه‌های گوشی؛ اگر نشد، کپی در حافظه */
  function shareOrCopy(txt, title) {
    global.Native.shareText(txt, title).then(function (r) {
      if (r === 'copied') UI.toast('کپی شد ✅');
    }).catch(function () { UI.toast('امکان اشتراک‌گذاری نیست'); });
  }

  var CONTACT_EMAIL = 'engineerzare17@gmail.com';
  var CONTACT_PHONE = '09132519608';

  function contactDialog() {
    UI.modal({
      title: '✉️ درباره‌ی ما',
      body:
        '<div class="card"><h3>🐔 داستان مرغینو</h3><p>' +
          'مرغینو در ابتدا برای رفع نیاز شخصی و مدیریت مرغداری خودمان ساخته شد. ' +
          'بعد از اینکه همکاران مرغدار آن را دیدند و درخواست کردند، تصمیم گرفتیم آن را ' +
          '<strong>به‌صورت رایگان</strong> در اختیار همه قرار دهیم.</p></div>' +
        '<div class="card"><h3>📞 مشاوره‌ی مرغداری</h3><p>' +
          'برای دریافت مشاوره درباره‌ی بهبود نرخ تبدیل، جیره‌نویسی و مدیریت فارم، ' +
          'خوشحال می‌شویم با ما تماس بگیرید.</p>' +
          '<a class="btn block" href="tel:' + CONTACT_PHONE + '" ' +
            'style="margin-top:10px;text-decoration:none">📞 تماس با ' +
            '<span dir="ltr">' + J.faDigits('0913 251 9608') + '</span></a>' +
          '<button class="btn ghost block" data-act="copy-phone" style="margin-top:8px">📋 کپی شماره‌ی تماس</button></div>' +
        '<div class="card"><h3>💬 انتقاد، پیشنهاد و گزارش مشکل</h3><p>' +
          'اگر انتقاد یا پیشنهادی درباره‌ی مرغینو دارید، به مشکلی برخورده‌اید یا امکان تازه‌ای ' +
          'برای برنامه در نظر دارید، لطفا برای ما ایمیل بفرستید.</p>' +
          '<a class="btn block" href="mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent('مرغینو') + '" ' +
            'dir="ltr" style="margin-top:10px;text-decoration:none">' + CONTACT_EMAIL + '</a>' +
          '<button class="btn ghost block" data-act="copy-email" style="margin-top:8px">📋 کپی آدرس ایمیل</button></div>' +
        '<p class="tiny muted center">طراحی و توسعه توسط <strong>راهینو</strong></p>' +
        '<p class="tiny muted center">مرغینو نسخه‌ی ' + J.faDigits(APP_VERSION) + '</p>',
      footer: '<button class="btn ghost" data-act="close-modal">بستن</button>',
      onAct: function (act) {
        var text = act === 'copy-email' ? CONTACT_EMAIL : (act === 'copy-phone' ? CONTACT_PHONE : '');
        if (!text) return;
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { UI.toast('کپی شد ✅'); });
      }
    });
  }

  function userDialog() {
    var isManager = Store.isManager();
    UI.modal({
      title: '👤 کاربر',
      body: '<div class="alert info"><span class="ico">' + (isManager ? '👨‍💼' : '👷') + '</span>' +
        '<div class="body"><div class="t">' + (isManager ? 'مدیر' : 'کارگر') + '</div>' +
        '<div class="s">' + (isManager ? 'به همه‌ی بخش‌ها دسترسی دارید.' : 'به بخش هزینه‌ها دسترسی ندارید.') + '</div></div></div>' +
        '<div class="drawer-list">' +
          '<button class="drawer-item" data-act="switch-user"><span class="ico">🔁</span><span class="grow">تعویض کاربر</span></button>' +
          '<button class="drawer-item" data-act="logout"><span class="ico">🚪</span><span class="grow">خروج</span></button>' +
        '</div>',
      footer: null
    });
  }

  /* ================= جمع‌بندی ================= */

  function saveSummary(rating) {
    var fields = {};
    $$('[data-sum]').forEach(function (t) { fields[t.getAttribute('data-sum')] = t.value; });
    if (rating != null) fields.rating = rating;
    Store.setObject('summary', fields);
  }

  /* ================= اعلان‌ها ================= */

  function maybeAskNotifications() {
    if (localStorage.getItem('morghino.askedNotif')) return;
    if (Notify.permission() !== 'default') return;
    if (!Store.activeCycle()) return;
    localStorage.setItem('morghino.askedNotif', '1');
    setTimeout(function () {
      UI.modal({
        title: '🔔 یادآوری‌ها',
        body: '<p>می‌خواهید هر روز برای ثبت تلفات و دان، و هر هفته برای وزن‌کشی، یادآوری بگیرید؟</p>',
        footer: '<button class="btn ghost" data-act="close-modal">بعداً</button>' +
                '<button class="btn" data-act="modal-ok">بله</button>',
        onOk: function () {
          Notify.requestPermission().then(function (p) {
            UI.closeModal();
            UI.toast(p === 'granted' ? 'یادآوری فعال شد ✅' : 'باشد، بعداً می‌توانید از منو فعال کنید');
          });
        }
      });
    }, 800);
  }

  /* ================= رویدادها ================= */

  var actions = {
    'reminder': function (btn) {
      var t = btn.getAttribute('data-target');
      if (t === 'mortality') Dialogs.mortality();
      else if (t === 'feed') Dialogs.feed();
      else if (t === 'weight') Dialogs.weight();
      else if (t === 'vaccine') Dialogs.vaccineDay(btn.getAttribute('data-id'));
    },
    'mortality': function () { Dialogs.mortality(); },
    'feed': function () { Dialogs.feed(); },
    'weight': function () { Dialogs.weight(); },
    'weight-edit': function (btn) { Dialogs.weight(btn.getAttribute('data-id')); },
    'day-edit': function (btn) { Dialogs.day(btn.getAttribute('data-date')); },
    'fcr-date': function () { Dialogs.fcrDate(); },
    'vaccine-add': function () { Dialogs.vaccine(); },
    'vaccine-edit': function (btn) { Dialogs.vaccine(btn.getAttribute('data-id')); },
    'vaccine-done': function (btn) {
      Store.upsert('vaccines', { id: btn.getAttribute('data-id'), done: true });
      Dialogs.refresh('واکسن انجام‌شده ثبت شد ✅');
    },
    'expense-add': function () { Dialogs.expense(); },
    'cat-open': function (btn) { Dialogs.category(btn.getAttribute('data-cat')); },
    'sale-edit': function () { Dialogs.sale(); },
    'cycle-new': function () { cycleWizard(false); },
    'cycle-edit': function () { cycleWizard(true); },
    'cycles': function () { cyclesDialog(); },
    'settings': function () { settingsDialog(); },
    'notif': function () { notifDialog(); },
    'sync': function () { syncDialog(); },
    'backup': function () { backupDialog(); },
    'install': function () { installDialog(); },
    'about': function () { aboutDialog(); },
    'contact': function () { contactDialog(); },
    'switch-user': function () { UI.closeModal(); Store.logout(); showLogin(); },
    'logout': function () { UI.closeModal(); Store.logout(); showLogin(); },
    'summary-save': function () { saveSummary(); UI.toast('جمع‌بندی ذخیره شد ✅'); },
    'rate': function (btn) { saveSummary(+btn.getAttribute('data-v')); render(); },
    'print': function () { window.print(); },
    'share': function () {
      var txt = Views.reportText(Store.activeCycle(), Store.isManager());
      shareOrCopy(txt, 'گزارش مرغینو');
    },
    'close-cycle': function () {
      UI.confirmBox('بستن دوره', 'دوره بسته شود؟ بعد از آن فقط برای مطالعه باقی می‌ماند.', function () {
        Store.setCycle({ status: 'closed' });
        Dialogs.refresh('دوره بسته شد');
      }, 'بله، ببند');
    }
  };

  function handleAction(ev) {
    var btn = ev.target.closest('[data-act]');
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    if (actions[act]) {
      ev.preventDefault();
      actions[act](btn);
    }
  }

  function bindApp() {
    $('#view').addEventListener('click', handleAction);
    $('#modal-root').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-act]');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      // فقط کارهای منو در پنجره‌ها اجرا می‌شوند؛ بقیه را خود پنجره مدیریت می‌کند
      if (['cycle-new', 'cycle-edit', 'cycles', 'settings', 'notif', 'backup', 'install',
           'about', 'contact', 'switch-user', 'logout', 'vaccine-add', 'sync'].indexOf(act) >= 0) {
        ev.preventDefault();
        UI.closeModal();
        actions[act](btn);
      }
    });

    $('#btn-menu').addEventListener('click', menuDialog);
    $('#btn-role').addEventListener('click', userDialog);
    $('#btn-sync').addEventListener('click', syncDialog);

    $('#tabbar').addEventListener('click', function (ev) {
      var t = ev.target.closest('.tab');
      if (!t) return;
      UI.state.tab = t.getAttribute('data-tab');
      render();
    });

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstall = e;
    });
  }

  /* ================= به‌روزرسانی خودکار برنامه ================= */

  /* برنامه آفلاین کار می‌کند، پس فایل‌هایش از حافظه‌ی دستگاه خوانده می‌شود.
     این بخش مطمئن می‌شود نسخه‌ی تازه‌ی منتشرشده به دست کاربر برسد:
     سرویس‌ورکر جدید بلافاصله جای قبلی را می‌گیرد و صفحه یک‌بار خودش
     تازه می‌شود. */
  function setupServiceWorker() {
    if (global.Native.isApp) return;           // در اپ اندروید فایل‌ها داخل خود برنامه‌اند
    if (!('serviceWorker' in navigator)) return;
    var reloading = false;
    // بار اولی که برنامه باز می‌شود سرویس‌ورکر تازه نصب می‌شود و کنترل را
    // می‌گیرد؛ آن یک‌بار تازه‌سازی لازم نیست و فقط کار کاربر را به هم می‌ریزد.
    var hadController = !!navigator.serviceWorker.controller;

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) { hadController = true; return; }
      if (reloading) return;         // فقط یک‌بار، تا حلقه‌ی تازه‌سازی درست نشود
      reloading = true;
      UI.toast('نسخه‌ی جدید برنامه گرفته شد…');
      setTimeout(function () { location.reload(); }, 400);
    });

    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        // هر بار که برنامه باز یا از پس‌زمینه برگردانده می‌شود، نسخه‌ی تازه بررسی شود
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden) reg.update().catch(function () {});
        });
      }).catch(function (e) {
        console.warn('ثبت سرویس‌ورکر ناموفق بود', e);
      });
    });
  }

  /* ================= شروع ================= */

  function init() {
    // ثبت سرویس‌ورکر به رویداد load وابسته است، پس نباید منتظر چیزی بماند
    setupServiceWorker();
    global.Native.init().then(start, start);
  }

  function start() {
    Store.load();
    bindLogin();
    bindApp();

    if (Store.session() && !Store.needsSetup()) showApp();
    else showLogin();
  }

  global.App = { render: render, init: init, showLogin: showLogin };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
