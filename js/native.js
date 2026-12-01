/* مرغینو — پل امکانات گوشی در نسخه‌ی اندروید (کافه‌بازار)
 *
 * همین کدها هم در مرورگر اجرا می‌شوند و هم داخل اپ اندروید (Capacitor).
 * اینجا فقط چیزهایی که داخل اپ فرق دارند جمع شده‌اند: اشتراک‌گذاری،
 * ذخیره‌ی فایل پشتیبان، اعلان زمان‌بندی‌شده و دکمه‌ی «برگشت» گوشی.
 * در مرورگر، Native.isApp برابر false است و برنامه مثل قبل کار می‌کند.
 */
(function (global) {
  'use strict';

  var Cap = global.Capacitor;
  var isApp = !!(Cap && typeof Cap.isNativePlatform === 'function' && Cap.isNativePlatform());

  function plugin(name) {
    if (!isApp) return null;
    try {
      if (typeof Cap.registerPlugin === 'function') return Cap.registerPlugin(name);
    } catch (e) { /* ادامه */ }
    return (Cap.Plugins && Cap.Plugins[name]) || null;
  }

  var App = plugin('App');
  var Share = plugin('Share');
  var Filesystem = plugin('Filesystem');
  var LocalNotifications = plugin('LocalNotifications');

  /* ---------------- اشتراک‌گذاری متن ---------------- */

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return 'copied'; });
    }
    return Promise.reject(new Error('unsupported'));
  }

  /** متن را با برنامه‌های گوشی (پیام‌رسان، ایتا، بله و…) می‌فرستد؛ اگر نشد کپی می‌کند */
  function shareText(text, title) {
    if (Share) {
      return Share.share({ title: title || 'مرغینو', text: text, dialogTitle: title || 'فرستادن با…' })
        .then(function () { return 'shared'; })
        .catch(function (e) {
          // بستن پنجره‌ی اشتراک توسط کاربر خطا نیست
          if (e && /cancel/i.test(String(e.message || e))) return 'cancelled';
          return copyText(text);
        });
    }
    if (navigator.share) {
      return navigator.share({ title: title, text: text })
        .then(function () { return 'shared'; })
        .catch(function () { return 'cancelled'; });
    }
    return copyText(text);
  }

  /* ---------------- ذخیره‌ی فایل ---------------- */

  /** فایل متنی (مثلاً پشتیبان JSON) می‌سازد؛ در اپ، پنجره‌ی ذخیره/فرستادن باز می‌شود */
  function saveTextFile(fileName, text, mime) {
    if (Filesystem && Share) {
      return Filesystem.writeFile({
        path: fileName,
        data: text,
        directory: 'CACHE',
        encoding: 'utf8'
      }).then(function (res) {
        return Share.share({ title: fileName, files: [res.uri], dialogTitle: 'ذخیره یا فرستادن فایل پشتیبان' });
      }).then(function () { return 'shared'; })
        .catch(function (e) {
          if (e && /cancel/i.test(String(e.message || e))) return 'cancelled';
          throw e;
        });
    }
    var blob = new Blob([text], { type: mime || 'application/octet-stream' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    return Promise.resolve('downloaded');
  }

  /* ---------------- اعلان‌ها ---------------- */

  var notifPerm = 'default';

  function mapPerm(p) {
    if (p === 'granted') return 'granted';
    if (p === 'denied') return 'denied';
    return 'default';
  }

  function notifPermission() { return notifPerm; }

  function requestNotifPermission() {
    if (!LocalNotifications) return Promise.resolve('unsupported');
    return LocalNotifications.requestPermissions()
      .then(function (r) { notifPerm = mapPerm(r && r.display); return notifPerm; })
      .catch(function () { return notifPerm; });
  }

  /* شناسه‌ی اعلان‌های زمان‌بندی‌شده‌ی مرغینو از این عدد شروع می‌شود */
  var ID_BASE = 7000;
  var ID_MAX = 7200;
  var lastPlanKey = null;

  /** فهرست اعلان‌های زمان‌بندی‌شده را با فهرست تازه جایگزین می‌کند */
  function replaceScheduled(list) {
    if (!LocalNotifications || notifPerm !== 'granted') return Promise.resolve();
    var key = JSON.stringify(list);
    if (key === lastPlanKey) return Promise.resolve();
    lastPlanKey = key;

    var ids = [];
    for (var i = ID_BASE; i < ID_MAX; i++) ids.push({ id: i });

    return LocalNotifications.cancel({ notifications: ids })
      .catch(function () {})
      .then(function () {
        if (!list.length) return;
        return LocalNotifications.schedule({
          notifications: list.slice(0, ID_MAX - ID_BASE).map(function (n, i) {
            return {
              id: ID_BASE + i,
              title: n.title,
              body: n.body,
              largeBody: n.body,
              schedule: { at: new Date(n.at), allowWhileIdle: true },
              smallIcon: 'ic_stat_morghino',
              iconColor: '#F08A28',
              extra: { action: n.action || '' }
            };
          })
        });
      })
      .catch(function (e) {
        lastPlanKey = null;
        console.warn('زمان‌بندی اعلان ناموفق بود', e);
      });
  }

  /** نمایش فوری یک اعلان (مثلاً «آزمایش اعلان») */
  function showNow(title, body) {
    if (!LocalNotifications) return Promise.resolve();
    return LocalNotifications.schedule({
      notifications: [{
        id: ID_MAX + Math.floor(Math.random() * 1000),
        title: title,
        body: body,
        schedule: { at: new Date(Date.now() + 1000), allowWhileIdle: true },
        smallIcon: 'ic_stat_morghino',
        iconColor: '#F08A28'
      }]
    }).catch(function () {});
  }

  /* ---------------- دکمه‌ی برگشت گوشی ---------------- */

  function bindBackButton() {
    if (!App) return;
    App.addListener('backButton', function () {
      var root = document.getElementById('modal-root');
      if (root && root.children.length) {
        // اول پنجره‌ی باز بسته شود
        root.innerHTML = '';
        return;
      }
      App.exitApp();
    });
  }

  /* ---------------- راه‌اندازی ---------------- */

  var readyPromise = null;

  /** قبل از شروع برنامه یک‌بار صدا زده می‌شود */
  function init() {
    if (readyPromise) return readyPromise;
    if (!isApp) {
      readyPromise = Promise.resolve();
      return readyPromise;
    }
    document.documentElement.classList.add('is-app');
    bindBackButton();
    var perm = LocalNotifications
      ? LocalNotifications.checkPermissions()
          .then(function (r) { notifPerm = mapPerm(r && r.display); })
          .catch(function () {})
      : Promise.resolve();
    // اگر پاسخ دیر برسد، برنامه منتظر نمی‌ماند
    readyPromise = Promise.race([perm, new Promise(function (res) { setTimeout(res, 1500); })]);
    return readyPromise;
  }

  global.Native = {
    isApp: isApp,
    init: init,
    shareText: shareText,
    saveTextFile: saveTextFile,
    notifPermission: notifPermission,
    requestNotifPermission: requestNotifPermission,
    replaceScheduled: replaceScheduled,
    showNow: showNow
  };
})(window);
