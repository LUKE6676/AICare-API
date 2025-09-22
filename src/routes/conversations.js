const express = require('express');
const router = express.Router();
const Conversation = require('../models/Conversation');
const Customer = require('../models/Customer');

// GET /api/conversations?customerId=&status=
router.get('/', async (req, res) => {
  try {
    const { customerId, status } = req.query;
    const filter = {};
    
    if (customerId) {
      filter.customerId = customerId;
    }
    
    if (status) {
      filter.status = status;
    }

    const conversations = await Conversation.find(filter)
      .populate('customerId', 'name email')
      .sort({ updatedAt: -1 });

    res.json({
      success: true,
      data: conversations
    });
  } catch (error) {
    res.status(500).json({
      error: '取得對話列表失敗: ' + error.message
    });
  }
});

// POST /api/conversations
router.post('/', async (req, res) => {
  try {
    const { customerId, channel, priority, tags } = req.body;

    // 基本驗證
    if (!customerId) {
      return res.status(400).json({
        error: 'customerId 為必填欄位'
      });
    }

    if (!channel) {
      return res.status(400).json({
        error: 'channel 為必填欄位'
      });
    }

    // 驗證 customerId 是否存在
    const customer = await Customer.findById(customerId);
    if (!customer) {
      return res.status(400).json({
        error: '客戶不存在'
      });
    }

    const conversation = new Conversation({
      customerId,
      channel,
      priority: priority || 'medium',
      tags: tags || []
    });

    await conversation.save();
    await conversation.populate('customerId', 'name email');

    res.status(201).json({
      success: true,
      data: conversation
    });
  } catch (error) {
    res.status(500).json({
      error: '建立對話失敗: ' + error.message
    });
  }
});

module.exports = router;