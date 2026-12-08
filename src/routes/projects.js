// Routes for logged-in users managing their own projects.
const express = require('express');
const projects = require('../repos/projects');
const { requireLogin } = require('../middleware/auth');
const { PHASES, validateProject } = require('../validation/rules');

const router = express.Router();

// Non-numeric ids (e.g. /projects/new) fall through to the next matching route.
router.param('pid', (req, res, next, value) => (/^\d+$/.test(value) ? next() : next('route')));
router.use(requireLogin);

const notFound = (res) => res.status(404).render('error', { title: 'Not found', status: 404, message: 'Project not found.' });
const form = (res, status, view, extra) => res.status(status).render(view, { PHASES, ...extra });

router.get('/my-projects', async (req, res) => {
  const rows = await projects.listByOwner(req.session.uid);
  res.render('projects/mine', { title: 'My projects', rows });
});

router.get('/projects/new', (req, res) => {
  form(res, 200, 'projects/form', { title: 'Add project', heading: 'Add a project', action: '/projects', values: { phase: 'design' }, errors: {} });
});

router.post('/projects', async (req, res) => {
  const { values, errors } = validateProject(req.body);
  if (Object.keys(errors).length) {
    return form(res, 400, 'projects/form', { title: 'Add project', heading: 'Add a project', action: '/projects', values, errors });
  }
  const pid = await projects.create(req.session.uid, values);
  req.session.flash = 'Project added.';
  return res.redirect(`/projects/${pid}`);
});

// Ownership is enforced inside the repo (WHERE pid = ? AND uid = ?). Someone else's
// project looks identical to a missing one: 404, so ids cannot be probed.
router.get('/projects/:pid/edit', async (req, res) => {
  const project = await projects.findOwned(Number(req.params.pid), req.session.uid);
  if (!project) return notFound(res);
  return form(res, 200, 'projects/form', { title: 'Edit project', heading: 'Edit project', action: `/projects/${project.pid}`, values: project, errors: {} });
});

router.post('/projects/:pid', async (req, res) => {
  const pid = Number(req.params.pid);
  const { values, errors } = validateProject(req.body);
  if (Object.keys(errors).length) {
    return form(res, 400, 'projects/form', { title: 'Edit project', heading: 'Edit project', action: `/projects/${pid}`, values, errors });
  }
  if (!(await projects.updateOwned(pid, req.session.uid, values))) return notFound(res);
  req.session.flash = 'Project updated.';
  return res.redirect(`/projects/${pid}`);
});

router.post('/projects/:pid/delete', async (req, res) => {
  if (!(await projects.deleteOwned(Number(req.params.pid), req.session.uid))) return notFound(res);
  req.session.flash = 'Project deleted.';
  return res.redirect('/my-projects');
});

module.exports = router;
