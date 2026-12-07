import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { Server } from 'socket.io';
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

app.get('/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    status: 'healthy',
    uptime: process.uptime(),
  });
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
});

io.use(socketRateLimiter.connectionMiddleware);
registerSocketHandlers(io, socketRateLimiter);

httpServer.listen(PORT, () => {
  console.log(
    `Zesting server listening on port ${PORT} (allowed origins: ${allowedOrigins.join(', ')})`
  );
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  io.close(() => {
    httpServer.close(() => {
      process.exit(0);
    });
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
