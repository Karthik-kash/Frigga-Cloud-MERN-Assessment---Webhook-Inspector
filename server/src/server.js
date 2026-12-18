const env = require('./config/env');
const mongoose = require('mongoose');
const app = require('./app');

(async () => {
  try {
    if (!env.mongoUri) throw new Error('MONGODB_URI is not set');
    await mongoose.connect(env.mongoUri);
    app.listen(env.port, () => console.log(`Northwind Studio running on http://localhost:${env.port}`));
  } catch (err) {
    console.error('Failed to start:', err.message);
    process.exit(1);
  }
})();
