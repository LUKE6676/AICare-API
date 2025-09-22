const express = require('express');
const router = express.Router();
const aiService = require('../services/aiService');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');

/**
 * POST /api/ai/reply
 * 生成 AI 回覆
 * Request: { conversationId, userMessage }
 * Response: { reply, confidence, sensitiveFlags }
 */
router.post('/reply', async (req, res) => {
  try {
    const { conversationId, userMessage } = req.body;

    // 驗證必要欄位
    if (!conversationId) {
      return res.status(400).json({
        error: '缺少必要欄位：conversationId'
      });
    }

    if (!userMessage || typeof userMessage !== 'string' || userMessage.trim().length === 0) {
      return res.status(400).json({
        error: '缺少必要欄位：userMessage，且不能為空'
      });
    }

    // 驗證訊息長度
    if (userMessage.length > 2000) {
      return res.status(400).json({
        error: '使用者訊息過長，最多 2000 字元'
      });
    }

    // 檢查對話是否存在（如果 MongoDB 連接正常）
    try {
      const conversation = await Conversation.findById(conversationId);
      if (!conversation) {
        return res.status(404).json({
          error: '找不到指定的對話'
        });
      }
    } catch (dbError) {
      console.warn('MongoDB 連接失敗，跳過對話驗證:', dbError.message);
      // 如果 MongoDB 連接失敗，仍然允許 AI 回覆功能運作
    }

    // 檢查 OpenAI API 金鑰是否設定
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({
        error: 'OpenAI API 金鑰未設定，AI 服務暫時無法使用',
        code: 'OPENAI_API_KEY_MISSING'
      });
    }

    // 檢查 AI 服務是否可用
    if (!aiService.isConfigured) {
      return res.status(503).json({
        error: 'AI 服務未正確設定，請聯繫系統管理員',
        code: 'AI_SERVICE_NOT_CONFIGURED'
      });
    }

    // 儲存使用者訊息（如果 MongoDB 連接正常）
    try {
      const userMessageDoc = new Message({
        conversationId,
        role: 'user',
        content: userMessage.trim()
      });
      await userMessageDoc.save();
    } catch (dbError) {
      console.warn('無法儲存使用者訊息到資料庫:', dbError.message);
    }

    // 生成 AI 回覆
    const aiResponse = await aiService.generateReply(conversationId, userMessage.trim());

    // 儲存 AI 回覆（如果 MongoDB 連接正常）
    let messageId = null;
    try {
      const aiMessageDoc = new Message({
        conversationId,
        role: 'assistant',
        content: aiResponse.reply,
        metadata: {
          confidence: aiResponse.confidence,
          sensitiveFlags: aiResponse.sensitiveFlags
        }
      });
      await aiMessageDoc.save();
      messageId = aiMessageDoc._id;

      // 更新對話的最後更新時間
      await Conversation.findByIdAndUpdate(conversationId, {
        updatedAt: new Date()
      });
    } catch (dbError) {
      console.warn('無法儲存 AI 回覆到資料庫:', dbError.message);
    }

    // 回傳結果
    res.json({
      reply: aiResponse.reply,
      confidence: aiResponse.confidence,
      sensitiveFlags: aiResponse.sensitiveFlags,
      messageId: messageId
    });

  } catch (error) {
    console.error('AI 回覆生成失敗:', error);
    
    // 根據錯誤類型回傳適當的錯誤訊息
    if (error.message.includes('OPENAI_API_KEY')) {
      return res.status(500).json({
        error: 'AI 服務設定錯誤'
      });
    }
    
    if (error.message.includes('rate limit') || error.message.includes('quota')) {
      return res.status(429).json({
        error: 'AI 服務使用量超過限制，請稍後再試'
      });
    }
    
    if (error.message.includes('network') || error.message.includes('timeout')) {
      return res.status(503).json({
        error: 'AI 服務暫時無法使用，請稍後再試'
      });
    }

    res.status(500).json({
      error: 'AI 回覆生成失敗，請稍後再試'
    });
  }
});

/**
 * POST /api/ai/stream
 * 生成 AI 回覆 (Server-Sent Events)
 * Request: { conversationId, userMessage }
 * Response: SSE stream with event: "delta" data: "<文字片段>" and event: "done"
 */
