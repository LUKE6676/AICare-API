const express = require('express');
const router = express.Router();
const Setting = require('../models/Setting');

// GET /api/settings
router.get('/', async (req, res) => {
  try {
    let settings = await Setting.findById('global');
    
    // 如果設定不存在，建立預設設定
    if (!settings) {
      settings = new Setting({
        _id: 'global',
        brandTone: 'friendly',
        replyLength: 'medium',
        businessHours: [
          { day: 'monday', start: '09:00', end: '18:00', enabled: true },
          { day: 'tuesday', start: '09:00', end: '18:00', enabled: true },
          { day: 'wednesday', start: '09:00', end: '18:00', enabled: true },
          { day: 'thursday', start: '09:00', end: '18:00', enabled: true },
          { day: 'friday', start: '09:00', end: '18:00', enabled: true },
          { day: 'saturday', start: '09:00', end: '17:00', enabled: false },
          { day: 'sunday', start: '09:00', end: '17:00', enabled: false }
        ],
        offlineGreeting: '感謝您的聯繫，我們會盡快回覆您。',
        timeoutReply: '抱歉讓您久等了，請問還有什麼可以協助您的嗎？'
      });
      await settings.save();
    }

    res.json({
      success: true,
      data: settings
    });
  } catch (error) {
    res.status(500).json({
      error: '取得設定失敗: ' + error.message
    });
  }
});

// PUT /api/settings
router.put('/', async (req, res) => {
  try {
    const { brandTone, replyLength, businessHours, offlineGreeting, timeoutReply } = req.body;

    // 驗證 replyLength 值
    if (replyLength && !['short', 'medium', 'long'].includes(replyLength)) {
      return res.status(400).json({
        error: 'replyLength 必須是 short, medium 或 long'
      });
    }

    // 驗證 businessHours 格式
    if (businessHours) {
      const validDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
      for (const hour of businessHours) {
        if (!validDays.includes(hour.day)) {
          return res.status(400).json({
            error: '營業時間的 day 欄位必須是有效的星期名稱'
          });
        }
      }
    }

    let settings = await Setting.findById('global');
    
    // 如果設定不存在，建立新的
    if (!settings) {
      settings = new Setting({ _id: 'global' });
    }

    // 更新欄位
    if (brandTone) settings.brandTone = brandTone;
    if (replyLength) settings.replyLength = replyLength;
    if (businessHours) settings.businessHours = businessHours;
    if (offlineGreeting) settings.offlineGreeting = offlineGreeting;
    if (timeoutReply) settings.timeoutReply = timeoutReply;

    await settings.save();

    res.json({
      success: true,
      data: settings
    });
  } catch (error) {
    res.status(500).json({
      error: '更新設定失敗: ' + error.message
    });
  }
});

module.exports = router;