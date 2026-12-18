const mongoose = require('mongoose');

// Every document is serialized as { id, ... } without internal fields.
// Must run before any model is defined, so app.js requires it first.
mongoose.set('toJSON', {
  transform: (doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    delete ret.workspace;
    return ret;
  },
});

module.exports = mongoose;
