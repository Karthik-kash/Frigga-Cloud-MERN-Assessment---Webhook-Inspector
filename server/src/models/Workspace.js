const mongoose = require('mongoose');
module.exports = mongoose.model(
  'Workspace',
  new mongoose.Schema({ name: { type: String, required: true, trim: true, maxlength: 80 }, domain: { type: String, trim: true, maxlength: 120, default: '' } }, { timestamps: true })
);