router.post('/stream', async (req, res) => {
  try {
    const { conversationId, userMessage } = req.body;

    // 驗證必要欄位
    if (!conversationId) {
      return res.status(400).json({
        error: '缺少必要欄位：conversationId'
      });
    }

    if (!userMessage || typeof userMessage !== 'string' || userMessage.trim().length === 0) {
      return res.status(400).json({
        error: '缺少必要欄位：userMessage，且不能為空'
      });
    }

    // 驗證訊息長度
    if (userMessage.length > 2000) {
      return res.status(400).json({
        error: '使用者訊息過長，最多 2000 字元'
      });
    }

    // 檢查對話是否存在（如果 MongoDB 連接正常）
    try {
      const conversation = await Conversation.findById(conversationId);
      if (!conversation) {
        return res.status(404).json({
          error: '找不到指定的對話'
        });
      }
    } catch (dbError) {
      console.warn('MongoDB 連接失敗，跳過對話驗證:', dbError.message);
    }

    // 檢查 OpenAI API 金鑰是否設定
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({
        error: 'OpenAI API 金鑰未設定，AI 服務暫時無法使用',
        code: 'OPENAI_API_KEY_MISSING'
      });
    }

    // 檢查 AI 服務是否可用
    if (!aiService.isConfigured) {
      return res.status(503).json({
        error: 'AI 服務未正確設定，請聯繫系統管理員',
        code: 'AI_SERVICE_NOT_CONFIGURED'
      });
    }

    // 設定 SSE headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control'
    });

    // 生成 AI 回覆
    const aiReply = await aiService.generateReply(userMessage, conversationId);
    
    // 模擬串流回應 - 將回覆分成小片段
    const chunks = aiReply.reply.match(/.{1,10}/g) || [aiReply.reply];
    
    // 逐步發送文字片段
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      
      // 發送 delta 事件
      res.write(`event: delta\n`);
      res.write(`data: ${JSON.stringify({ content: chunk, index: i })}\n\n`);
      
      // 模擬打字延遲
      await new Promise(resolve => setTimeout(resolve, 50 + Math.random() * 100));
    }

    // 發送完成事件
    res.write(`event: done\n`);
    res.write(`data: ${JSON.stringify({ 
      fullReply: aiReply.reply,
      confidence: aiReply.confidence,
      sensitiveFlags: aiReply.sensitiveFlags 
    })}\n\n`);

    res.end();

  } catch (error) {
    console.error('AI 串流回覆錯誤:', error);
    
    // 如果還沒開始串流，回傳 JSON 錯誤
    if (!res.headersSent) {
      return res.status(500).json({
        error: 'AI 服務暫時無法使用，請稍後再試'
      });
    }
    
    // 如果已經開始串流，發送錯誤事件
    res.write(`event: error\n`);
    res.write(`data: ${JSON.stringify({ error: 'AI 服務發生錯誤' })}\n\n`);
    res.end();
  }
});

/**
 * GET /api/ai/status
 * 檢查 AI 服務狀態
 */
router.get('/status', (req, res) => {
  const hasApiKey = !!process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  
  res.json({
    available: hasApiKey,
    model: hasApiKey ? model : null,
    message: hasApiKey ? 'AI 服務可用' : 'AI 服務未設定 API Key'
  });
});

/**
 * POST /api/ai/test
 * 測試 AI 服務連線
 */
router.post('/test', async (req, res) => {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({
        error: 'OpenAI API 金鑰未設定，AI 服務暫時無法使用',
        code: 'OPENAI_API_KEY_MISSING'
      });
    }

    // 簡單的測試請求
    const testResponse = await aiService.generateReply('test', '你好');
    
    res.json({
      success: true,
      message: 'AI 服務連線正常',
      testReply: testResponse.reply,
      confidence: testResponse.confidence
    });

  } catch (error) {
    console.error('AI 服務測試失敗:', error);
    res.status(500).json({
      success: false,
      error: 'AI 服務連線失敗: ' + error.message
    });
  }
});

module.exports = router;