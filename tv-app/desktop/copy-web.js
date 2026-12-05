const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'web');
const dest = path.join(__dirname, 'app');
fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });
fs.mkdirSync(path.join(__dirname, 'build'), { recursive: true });
fs.copyFileSync(path.join(src, 'icons', 'icon-512.png'), path.join(__dirname, 'build', 'icon.png'));
console.log('Copied web app to', dest);
