const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(helmet());
app.use(cors({ origin: '*' })); // Allow all origins for local device dev
app.use(express.json());

// JSON Error Handler Middleware
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    console.error(`[JSON ERROR] Malformed request: ${err.message}`);
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
  next();
});

app.use(morgan('dev'));

// Performance & Cache Control Middleware
app.use((req, res, next) => {
  const start = Date.now();
  
  // Disable browser caching for admin routes to ensure real-time data
  if (req.url.startsWith('/admin')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  }

  res.on('finish', () => {
    const duration = Date.now() - start;
    if (duration > 200) {
      console.log(`[PERF WARNING] ${req.method} ${req.originalUrl} took ${duration}ms`);
    }
  });
  next();
});

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Increased for Admin Dashboard auto-refresh
  message: 'Too many requests from this IP, please try again after 15 minutes'
});
app.use(limiter);

// Health Check
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'UP', message: 'Zanika Backend is running' });
});

// Routes
app.use('/auth', require('./routes/auth'));
app.use('/users', require('./routes/users'));
app.use('/pickups', require('./routes/pickups'));
app.use('/agents', require('./routes/agents'));
app.use('/admin', require('./routes/admin'));

// Error Handler
app.use(require('./middleware/errorHandler'));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server is running on port ${PORT} — accessible at http://192.168.1.31:${PORT}`);
});
