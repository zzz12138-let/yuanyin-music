// v0.11：让 Express 4 自动捕获 async 控制器抛出的错误
require('express-async-errors');
/**
 * Express 应用装配。
 * 注意：uploads 目录不再通过静态服务直接暴露，所有媒体统一走 /api/media 签名校验。
 */
const express = require('express');
const cors = require('cors');
const routes = require('./routes');
const { requestLogger } = require('./middlewares/requestLogger');
const { errorHandler, notFoundHandler } = require('./middlewares/errorHandler');
const { maintenanceGuard } = require('./middlewares/maintenanceGuard');
const { sanitizeBody } = require('./middlewares/sanitizeBody');
const env = require('./config/env');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(env.corsOrigins.length ? cors({ origin: env.corsOrigins }) : cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(sanitizeBody);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
  );
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    );
  }
  next();
});

app.use(requestLogger);
app.use('/api', maintenanceGuard);
app.use('/api', routes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
