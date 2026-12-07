const fs = require('fs');
const path = require('path');

const MARKER_FILENAME = 'migrated.json';

function copyDirSafe(srcDir, dstDir, stats = { copiedFiles: 0, skippedLockedFiles: [] }) {
  if (!fs.existsSync(srcDir)) return stats;
  fs.mkdirSync(dstDir, { recursive: true });

  let entries = [];
  try {
    entries = fs.readdirSync(srcDir, { withFileTypes: true });
  } catch (err) {
    console.warn(`[Migration] Could not read directory ${srcDir}:`, err.message);
    stats.skippedLockedFiles.push({ path: srcDir, error: err.message });
    return stats;
  }

  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);

    if (entry.isDirectory()) {
      copyDirSafe(srcPath, dstPath, stats);
    } else if (entry.isFile()) {
      try {
        if (!fs.existsSync(dstPath)) {
          fs.copyFileSync(srcPath, dstPath);
          stats.copiedFiles += 1;
        }
      } catch (err) {
        console.warn(`[Migration] Skipped locked/unreadable file ${srcPath}:`, err.message);
        stats.skippedLockedFiles.push({ path: srcPath, error: err.message });
      }
    }
  }

  return stats;
}

function isDirEmptyOrMissing(dirPath) {
  if (!fs.existsSync(dirPath)) return true;
  try {
    return fs.readdirSync(dirPath).length === 0;
  } catch {
    return false;
  }
}

function migrateLegacyData(app) {
  const newUserData = app.getPath('userData');
  const appDataRoot = path.dirname(newUserData);
  const markerPath = path.join(newUserData, MARKER_FILENAME);
  const documentsDir = app.getPath('documents');

  const summary = {
    version: 1,
    migratedAt: new Date().toISOString(),
    userDataMigrated: false,
    userDataSource: null,
    userDataTarget: newUserData,
    copiedFiles: 0,
    skippedLockedFiles: [],
    dataDirMigrated: false,
    dotDirMigrated: false,
    vaultMigrated: false,
    notesMigrated: false,
    whatsappSessionMigrated: false,
  };

  // 1. Migrate userData (stonic_dsktp or Stonic AI -> Cortexa)
  if (fs.existsSync(markerPath)) {
    console.log('[Migration] Legacy userData already migrated (migrated.json present). Skipping userData copy.');
  } else {
    const legacyCandidates = ['stonic_dsktp', 'Stonic AI', 'stonic'].map((name) =>
      path.join(appDataRoot, name)
    );
    const legacyUserData = legacyCandidates.find(
      (candidate) => candidate !== newUserData && !isDirEmptyOrMissing(candidate)
    );

    if (legacyUserData && isDirEmptyOrMissing(newUserData)) {
      console.log(`[Migration] Copying legacy userData from "${legacyUserData}" to "${newUserData}"...`);
      const stats = copyDirSafe(legacyUserData, newUserData);
      summary.userDataMigrated = true;
      summary.userDataSource = legacyUserData;
      summary.copiedFiles = stats.copiedFiles;
      summary.skippedLockedFiles = stats.skippedLockedFiles;
      console.log(
        `[Migration] userData copy complete: ${stats.copiedFiles} files copied, ${stats.skippedLockedFiles.length} skipped.`
      );
    } else {
      fs.mkdirSync(newUserData, { recursive: true });
      console.log('[Migration] No legacy userData migration needed.');
    }
  }

  // 2. Migrate WhatsApp LocalAuth session folder if old session exists and new does not
  const wwebAuthDir = path.join(newUserData, '.wwebjs_auth');
  const oldWaSession = path.join(wwebAuthDir, 'session-stonic-desktop-client');
  const newWaSession = path.join(wwebAuthDir, 'session-cortexa-desktop-client');
  if (fs.existsSync(oldWaSession) && !fs.existsSync(newWaSession)) {
    console.log('[Migration] Copying WhatsApp session-stonic-desktop-client -> session-cortexa-desktop-client...');
    copyDirSafe(oldWaSession, newWaSession);
    summary.whatsappSessionMigrated = true;
  }

  // 3. Migrate Documents/Stonic Data -> Documents/Cortexa Data (and .stonic -> .cortexa)
  const oldDataDir = path.join(documentsDir, 'Stonic Data');
  const newDataDir = path.join(documentsDir, 'Cortexa Data');
  if (!isDirEmptyOrMissing(oldDataDir) && isDirEmptyOrMissing(newDataDir)) {
    console.log(`[Migration] Copying "${oldDataDir}" -> "${newDataDir}"...`);
    copyDirSafe(oldDataDir, newDataDir);
    summary.dataDirMigrated = true;
  }

  const oldDotDir = path.join(newDataDir, '.stonic');
  const newDotDir = path.join(newDataDir, '.cortexa');
  if (!isDirEmptyOrMissing(oldDotDir) && isDirEmptyOrMissing(newDotDir)) {
    console.log(`[Migration] Copying "${oldDotDir}" -> "${newDotDir}"...`);
    copyDirSafe(oldDotDir, newDotDir);
    summary.dotDirMigrated = true;
  }

  // 4. Migrate Documents/Stonic_Vault -> Documents/Cortexa_Vault
  const oldVaultDir = path.join(documentsDir, 'Stonic_Vault');
  const newVaultDir = path.join(documentsDir, 'Cortexa_Vault');
  if (!isDirEmptyOrMissing(oldVaultDir) && isDirEmptyOrMissing(newVaultDir)) {
    console.log(`[Migration] Copying "${oldVaultDir}" -> "${newVaultDir}"...`);
    copyDirSafe(oldVaultDir, newVaultDir);
    summary.vaultMigrated = true;
  }

  // 5. Migrate Documents/Stonic_Notes -> Documents/Cortexa_Notes
  const oldNotesDir = path.join(documentsDir, 'Stonic_Notes');
  const newNotesDir = path.join(documentsDir, 'Cortexa_Notes');
  if (!isDirEmptyOrMissing(oldNotesDir) && isDirEmptyOrMissing(newNotesDir)) {
    console.log(`[Migration] Copying "${oldNotesDir}" -> "${newNotesDir}"...`);
    copyDirSafe(oldNotesDir, newNotesDir);
    summary.notesMigrated = true;
  }

  // Write marker once if not already present
  if (!fs.existsSync(markerPath)) {
    try {
      fs.mkdirSync(newUserData, { recursive: true });
      fs.writeFileSync(markerPath, JSON.stringify(summary, null, 2), 'utf8');
      console.log(`[Migration] Wrote migration marker at ${markerPath}`);
    } catch (err) {
      console.warn('[Migration] Failed to write migration marker:', err.message);
    }
  }

  return summary;
}

module.exports = { migrateLegacyData };
