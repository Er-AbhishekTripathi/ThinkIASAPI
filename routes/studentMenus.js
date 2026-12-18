const router = require('express').Router();
const { auth, adminAuth } = require('../middleware/auth');
const studentMenuService = require('../services/studentMenuService');

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

router.use(auth, adminAuth);

router.get('/', handle(async (_req, res) => {
  res.json({ success: true, data: await studentMenuService.listMenus() });
}));

router.post('/', handle(async (req, res) => {
  res.status(201).json({ success: true, data: await studentMenuService.createMenu(req.body) });
}));

router.put('/reorder', handle(async (req, res) => {
  res.json({ success: true, data: await studentMenuService.reorderMenus(req.body.items) });
}));

router.put('/:id', handle(async (req, res) => {
  const data = await studentMenuService.updateMenu(req.params.id, req.body);
  if (!data) return res.status(404).json({ success: false, message: 'Menu not found.' });
  res.json({ success: true, data });
}));

router.delete('/:id', handle(async (req, res) => {
  const data = await studentMenuService.deleteMenu(req.params.id);
  if (!data) return res.status(404).json({ success: false, message: 'Menu not found.' });
  res.json({ success: true, ...data });
}));

router.post('/reset', handle(async (_req, res) => {
  res.json({ success: true, data: await studentMenuService.resetMenus() });
}));

module.exports = router;
