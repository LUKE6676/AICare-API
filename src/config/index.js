require('dotenv').config();

// 環境變數配置與驗證
const config = {
    // 伺服器設定
    PORT: process.env.PORT || 3000,
    NODE_ENV: process.env.NODE_ENV || 'development',
    
    // MongoDB 設定
    MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/aicare',
    
    // JWT 設定
    JWT_SECRET: process.env.JWT_SECRET || 'your-secret-key-here',
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',
    
    // CORS 設定
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS ? 
        process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim()) : 
        ['http://localhost:3000', 'http://127.0.0.1:3000'],
    
    // Widget 設定
    WIDGET_PUBLIC_KEY: process.env.WIDGET_PUBLIC_KEY || 'your_widget_public_key_here',
    
    // OpenAI 設定
    OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
    OPENAI_MODEL: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
    
    // 其他設定
    MAX_MESSAGE_LENGTH: parseInt(process.env.MAX_MESSAGE_LENGTH) || 2000,
    SESSION_TIMEOUT: parseInt(process.env.SESSION_TIMEOUT) || 86400000, // 24小時
};

// 驗證必要的環境變數
function validateConfig() {
    const requiredVars = [];
    
    if (config.NODE_ENV === 'production') {
        if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'your-secret-key-here') {
            requiredVars.push('JWT_SECRET');
        }
        if (!process.env.WIDGET_PUBLIC_KEY || process.env.WIDGET_PUBLIC_KEY === 'your_widget_public_key_here') {
            requiredVars.push('WIDGET_PUBLIC_KEY');
        }
    }
    
    if (requiredVars.length > 0) {
        console.error('❌ 缺少必要的環境變數:', requiredVars.join(', '));
        console.error('請檢查 .env 檔案或環境變數設定');
        if (config.NODE_ENV === 'production') {
            process.exit(1);
        }
    }
}

// 顯示配置資訊
function displayConfig() {
    console.log('🔧 系統配置:');
    console.log(`   環境: ${config.NODE_ENV}`);
    console.log(`   埠號: ${config.PORT}`);
    console.log(`   MongoDB: ${config.MONGODB_URI.replace(/\/\/.*@/, '//***:***@')}`);
    console.log(`   允許來源: ${config.ALLOWED_ORIGINS.join(', ')}`);
    console.log(`   JWT 過期時間: ${config.JWT_EXPIRES_IN}`);
    console.log(`   OpenAI 模型: ${config.OPENAI_MODEL}`);
}

// 初始化配置
validateConfig();

module.exports = {
    ...config,
    validateConfig,
    displayConfig
};