const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['Admin', 'Editor', 'Developer'], default: 'Editor' },
    title: { type: String, trim: true, maxlength: 80, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
