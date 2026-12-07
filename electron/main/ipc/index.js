const { registerSkillsHandlers } = require('./skills-handlers');
const { registerSystemHandlers } = require('./system-handlers');
const { registerSoulHandlers } = require('./soul-handlers');
const { registerCompanionHandlers } = require('./companion-handlers');

function registerDomainHandlers() {
  registerSystemHandlers();
  registerSkillsHandlers();
  registerSoulHandlers();
  registerCompanionHandlers();
}

module.exports = { registerDomainHandlers };
