const mongoose = require('mongoose');

const submissionSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    form: { type: String, trim: true, uppercase: true, maxlength: 40, default: 'CONTACT' },
    sender: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    locale: { type: String, trim: true, maxlength: 20, default: '' },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, required: true, maxlength: 5000 },
    unread: { type: Boolean, default: true },
    archived: { type: Boolean, default: false },
    replies: [{ text: { type: String, maxlength: 5000 }, by: String, at: { type: Date, default: Date.now }, _id: false }],
  },
  { timestamps: true }
);

submissionSchema.index({ workspace: 1, createdAt: -1 });

module.exports = mongoose.model('Submission', submissionSchema);
