const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true
  },
  phone: {
    type: String,
    trim: true
  },
  region: {
    type: String,
    trim: true
  },
  level: {
    type: String,
    enum: ['bronze', 'silver', 'gold', 'platinum'],
    default: 'bronze'
  },
  interactions30d: {
    type: Number,
    default: 0
  },
  csatAvg: {
    type: Number,
    min: 1,
    max: 5,
    default: null
  }
});

module.exports = mongoose.model('Customer', customerSchema);