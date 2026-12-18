const mongoose = require('./config/mongoose'); // must load before any model
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const env = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
if (env.trustProxy) app.set('trust proxy', env.trustProxy);
app.disable('x-powered-by');

// Ensure MongoDB is connected before handling requests.
// Reuses the connection across Vercel function invocations.
let connectionPromise;

app.use(async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      if (!connectionPromise) {
        connectionPromise = mongoose.connect(env.mongoUri, {
          serverSelectionTimeoutMS: 5000,
          maxPoolSize: 10,
        }).catch((error) => {
          connectionPromise = null;
          throw error;
        });
      }

      await connectionPromise;
    }

    next();
  } catch (error) {
    next(error);
  }
});

// No inline scripts exist in the pages, so script-src stays locked to our own files.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ['https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        objectSrc: ["'none'"],
        // Only upgrade to https in production; on http://localhost it breaks some browsers.
        upgradeInsecureRequests: env.nodeEnv === 'production' ? [] : null,
      },
    },
  })
);

app.use(express.json({ limit: '64kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/pages', require('./routes/pages'));
app.use('/api/media', require('./routes/media'));
app.use('/api/submissions', require('./routes/submissions'));
app.use('/api/redirects', require('./routes/redirects'));
app.use('/api/seo', require('./routes/seo'));
app.use('/api/locales', require('./routes/locales'));
app.use('/api/agents', require('./routes/agents'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/public', require('./routes/public'));
app.use('/api', notFound); // unknown /api paths get JSON 404, not the static fallback

const publicDir = path.join(__dirname, '..', '..', 'public');
app.get('/', (req, res) => res.redirect('/dashboard.html'));
app.use(express.static(publicDir, { extensions: ['html'] }));

app.use(notFound);
app.use(errorHandler);

module.exports = app;