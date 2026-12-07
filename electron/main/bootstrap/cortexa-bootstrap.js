const fs = require('fs');
const path = require('path');

function getCortexaBootstrapDir(app) {
  return path.join(app.getPath('documents'), 'Cortexa Data', '.cortexa');
}

function getCortexaMemoryDir(app) {
  return path.join(getCortexaBootstrapDir(app), 'memory');
}

function ensureCortexaDirectories(app) {
  try {
    const notesPath = path.join(app.getPath('documents'), 'Cortexa Data');
    if (!fs.existsSync(notesPath)) {
      fs.mkdirSync(notesPath, { recursive: true });
      console.log('Created Cortexa Data directory:', notesPath);
    }

    const cortexaDir = getCortexaBootstrapDir(app);
    const memoryDir = getCortexaMemoryDir(app);

    if (!fs.existsSync(cortexaDir)) fs.mkdirSync(cortexaDir, { recursive: true });
    if (!fs.existsSync(memoryDir)) fs.mkdirSync(memoryDir, { recursive: true });

    const userMdPath = path.join(cortexaDir, 'USER.md');
    if (!fs.existsSync(userMdPath)) {
      fs.writeFileSync(
        userMdPath,
        '# About You\n\n*Cortexa learns about you over time and updates this file.*\n\n- **Name:** \n- **Preferred Language:** \n- **Timezone:** \n- **Notes:** \n\n## Context\n\n*(Projects, preferences, and things Cortexa has learned about you.)*\n',
        'utf8'
      );
      console.log('[Bootstrap] Created default USER.md');
    }

    const memoryMdPath = path.join(cortexaDir, 'MEMORY.md');
    if (!fs.existsSync(memoryMdPath)) {
      fs.writeFileSync(
        memoryMdPath,
        '# Cortexa Long-Term Memory\n\n*Important facts, decisions, and context that Cortexa remembers across sessions.*\n\n---\n\n*(Cortexa will automatically add memories here as you interact.)*\n',
        'utf8'
      );
      console.log('[Bootstrap] Created default MEMORY.md');
    }

    console.log('[Bootstrap] .cortexa/ directory ready:', cortexaDir);
    return notesPath;
  } catch (error) {
    console.error('Failed to create Cortexa directories:', error);
    return null;
  }
}

module.exports = {
  ensureCortexaDirectories,
  getCortexaBootstrapDir,
  getCortexaMemoryDir,
};
