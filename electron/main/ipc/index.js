const { registerSkillsHandlers } = require('./skills-handlers');
const { registerSystemHandlers } = require('./system-handlers');

function registerDomainHandlers() {
  registerSystemHandlers();
  registerSkillsHandlers();
}

module.exports = { registerDomainHandlers };
