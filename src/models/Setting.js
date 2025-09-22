const mongoose = require('mongoose');

const settingSchema = new mongoose.Schema({
  _id: {
    type: String,
    default: 'global'
  },
  brandTone: {
    type: String,
    trim: true,
    default: 'friendly'
  },
  replyLength: {
    type: String,
    enum: ['short', 'medium', 'long'],
    default: 'medium'
  },
  businessHours: [{
    day: {
      type: String,
      enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    },
    start: String,
    end: String,
    enabled: {
      type: Boolean,
      default: true
    }
  }],
  offlineGreeting: {
    type: String,
    trim: true,
    default: '感謝您的聯繫，我們會盡快回覆您。'
  },
  timeoutReply: {
    type: String,
    trim: true,
    default: '抱歉讓您久等了，請問還有什麼可以協助您的嗎？'
  }
});

module.exports = mongoose.model('Setting', settingSchema);