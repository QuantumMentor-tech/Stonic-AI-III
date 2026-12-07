const { registerSkillsHandlers } = require('./skills-handlers');
const { registerSystemHandlers } = require('./system-handlers');
const { registerSoulHandlers } = require('./soul-handlers');

function registerDomainHandlers() {
  registerSystemHandlers();
  registerSkillsHandlers();
  registerSoulHandlers();
}

module.exports = { registerDomainHandlers };
