const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BROWSERS_DIR = path.join(__dirname, '..', 'browsers');

if (!fs.existsSync(BROWSERS_DIR)) {
    fs.mkdirSync(BROWSERS_DIR);
}

console.log('📦 Downloading Playwright Chromium binary to:', BROWSERS_DIR);

try {
    // Set custom installation path for Playwright
    process.env.PLAYWRIGHT_BROWSERS_PATH = BROWSERS_DIR;

    // Install only Chromium
    execSync('npx playwright install chromium', { stdio: 'inherit' });

    console.log('✅ Browser downloaded successfully!');
    console.log('📁 Location:', BROWSERS_DIR);
} catch (error) {
    console.error('❌ Failed to download browser:', error.message);
    process.exit(1);
}
