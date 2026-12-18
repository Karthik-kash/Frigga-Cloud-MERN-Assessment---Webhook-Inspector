const mongoose = require('mongoose');

const inviteSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ['Admin', 'Editor', 'Developer'], default: 'Editor' },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } }, // TTL: Mongo deletes it at expiresAt
  },
  { timestamps: true }
);

module.exports = mongoose.model('Invite', inviteSchema);
