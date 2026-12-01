/* مرغینو — یادآورها و اعلان‌ها
 *
 * اعلان‌ها روی خود دستگاه ساخته می‌شوند (بدون سرور). تا وقتی برنامه باز
 * باشد یا در پس‌زمینه زنده باشد، یادآورها بررسی و نمایش داده می‌شوند و
 * در هر حال روی صفحه‌ی اصلی به شکل کارت هشدار دیده می‌شوند.
 */
(function (global) {
  'use strict';

  var SENT_KEY = 'morghino.notified.v1';

  function sentLog() {
    try { return JSON.parse(localStorage.getItem(SENT_KEY) || '{}'); } catch (e) { return {}; }
  }

  function markSent(key) {
    var log = sentLog();
    log[key] = Date.now();
    // فقط ۲۰۰ کلید آخر را نگه می‌داریم
    var keys = Object.keys(log);
    if (keys.length > 200) {
      keys.sort(function (a, b) { return log[a] - log[b]; });
      keys.slice(0, keys.length - 200).forEach(function (k) { delete log[k]; });
    }
    localStorage.setItem(SENT_KEY, JSON.stringify(log));
  }

  function wasSent(key) { return !!sentLog()[key]; }

  /** فهرست یادآورهای فعال برای دوره‌ی جاری */
  function pending(cycle, role) {
    var J = global.J;
    if (!cycle || cycle.status !== 'active') return [];
    var today = J.todayISO();
    var list = [];

    if (cycle.start.entryDate && J.diffDays(cycle.start.entryDate, today) < 0) return [];

    // ۱) تلفات روزانه
    var m = global.Store.list(cycle, 'mortality').filter(function (r) { return r.date === today; })[0];
    if (!m) {
      list.push({
        key: 'mortality-' + today,
        icon: '🪶',
        title: 'ثبت تلفات امروز',
        body: 'تعداد تلفات امروز هنوز وارد نشده است.',
        tab: 'report',
        action: 'mortality',
        level: 'due',
        daily: true
      });
    }

    // ۲) دان مصرفی روزانه
    var f = global.Store.list(cycle, 'feed').filter(function (r) { return r.date === today; })[0];
    if (!f) {
      list.push({
        key: 'feed-' + today,
        icon: '🌾',
        title: 'ثبت دان امروز',
        body: 'وزن دان مصرفی امروز هنوز وارد نشده است.',
        tab: 'report',
        action: 'feed',
        level: 'due',
        daily: true
      });
    }

    // ۳) وزن‌کشی هفتگی
    var next = global.Calc.nextWeighing(cycle);
    if (next && next <= today) {
      var late = J.diffDays(next, today);
      list.push({
        key: 'weigh-' + next,
        icon: '⚖️',
        title: 'وزن‌کشی هفتگی',
        body: late > 0 ? 'وزن‌کشی این هفته ' + J.faDigits(late) + ' روز عقب افتاده است.'
                       : 'امروز روز وزن‌کشی هفتگی است.',
        tab: 'report',
        action: 'weight',
        level: 'due'
      });
    }

    // ۴) واکسن — روز قبل «فردا روز واکسن» و روز خودش «امروز روز واکسن»
    global.Store.list(cycle, 'vaccines').forEach(function (v) {
      if (v.done || !v.date) return;
      var d = J.diffDays(today, v.date); // چند روز مانده
      if (d === 1 || d === 0) {
        list.push({
          key: 'vaccine-' + v.id + '-' + today,
          id: v.id,
          icon: '💉',
          title: d === 1 ? 'فردا روز واکسن است' : 'امروز روز واکسن است',
          body: v.name + ' — ' + J.fmt(v.date),
          tab: 'report',
          action: 'vaccine',
          btn: 'باشه',
          level: d === 0 ? 'due' : 'soon'
        });
      } else if (d < 0 && role !== 'worker') {
        // واکسن عقب‌افتاده فقط به مدیر گزارش می‌شود
        list.push({
          key: 'vaccine-late-' + v.id + '-' + today,
          id: v.id,
          icon: '💉',
          title: 'واکسن عقب‌افتاده: ' + v.name,
          body: J.faDigits(-d) + ' روز از تاریخ واکسن گذشته است.',
          tab: 'report',
          action: 'vaccine',
          btn: 'باشه',
          level: 'due'
        });
      }
    });

    return list;
  }

  function inApp() { return !!(global.Native && global.Native.isApp); }

  function permission() {
    if (inApp()) return global.Native.notifPermission();
    return (typeof Notification === 'undefined') ? 'unsupported' : Notification.permission;
  }

  function requestPermission() {
    if (inApp()) {
      return global.Native.requestNotifPermission().then(function (p) {
        lastSchedule = 0;   // بعد از اجازه، یادآورها همان لحظه زمان‌بندی شوند
        return p;
      });
    }
    if (typeof Notification === 'undefined') return Promise.resolve('unsupported');
    return Notification.requestPermission();
  }

  function show(title, body, tag) {
    if (inApp()) { global.Native.showNow(title, body); return; }
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    var opts = {
      body: body,
      tag: tag,
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      dir: 'rtl',
      lang: 'fa',
      renotify: false,
      vibrate: [120, 60, 120]
    };
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready.then(function (reg) {
        reg.showNotification(title, opts);
      }).catch(function () { try { new Notification(title, opts); } catch (e) {} });
    } else {
      try { new Notification(title, opts); } catch (e) {}
    }
  }

  /** یادآورهای سررسیده را (یک‌بار در روز برای هر مورد) اعلان می‌کند */
  function fireDue(cycle, settings) {
    if (!settings || settings.notifications === false) return;
    if (permission() !== 'granted') return;
    var hour = new Date().getHours();
    var role = global.Store.isManager() ? 'manager' : 'worker';
    pending(cycle, role).forEach(function (r) {
      // یادآورهای روزانه فقط از ساعت تنظیم‌شده به بعد اعلان می‌شوند
      if (r.daily && hour < (Number(settings.reminderHour) || 17)) return;
      if (wasSent(r.key)) return;
      show('مرغینو — ' + r.title, r.body, r.key);
      markSent(r.key);
    });
  }

  /* ---------- اپ اندروید: اعلان زمان‌بندی‌شده، حتی وقتی برنامه بسته است ---------- */

  var DAYS_AHEAD = 14;
  var lastSchedule = 0;

  function atTime(iso, hour) {
    var d = global.J.parseISO(iso);
    d.setHours(hour, 0, 0, 0);
    return d.getTime();
  }

  /** فهرست اعلان‌های دو هفته‌ی آینده برای دوره‌ی جاری */
  function plan(cycle, settings, role) {
    var J = global.J;
    var out = [];
    if (!cycle || cycle.status !== 'active') return out;
    if (!settings || settings.notifications === false) return out;

    var now = Date.now();
    var today = J.todayISO();
    var hour = Number(settings.reminderHour) || 17;
    var startDay = cycle.start.entryDate && J.diffDays(today, cycle.start.entryDate) > 0
      ? cycle.start.entryDate : today;

    function add(at, title, body, action) {
      if (at > now + 30000) out.push({ at: at, title: 'مرغینو — ' + title, body: body, action: action });
    }

    // ۱) ثبت روزانه‌ی تلفات و دان
    var hasM = global.Store.list(cycle, 'mortality').some(function (r) { return r.date === today; });
    var hasF = global.Store.list(cycle, 'feed').some(function (r) { return r.date === today; });
    for (var i = 0; i < DAYS_AHEAD; i++) {
      var day = J.addDays(startDay, i);
      var body = 'تلفات و دان مصرفی امروز را ثبت کنید.';
      if (day === today) {
        if (hasM && hasF) continue;
        if (hasM) body = 'وزن دان مصرفی امروز هنوز وارد نشده است.';
        else if (hasF) body = 'تعداد تلفات امروز هنوز وارد نشده است.';
      }
      add(atTime(day, hour), 'ثبت روزانه', body, 'mortality');
    }

    // ۲) وزن‌کشی هفتگی
    var next = global.Calc.nextWeighing(cycle);
    if (next && next > today) add(atTime(next, 8), 'وزن‌کشی هفتگی', 'امروز روز وزن‌کشی هفتگی است.', 'weight');

    // ۳) واکسن: شبِ قبل و صبحِ همان روز
    var horizon = J.addDays(today, DAYS_AHEAD);
    global.Store.list(cycle, 'vaccines').forEach(function (v) {
      if (v.done || !v.date || v.date > horizon) return;
      add(atTime(J.addDays(v.date, -1), 19), 'فردا روز واکسن است', v.name + ' — ' + J.fmt(v.date), 'vaccine');
      add(atTime(v.date, 7), 'امروز روز واکسن است', v.name + ' — ' + J.fmt(v.date), 'vaccine');
    });

    // نقش فعلاً در زمان‌بندی فرقی ایجاد نمی‌کند؛ هر دو یادآور ثبت روزانه را لازم دارند
    void role;
    out.sort(function (a, b) { return a.at - b.at; });
    return out;
  }

  function scheduleApp(cycle, settings) {
    var role = global.Store.isManager() ? 'manager' : 'worker';
    return global.Native.replaceScheduled(plan(cycle, settings, role));
  }

  var timer = null;

  function startWatching(getCycle, getSettings) {
    function tick() {
      if (inApp()) {
        // هر دقیقه بررسی می‌شود، ولی فقط اگر چیزی عوض شده باشد دوباره زمان‌بندی می‌شود
        if (Date.now() - lastSchedule < 55000) return;
        lastSchedule = Date.now();
        scheduleApp(getCycle(), getSettings());
        return;
      }
      fireDue(getCycle(), getSettings());
    }
    tick();
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 60000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) tick();
      // وقتی اپ به پس‌زمینه می‌رود، آخرین ثبت‌ها در زمان‌بندی لحاظ شود
      if (document.hidden && inApp()) { lastSchedule = 0; tick(); }
    });
  }

  global.Notify = {
    pending: pending,
    permission: permission,
    requestPermission: requestPermission,
    show: show,
    fireDue: fireDue,
    plan: plan,
    startWatching: startWatching
  };
})(window);
