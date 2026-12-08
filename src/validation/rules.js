// All input validation lives here. Each validator returns { values, errors }:
// `values` are cleaned (trimmed) inputs, `errors` maps field name -> message.
// The browser script (public/js/validate.js) mirrors these rules for instant feedback,
// but this server-side module is the one that is actually trusted.

const PHASES = ['design', 'development', 'testing', 'deployment', 'complete'];

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const isIsoDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

function validateRegistration(body) {
  const values = {
    username: str(body.username),
    email: str(body.email),
    password: typeof body.password === 'string' ? body.password : '',
    confirmPassword: typeof body.confirmPassword === 'string' ? body.confirmPassword : '',
  };
  const errors = {};
  if (!/^[A-Za-z0-9_]{3,30}$/.test(values.username)) {
    errors.username = 'Username must be 3-30 characters: letters, numbers or underscore.';
  }
  if (values.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (values.password.length < 8 || values.password.length > 72
      || !/[A-Za-z]/.test(values.password) || !/\d/.test(values.password)) {
    errors.password = 'Password must be 8-72 characters and include a letter and a number.';
  }
  if (values.password !== values.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  return { values, errors };
}

function validateLogin(body) {
  const values = { username: str(body.username), password: typeof body.password === 'string' ? body.password : '' };
  const errors = {};
  if (!values.username) errors.username = 'Enter your username.';
  if (!values.password) errors.password = 'Enter your password.';
  return { values, errors };
}

function validateProject(body) {
  const values = {
    title: str(body.title),
    start_date: str(body.start_date),
    end_date: str(body.end_date),
    short_description: str(body.short_description),
    phase: str(body.phase),
  };
  const errors = {};
  if (values.title.length < 3 || values.title.length > 100) errors.title = 'Title must be 3-100 characters.';
  if (!isIsoDate(values.start_date)) errors.start_date = 'Enter a valid start date.';
  if (!isIsoDate(values.end_date)) errors.end_date = 'Enter a valid end date.';
  if (!errors.start_date && !errors.end_date && values.end_date < values.start_date) {
    errors.end_date = 'End date cannot be before the start date.';
  }
  if (values.short_description.length < 10 || values.short_description.length > 500) {
    errors.short_description = 'Description must be 10-500 characters.';
  }
  if (!PHASES.includes(values.phase)) errors.phase = 'Choose a valid phase.';
  return { values, errors };
}

// Search / filter query string. Invalid pieces are dropped rather than erroring,
// so a malformed URL just shows the unfiltered list.
function parseSearch(query) {
  const q = str(query.q).slice(0, 100);
  const from = isIsoDate(str(query.from)) ? str(query.from) : '';
  const to = isIsoDate(str(query.to)) ? str(query.to) : '';
  const phase = PHASES.includes(str(query.phase)) ? str(query.phase) : '';
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  return { q, from, to, phase, page };
}

module.exports = { PHASES, isIsoDate, validateRegistration, validateLogin, validateProject, parseSearch };
