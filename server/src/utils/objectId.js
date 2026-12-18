const mongoose = require('mongoose');
const AppError = require('./AppError');

// Throws 404 for malformed ids so a bad id never reaches Mongoose as a CastError.
module.exports = (id, label = 'Resource') => {
  if (!mongoose.isValidObjectId(id)) throw new AppError(404, `${label} not found`);
  return id;
};
