const express = require('express');
const mongoose = require('mongoose');

// 載入配置
const config = require('./config');

// 引入中介軟體
const corsMiddleware = require('./middleware/cors');

const app = express();

// 顯示配置資訊
config.displayConfig();

// 連接 MongoDB
mongoose.connect(config.MONGODB_URI)
  .then(() => {
    console.log('✅ MongoDB 連線成功');
  })
  .catch((error) => {
    console.error('❌ MongoDB 連線失敗:', error.message);
    if (config.NODE_ENV === 'production') {
      process.exit(1);
    } else {
      console.log('⚠️  開發模式：繼續運行但部分功能可能無法使用');
    }
  });

// 中介軟體
app.use(corsMiddleware);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 健康檢查路由
app.get('/health', (req, res) => {
  res.json({ ok: true });
});

// 路由
const routes = require('./routes');
app.use('/api', routes);

// 引入各個路由模組
const conversationsRouter = require('./routes/conversations');
const messagesRouter = require('./routes/messages');
const ticketsRouter = require('./routes/tickets');
const articlesRouter = require('./routes/articles');
const settingsRouter = require('./routes/settings');
const testRouter = require('./routes/test');
const aiRouter = require('./routes/ai');

// 註冊路由
app.use('/api/conversations', conversationsRouter);
app.use('/api/conversations', messagesRouter);
app.use('/api/tickets', ticketsRouter);
app.use('/api/articles', articlesRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/test', testRouter);
app.use('/api/ai', aiRouter);

// 404 處理
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// 錯誤處理中介軟體
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

app.listen(config.PORT, () => {
  console.log(`🚀 伺服器運行於 http://localhost:${config.PORT}`);
  console.log(`📝 管理介面: http://localhost:${config.PORT}/admin.html`);
});

module.exports = app;