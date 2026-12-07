const fs = require('fs');
const path = require('path');
const { Jimp } = require('jimp');

const ICO_SIZES = [16, 32, 48, 64, 128, 256];
const PNG_SIZES = [16, 32, 48, 64, 128, 192, 256, 512];

function buildIcoBuffer(entries) {
  // ICONDIR header: 6 bytes (reserved=0, type=1, count=N)
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, buffer } of entries) {
    const dir = Buffer.alloc(16);
    dir.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 means 256)
    dir.writeUInt8(size >= 256 ? 0 : size, 1); // height (0 means 256)
    dir.writeUInt8(0, 2); // color count
    dir.writeUInt8(0, 3); // reserved
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bit count
    dir.writeUInt32LE(buffer.length, 8); // bytes in res
    dir.writeUInt32LE(offset, 12); // image offset
    dirEntries.push(dir);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.buffer)]);
}

async function main() {
  const rootDir = path.resolve(__dirname, '..');
  const inputArg = process.argv[2] || path.join(rootDir, 'Neon AI Brainwave Emblem.png');
  const sourcePath = path.isAbsolute(inputArg) ? inputArg : path.resolve(rootDir, inputArg);

  if (!fs.existsSync(sourcePath)) {
    console.error(`Source logo not found: ${sourcePath}`);
    process.exit(1);
  }

  const sourceImage = await Jimp.read(sourcePath);
  const { width, height } = sourceImage.bitmap;
  console.log(`Loaded source logo: ${sourcePath} (${width}x${height})`);

  const buildIconsDir = path.join(rootDir, 'build', 'icons');
  fs.mkdirSync(buildIconsDir, { recursive: true });

  const icoEntries = [];
  const pngBySize = new Map();

  for (const size of PNG_SIZES) {
    const resized = sourceImage.clone().resize({ w: size, h: size });
    const pngBuffer = await resized.getBuffer('image/png');
    pngBySize.set(size, pngBuffer);
    fs.writeFileSync(path.join(buildIconsDir, `icon-${size}x${size}.png`), pngBuffer);
    if (ICO_SIZES.includes(size)) {
      icoEntries.push({ size, buffer: pngBuffer });
    }
  }

  const icoBuffer = buildIcoBuffer(icoEntries);
  fs.writeFileSync(path.join(rootDir, 'build', 'icon.ico'), icoBuffer);
  fs.writeFileSync(path.join(rootDir, 'public', 'favicon.ico'), icoBuffer);

  // App & PWA targets
  fs.writeFileSync(path.join(rootDir, 'public', 'logo.png'), pngBySize.get(512));
  fs.writeFileSync(path.join(rootDir, 'electron', 'pwa', 'logo.png'), pngBySize.get(512));
  fs.writeFileSync(path.join(rootDir, 'electron', 'pwa', 'icon-192.png'), pngBySize.get(192));
  fs.writeFileSync(path.join(rootDir, 'electron', 'pwa', 'icon-512.png'), pngBySize.get(512));

  console.log('Generated:');
  console.log('  - build/icon.ico (multi-res 16..256)');
  console.log('  - public/favicon.ico');
  console.log('  - build/icons/icon-<size>x<size>.png (16..512)');
  console.log('  - public/logo.png (512x512)');
  console.log('  - electron/pwa/logo.png (512x512)');
  console.log('  - electron/pwa/icon-192.png & icon-512.png');
}

main().catch((err) => {
  console.error('Failed to apply logo:', err);
  process.exit(1);
});
