const mongoose = require('mongoose');

// Only the SHA-256 of the token is stored. The full token is shown once at creation.
const apiKeySchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    last4: { type: String, required: true },
    hash: { type: String, required: true, unique: true },
    lastUsedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('ApiKey', apiKeySchema);
