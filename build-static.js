const fs = require('node:fs');
const path = require('node:path');

const ipad = process.argv.includes('--ipad');
const output = ipad ? 'mobile-dist' : 'public';
fs.mkdirSync(output, { recursive: true });
for (const asset of ['style.css', 'drummer.js', 'app.js', 'account.js', 'sampler.js', 'signin.css', 'signin.js', 'samples']) {
  fs.cpSync(asset, path.join(output, asset), { recursive: true });
}
if (ipad) {
  const html = fs.readFileSync('index.html', 'utf8');
  const entry = '<script src="/account.js"></script>';
  if (!html.includes(entry)) throw new Error('Mobile workspace entry point missing');
  fs.writeFileSync(path.join(output, 'index.html'), html.replace(entry,
    '<script src="/offline.js"></script><script src="/app.js"></script><script src="/sampler.js"></script>'));
  fs.copyFileSync('mobile/offline.js', path.join(output, 'offline.js'));
}
