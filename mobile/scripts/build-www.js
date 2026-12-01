/* فایل‌های وب مرغینو را از ریشه‌ی مخزن در پوشه‌ی www کپی می‌کند تا داخل APK قرار بگیرند.
 * سرویس‌ورکر و فایل‌های سرور کپی نمی‌شوند؛ اپ اندروید به آن‌ها نیازی ندارد. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.resolve(__dirname, '..', 'www');
const ITEMS = ['index.html', 'manifest.webmanifest', 'css', 'js', 'icons'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const item of ITEMS) {
  fs.cpSync(path.join(ROOT, item), path.join(OUT, item), { recursive: true });
}
console.log('www ready:', ITEMS.join(', '));
