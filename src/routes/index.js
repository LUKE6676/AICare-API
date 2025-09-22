const express = require('express');
const router = express.Router();
const { verifyEither, requireJWT } = require('../middleware/auth');

// 認證路由 (不需要認證)
router.use('/auth', require('./auth'));

// 預設路由
router.get('/', (req, res) => {
  res.json({ 
    message: 'AICare API',
    version: '1.0.0',
    status: 'running'
  });
});

// 需要雙重認證的路由 (Widget Key 或 JWT)
router.use('/conversations', verifyEither, require('./conversations'));
router.use('/messages', verifyEither, require('./messages'));
router.use('/tickets', verifyEither, require('./tickets'));
router.use('/ai', verifyEither, require('./ai'));

// 僅允許 JWT 認證的路由 (後台專用)
router.use('/articles', requireJWT, require('./articles'));
router.use('/settings', requireJWT, require('./settings'));

// 測試路由 (開發用，可選擇性保護)
router.use('/test', require('./test'));

module.exports = router;