// Public pages: project list/search and project details.
const express = require('express');
const projects = require('../repos/projects');
const { parseSearch, isIsoDate } = require('../validation/rules');

const router = express.Router();

// Non-numeric ids (e.g. /projects/new) fall through to the next matching route.
router.param('pid', (req, res, next, value) => (/^\d+$/.test(value) ? next() : next('route')));

router.get('/', async (req, res) => {
  const filters = parseSearch(req.query);
  const result = await projects.search(filters, isIsoDate);
  res.render('projects/list', { title: 'All projects', filters, result });
});

router.get('/projects/:pid', async (req, res) => {
  const project = await projects.findWithOwner(Number(req.params.pid));
  if (!project) return res.status(404).render('error', { title: 'Not found', status: 404, message: 'Project not found.' });
  const isOwner = Boolean(req.session.uid) && req.session.uid === project.uid;
  return res.render('projects/detail', { title: project.title, project, isOwner });
});

module.exports = router;
