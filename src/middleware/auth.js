/**
 * AICare 認證中介層
 * 版本: 1.0.0
 * 功能: 提供 Widget Key 驗證和 JWT 驗證機制
 */

const jwt = require('jsonwebtoken');

// JWT 密鑰 (生產環境應使用環境變數)
const JWT_SECRET = process.env.JWT_SECRET || 'aicare-jwt-secret-key-2024';

// 固定帳密對應表 (生產環境應使用資料庫)
const ADMIN_CREDENTIALS = {
    'admin': 'admin123',
    'manager': 'manager456',
    'support': 'support789'
};

/**
 * 驗證 Widget 公開金鑰中介層
 * 檢查請求 header 中的 'x-aicare-key' 是否等於 WIDGET_PUBLIC_KEY
 */
const verifyWidgetKey = (req, res, next) => {
    try {
        const widgetKey = req.headers['x-aicare-key'];
        const expectedKey = process.env.WIDGET_PUBLIC_KEY;

        // 檢查是否提供金鑰
        if (!widgetKey) {
            return res.status(401).json({
                success: false,
                message: '缺少 Widget 金鑰',
                error: 'MISSING_WIDGET_KEY'
            });
        }

        // 檢查環境變數是否設定
        if (!expectedKey) {
            console.error('WIDGET_PUBLIC_KEY 環境變數未設定');
            return res.status(500).json({
                success: false,
                message: '伺服器設定錯誤',
                error: 'SERVER_CONFIG_ERROR'
            });
        }

        // 驗證金鑰
        if (widgetKey !== expectedKey) {
            return res.status(403).json({
                success: false,
                message: 'Widget 金鑰無效',
                error: 'INVALID_WIDGET_KEY'
            });
        }

        // 驗證通過，繼續處理
        req.authType = 'widget';
        next();

    } catch (error) {
        console.error('Widget 金鑰驗證錯誤:', error);
        return res.status(500).json({
            success: false,
            message: '認證過程發生錯誤',
            error: 'AUTH_PROCESS_ERROR'
        });
    }
};

/**
 * 驗證 JWT Token 中介層
 * 檢查請求 header 中的 Authorization Bearer token
 */
const verifyJWT = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        // 檢查是否提供 Authorization header
        if (!authHeader) {
            return res.status(401).json({
                success: false,
                message: '缺少認證標頭',
                error: 'MISSING_AUTH_HEADER'
            });
        }

        // 檢查格式是否正確 (Bearer <token>)
        const parts = authHeader.split(' ');
        if (parts.length !== 2 || parts[0] !== 'Bearer') {
            return res.status(401).json({
                success: false,
                message: '認證標頭格式錯誤',
                error: 'INVALID_AUTH_FORMAT'
            });
        }

        const token = parts[1];

        // 驗證 JWT token
        jwt.verify(token, JWT_SECRET, (err, decoded) => {
            if (err) {
                let errorMessage = 'JWT Token 無效';
                let errorCode = 'INVALID_JWT_TOKEN';

                if (err.name === 'TokenExpiredError') {
                    errorMessage = 'JWT Token 已過期';
                    errorCode = 'JWT_TOKEN_EXPIRED';
                } else if (err.name === 'JsonWebTokenError') {
                    errorMessage = 'JWT Token 格式錯誤';
                    errorCode = 'JWT_TOKEN_MALFORMED';
                }

                return res.status(403).json({
                    success: false,
                    message: errorMessage,
                    error: errorCode
                });
            }

            // 驗證通過，將用戶資訊加入請求物件
            req.user = decoded;
            req.authType = 'jwt';
            next();
        });

    } catch (error) {
        console.error('JWT 驗證錯誤:', error);
        return res.status(500).json({
            success: false,
            message: '認證過程發生錯誤',
            error: 'AUTH_PROCESS_ERROR'
        });
    }
};

/**
 * 雙重認證中介層
 * 允許使用 Widget Key 或 JWT Token 其中一種方式認證
 */
const verifyEither = (req, res, next) => {
    const widgetKey = req.headers['x-aicare-key'];
    const authHeader = req.headers.authorization;

    // 如果提供了 Widget Key，使用 Widget 認證
    if (widgetKey) {
        return verifyWidgetKey(req, res, next);
    }

    // 如果提供了 Authorization header，使用 JWT 認證
    if (authHeader) {
        return verifyJWT(req, res, next);
    }

    // 兩種認證方式都沒有提供
    return res.status(401).json({
        success: false,
        message: '需要提供認證資訊 (Widget Key 或 JWT Token)',
        error: 'MISSING_AUTHENTICATION'
    });
};

/**
 * 僅允許 JWT 認證的中介層
 * 用於後台專用的 API 路由
 */
const requireJWT = (req, res, next) => {
    return verifyJWT(req, res, next);
};

/**
 * 僅允許 Widget Key 認證的中介層
 * 用於前台專用的 API 路由
 */
const requireWidgetKey = (req, res, next) => {
    return verifyWidgetKey(req, res, next);
};

/**
 * 生成 JWT Token
 * @param {Object} payload - Token 載荷資料
 * @param {string} expiresIn - 過期時間 (預設 24 小時)
 * @returns {string} JWT Token
 */
const generateJWT = (payload, expiresIn = '24h') => {
    return jwt.sign(payload, JWT_SECRET, { expiresIn });
};

/**
 * 驗證管理員帳密
 * @param {string} username - 使用者名稱
 * @param {string} password - 密碼
 * @returns {boolean} 驗證結果
 */
const validateAdminCredentials = (username, password) => {
    return ADMIN_CREDENTIALS[username] === password;
};

/**
 * 登入處理函數
 * @param {Object} req - Express 請求物件
 * @param {Object} res - Express 回應物件
 */
const handleLogin = (req, res) => {
    try {
        const { username, password } = req.body;

        // 檢查必要欄位
        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: '請提供使用者名稱和密碼',
                error: 'MISSING_CREDENTIALS'
            });
        }

        // 驗證帳密
        if (!validateAdminCredentials(username, password)) {
            return res.status(401).json({
                success: false,
                message: '使用者名稱或密碼錯誤',
                error: 'INVALID_CREDENTIALS'
            });
        }

        // 生成 JWT Token
        const token = generateJWT({
            username,
            role: 'admin',
            loginTime: new Date().toISOString()
        });

        // 回傳成功結果
        res.json({
            success: true,
            message: '登入成功',
            data: {
                token,
                user: {
                    username,
                    role: 'admin'
                }
            }
        });

    } catch (error) {
        console.error('登入處理錯誤:', error);
        res.status(500).json({
            success: false,
            message: '登入過程發生錯誤',
            error: 'LOGIN_PROCESS_ERROR'
        });
    }
};

module.exports = {
    verifyWidgetKey,
    verifyJWT,
    verifyEither,
    requireJWT,
    requireWidgetKey,
    generateJWT,
    validateAdminCredentials,
    handleLogin
};