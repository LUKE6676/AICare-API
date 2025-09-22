const express = require('express');
const router = express.Router();

// 測試路由 - 不需要資料庫連線
router.get('/ping', (req, res) => {
  res.json({ 
    message: 'pong',
    timestamp: new Date().toISOString(),
    status: 'API is working'
  });
});

// 測試 POST 路由
router.post('/echo', (req, res) => {
  res.json({
    message: 'Echo test successful',
    received: req.body,
    timestamp: new Date().toISOString()
  });
});

// 測試路由參數
router.get('/param/:id', (req, res) => {
  res.json({
    message: 'Parameter test successful',
    paramId: req.params.id,
    timestamp: new Date().toISOString()
  });
});

// 測試查詢參數
router.get('/query', (req, res) => {
  res.json({
    message: 'Query parameter test successful',
    queryParams: req.query,
    timestamp: new Date().toISOString()
  });
});

module.exports = router;