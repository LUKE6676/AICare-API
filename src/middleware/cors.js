const cors = require('cors');
const config = require('../config');

// CORS 設定
const corsOptions = {
  origin: function (origin, callback) {
    // 使用配置中的允許來源清單
    const allowedOrigins = config.ALLOWED_ORIGINS;

    // 允許沒有 origin 的請求（例如 mobile apps 或 Postman）
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      console.warn(`❌ CORS 拒絕來源: ${origin}`);
      console.warn(`✅ 允許的來源: ${allowedOrigins.join(', ')}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Origin',
    'X-Requested-With',
    'Content-Type',
    'Accept',
    'Authorization',
    'Cache-Control',
    'X-Access-Token'
  ]
};

module.exports = cors(corsOptions);