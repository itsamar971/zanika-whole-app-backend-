const jwt = require('jsonwebtoken');
const supabase = require('../services/supabaseClient');

const JWT_SECRET = process.env.JWT_SECRET || 'zanika-dev-secret-change-in-prod';

/**
 * Auth middleware — works with both:
 *   1. Custom JWT tokens (issued by our /auth/verify-otp, for agents via phone OTP)
 *   2. Supabase JWT tokens (issued by Supabase, for admin/email login)
 */
const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No authorization header provided' });
  }

  const token = authHeader.split(' ')[1];

  // --- Try Custom JWT first ---
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    // Valid custom token: attach user payload and continue
    req.user = { id: decoded.sub, phone: decoded.phone, role: decoded.role };
    return next();
  } catch (jwtErr) {
    // Not a valid custom JWT — try Supabase token
  }

  // --- Fallback: Try Supabase JWT ---
  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    return next();
  } catch (error) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
};

module.exports = authMiddleware;
