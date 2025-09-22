/**
 * AICare 認證路由
 * 版本: 1.0.0
 * 功能: 提供管理員登入認證 API
 */

const express = require('express');
const router = express.Router();
const { handleLogin } = require('../middleware/auth');

/**
 * POST /auth/login
 * 管理員登入
 * 
 * @body {string} username - 使用者名稱
 * @body {string} password - 密碼
 * @returns {Object} 登入結果和 JWT Token
 */
router.post('/login', handleLogin);

/**
 * POST /auth/logout
 * 管理員登出 (前端處理，清除 sessionStorage)
 */
router.post('/logout', (req, res) => {
    res.json({
        success: true,
        message: '登出成功'
    });
});

/**
 * GET /auth/verify
 * 驗證當前 JWT Token 是否有效
 */
router.get('/verify', (req, res) => {
    const authHeader = req.headers.authorization;
    
    if (!authHeader) {
        return res.status(401).json({
            success: false,
            message: '未提供認證標頭',
            error: 'MISSING_AUTH_HEADER'
        });
    }

    const jwt = require('jsonwebtoken');
    const JWT_SECRET = process.env.JWT_SECRET || 'aicare-jwt-secret-key-2024';
    
    try {
        const parts = authHeader.split(' ');
        if (parts.length !== 2 || parts[0] !== 'Bearer') {
            return res.status(401).json({
                success: false,
                message: '認證標頭格式錯誤',
                error: 'INVALID_AUTH_FORMAT'
            });
        }

        const token = parts[1];
        const decoded = jwt.verify(token, JWT_SECRET);

        res.json({
            success: true,
            message: 'Token 有效',
            data: {
                user: {
                    username: decoded.username,
                    role: decoded.role
                },
                loginTime: decoded.loginTime
            }
        });

    } catch (error) {
        let errorMessage = 'Token 無效';
        let errorCode = 'INVALID_TOKEN';

        if (error.name === 'TokenExpiredError') {
            errorMessage = 'Token 已過期';
            errorCode = 'TOKEN_EXPIRED';
        } else if (error.name === 'JsonWebTokenError') {
            errorMessage = 'Token 格式錯誤';
            errorCode = 'TOKEN_MALFORMED';
        }

        res.status(403).json({
            success: false,
            message: errorMessage,
            error: errorCode
        });
    }
});

module.exports = router;