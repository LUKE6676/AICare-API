const express = require('express');
const router = express.Router();
const Ticket = require('../models/Ticket');

// POST /api/tickets
router.post('/', async (req, res) => {
  try {
    const { email, subject, content } = req.body;

    // 基本驗證
    if (!email) {
      return res.status(400).json({
        error: 'email 為必填欄位'
      });
    }

    if (!subject) {
      return res.status(400).json({
        error: 'subject 為必填欄位'
      });
    }

    if (!content) {
      return res.status(400).json({
        error: 'content 為必填欄位'
      });
    }

    // 驗證 email 格式
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        error: 'email 格式不正確'
      });
    }

    const ticket = new Ticket({
      email,
      subject,
      content
    });

    await ticket.save();

    res.status(201).json({
      success: true,
      data: ticket
    });
  } catch (error) {
    res.status(500).json({
      error: '建立工單失敗: ' + error.message
    });
  }
});

// GET /api/tickets?email=&ticketId=
router.get('/', async (req, res) => {
  try {
    const { email, ticketId } = req.query;
    const filter = {};

    if (email) {
      filter.email = email;
    }

    if (ticketId) {
      filter._id = ticketId;
    }

    // 如果沒有提供任何查詢參數，返回錯誤
    if (!email && !ticketId) {
      return res.status(400).json({
        error: '請提供 email 或 ticketId 查詢參數'
      });
    }

    const tickets = await Ticket.find(filter)
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: tickets
    });
  } catch (error) {
    res.status(500).json({
      error: '取得工單列表失敗: ' + error.message
    });
  }
});

module.exports = router;