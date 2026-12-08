// Client-side behaviour: instant form validation and delete confirmation.
// The server re-validates everything (src/validation/rules.js); this is only for fast feedback.
(function () {
  'use strict';

  var PHASES = ['design', 'development', 'testing', 'deployment', 'complete'];
  var isDate = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T00:00:00Z').getTime()); };

  // One validator per form (data-validate="..."). Each returns { fieldName: message }.
  var validators = {
    register: function (v) {
      var e = {};
      if (!/^[A-Za-z0-9_]{3,30}$/.test(v.username)) e.username = 'Username must be 3-30 characters: letters, numbers or underscore.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) e.email = 'Enter a valid email address.';
      if (v.password.length < 8 || v.password.length > 72 || !/[A-Za-z]/.test(v.password) || !/\d/.test(v.password)) e.password = 'Password must be 8-72 characters and include a letter and a number.';
      if (v.password !== v.confirmPassword) e.confirmPassword = 'Passwords do not match.';
      return e;
    },
    login: function (v) {
      var e = {};
      if (!v.username) e.username = 'Enter your username.';
      if (!v.password) e.password = 'Enter your password.';
      return e;
    },
    project: function (v) {
      var e = {};
      if (v.title.length < 3 || v.title.length > 100) e.title = 'Title must be 3-100 characters.';
      if (!isDate(v.start_date)) e.start_date = 'Enter a valid start date.';
      if (!isDate(v.end_date)) e.end_date = 'Enter a valid end date.';
      if (!e.start_date && !e.end_date && v.end_date < v.start_date) e.end_date = 'End date cannot be before the start date.';
      if (v.short_description.length < 10 || v.short_description.length > 500) e.short_description = 'Description must be 10-500 characters.';
      if (PHASES.indexOf(v.phase) === -1) e.phase = 'Choose a valid phase.';
      return e;
    },
    search: function (v) {
      var e = {};
      if (v.from && v.to && v.to < v.from) e.to = 'The end of the range cannot be before the start.';
      return e;
    }
  };

  function readValues(form) {
    var v = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.name) v[el.name] = el.type === 'password' ? el.value : el.value.trim();
    });
    return v;
  }

  function showErrors(form, errors) {
    Array.prototype.forEach.call(form.querySelectorAll('[data-error-for]'), function (p) {
      var name = p.getAttribute('data-error-for');
      p.textContent = errors[name] || '';
      var field = p.closest('.field');
      if (field) field.classList.toggle('invalid', Boolean(errors[name]));
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('form[data-validate]'), function (form) {
    var validate = validators[form.getAttribute('data-validate')];
    if (!validate) return;
    form.addEventListener('submit', function (event) {
      var errors = validate(readValues(form));
      showErrors(form, errors);
      if (Object.keys(errors).length) {
        event.preventDefault();
        var first = form.querySelector('.invalid input, .invalid select, .invalid textarea');
        if (first) first.focus();
      }
    });
  });

  // Destructive actions ask first.
  Array.prototype.forEach.call(document.querySelectorAll('form[data-confirm]'), function (form) {
    form.addEventListener('submit', function (event) {
      if (!window.confirm(form.getAttribute('data-confirm'))) event.preventDefault();
    });
  });
})();
