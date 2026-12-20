import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { Server } from 'socket.io';
import { logger } from './logger.js';
import { createSocketRateLimiter } from './rateLimiter.js';
import { registerSocketHandlers } from './socketHandlers.js';

const PORT = Number(process.env.PORT) || 3001;
const MAX_CLIENTS = Number(process.env.MAX_CLIENTS) || 500;
const MAX_SOCKETS_PER_IP = Number(process.env.MAX_SOCKETS_PER_IP) || 20;
const MAX_HTTP_BUFFER_SIZE = 32 * 1024;

function parseAllowedOrigins(rawOrigin) {
  const source = rawOrigin || 'http://localhost:5173';
  return source
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const allowedOrigins = parseAllowedOrigins(process.env.CLIENT_ORIGIN);

function corsOriginValidator(origin, callback) {
  // Allow same-origin / non-browser requests without an Origin header (e.g. curl health checks)
  if (!origin) {
    return callback(null, true);
  }
  const normalized = origin.replace(/\/+$/, '');
  if (allowedOrigins.includes(normalized)) {
    return callback(null, true);
  }
  logger.warn('WARN', 'Blocked request from disallowed CORS origin', {
    origin: normalized,
  });
  return callback(null, false);
}

const app = express();
app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin: corsOriginValidator,
    methods: ['GET', 'POST'],
  })
);

const httpRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error: 'Too many requests, please try again later.',
  },
});

app.use(httpRateLimiter);

app.use((req, res, next) => {
  const startNs = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const isHealth = req.path === '/health';
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : isHealth ? 'debug' : 'info';
    logger[level]('HTTP', `${req.method} ${req.originalUrl}`, {
      status: res.statusCode,
      duration: `${durationMs.toFixed(1)}ms`,
      ip: req.ip,
    });
  });
  next();
});

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  maxHttpBufferSize: MAX_HTTP_BUFFER_SIZE,
  cors: {
    origin: corsOriginValidator,
    methods: ['GET', 'POST'],
  },
});

const socketRateLimiter = createSocketRateLimiter({
  maxClients: MAX_CLIENTS,
  maxSocketsPerIp: MAX_SOCKETS_PER_IP,
  logger,
});

io.use(socketRateLimiter.connectionMiddleware);
const socketHandlers = registerSocketHandlers(io, socketRateLimiter, logger);

app.get('/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    status: 'healthy',
    uptime: process.uptime(),
    onlineCount: socketHandlers.getOnlineCount(),
  });
});

httpServer.listen(PORT, () => {
  logger.info('BOOT', 'Huddle server ready', {
    port: PORT,
    origins: allowedOrigins.join(', '),
    maxClients: MAX_CLIENTS,
    maxPerIp: MAX_SOCKETS_PER_IP,
  });
});

function shutdown(signal) {
  logger.warn('BOOT', `Received ${signal}, shutting down gracefully...`);
  socketHandlers.cleanup?.();
  io.close(() => {
    httpServer.close(() => {
      logger.info('BOOT', 'Server stopped cleanly');
      process.exit(0);
    });
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
