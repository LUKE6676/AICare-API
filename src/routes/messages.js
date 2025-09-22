const express = require('express');
const router = express.Router();
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');

// GET /api/conversations/:id/messages
router.get('/:conversationId/messages', async (req, res) => {
  try {
    const { conversationId } = req.params;

    // 驗證對話是否存在
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({
        error: '對話不存在'
      });
    }

    const messages = await Message.find({ conversationId })
      .sort({ createdAt: 1 });

    res.json({
      success: true,
      data: messages
    });
  } catch (error) {
    res.status(500).json({
      error: '取得訊息列表失敗: ' + error.message
    });
  }
});

// POST /api/conversations/:id/messages
router.post('/:conversationId/messages', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { role, content, attachments } = req.body;

    // 基本驗證
    if (!role) {
      return res.status(400).json({
        error: 'role 為必填欄位'
      });
    }

    if (!content) {
      return res.status(400).json({
        error: 'content 為必填欄位'
      });
    }

    // 驗證 role 值
    const validRoles = ['user', 'agent', 'bot', 'system'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        error: 'role 必須是 user, agent, bot 或 system'
      });
    }

    // 驗證對話是否存在
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({
        error: '對話不存在'
      });
    }

    const message = new Message({
      conversationId,
      role,
      content,
      attachments: attachments || []
    });

    await message.save();

    // 更新對話的 updatedAt
    conversation.updatedAt = Date.now();
    await conversation.save();

    res.status(201).json({
      success: true,
      data: message
    });
  } catch (error) {
    res.status(500).json({
      error: '建立訊息失敗: ' + error.message
    });
  }
});

module.exports = router;