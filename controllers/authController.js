const otpService = require('../services/otpService');
const jwt = require('jsonwebtoken');
const supabase = require('../services/supabaseClient');

const JWT_SECRET = process.env.JWT_SECRET || 'zanika-dev-secret-change-in-prod';

/**
 * Step 1: Send OTP
 * POST /auth/send-otp
 * Body: { phone: "+911234567890" }
 */
exports.sendOTP = async (req, res) => {
  const { phone, role } = req.body;
  if (!phone) {
    return res.status(400).json({ 
      success: false, 
      error: 'Phone number is required (e.g. +911234567890)' 
    });
  }

  try {
    // ENFORCE SECURITY: If role is AGENT, strictly verify they are pre-registered
    if (role === 'AGENT') {
      const { data: user } = await supabase
        .from('users')
        .select('id, role')
        .eq('phone', phone)
        .maybeSingle();

      if (!user || user.role !== 'AGENT') {
        return res.status(403).json({ 
          success: false, 
          error: 'This number is not registered as an active Agent. Please contact administration.' 
        });
      }
    }

    console.log(`[AUTH] Generating OTP for ${phone}...`);
    
    // Enforce a 4-second timeout on the OTP provider call
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('OTP provider timeout (took > 4s)')), 4000)
    );

    const result = await Promise.race([
      otpService.sendOTP(phone),
      timeoutPromise
    ]);

    res.status(200).json({ 
      success: true, 
      message: result.message || 'OTP sent successfully'
    });
    
  } catch (error) {
    console.error('[sendOTP] Error:', error.message);
    
    // Distinguish between timeout and other errors
    const status = error.message.includes('timeout') ? 504 : 500;
    res.status(status).json({ 
      success: false, 
      error: error.message || 'Internal server error while sending OTP' 
    });
  }
};

/**
 * Step 2: Verify OTP — returns isNewUser flag
 * POST /auth/verify-otp
 * Body: { phone: "+911234567890", otp: "123456", role: "CUSTOMER" }
 */
exports.verifyOTP = async (req, res) => {
  const { phone, otp, role = 'CUSTOMER' } = req.body;
  if (!phone || !otp) return res.status(400).json({ error: 'Phone and OTP are required' });

  try {
    const result = otpService.verifyOTP(phone, otp);
    if (!result.valid) {
      return res.status(401).json({ error: result.reason || 'Invalid OTP' });
    }

    // 1) Check if user already exists in public.users
    const { data: existingUser } = await supabase
      .from('users')
      .select('id, name, phone, email, location, role, is_active')
      .eq('phone', phone)
      .maybeSingle();

    let userId;
    let isNewUser = false;

    if (existingUser) {
      userId = existingUser.id;
      // User exists — but check if profile is complete (has a name)
      isNewUser = !existingUser.name || existingUser.name === 'Customer' || existingUser.name === 'Agent' || existingUser.name === 'New User';
      console.log(`[verifyOTP] Existing user ${userId}, isNewUser=${isNewUser}`);
    } else {
      // SECURITY ENFORCEMENT: Agents must be pre-registered by Admin.
      if (role === 'AGENT') {
          return res.status(403).json({ error: 'Agent profile not found. Please contact administration to register this number.' });
      }

      isNewUser = true;
      // Create auth.users entry (required by FK)
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        phone,
        phone_confirm: true,
        user_metadata: { name: 'New User', role },
      });

      if (authError) {
        if (authError.message.includes('already been registered') || authError.message.includes('already exists')) {
            console.log(`[verifyOTP] User already exists in auth.users but not public.users. Resolving ID...`);
            // Find the user ID from auth.users via admin API listUsers (since there's no direct get by phone)
            const { data: { users }, error: listError } = await supabase.auth.admin.listUsers();
            const existingAuthUser = users.find(u => u.phone === phone);
            
            if (existingAuthUser) {
                userId = existingAuthUser.id;
            } else {
                throw new Error('Could not resolve existing auth user ID');
            }
        } else {
            console.error('[verifyOTP] Auth user creation failed:', authError.message);
            throw authError;
        }
      } else {
        userId = authData?.user?.id;
      }

      if (!userId) throw new Error('Could not resolve user ID after auth creation');

      // Create minimal public.users row
      const { error: upsertError } = await supabase.from('users').upsert({
        id: userId,
        phone,
        name: 'New User',
        role: role,
        is_active: true,
      }, { onConflict: 'id' });

      if (upsertError) {
        console.error('[verifyOTP] Upsert Error:', upsertError.message);
        throw upsertError;
      }
      
      console.log(`[verifyOTP] Created/Resolved new ${role} user: ${userId}`);
    }

    // 2) Issue JWT
    const accessToken = jwt.sign(
      { sub: userId, phone, role: existingUser?.role || role },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    const responsePayload = {
      message: 'OTP verified successfully.',
      isNewUser,
      token: accessToken,
      session: {
        access_token: accessToken,
        token_type: 'bearer',
        expires_in: 2592000,
        user: { id: userId, phone, role: existingUser?.role || role },
      },
    };

    // Include full profile for existing users
    if (!isNewUser && existingUser) {
      responsePayload.user = existingUser;
    }

    res.status(200).json(responsePayload);
  } catch (error) {
    console.error('[verifyOTP] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Step 3: Register new user profile (protected)
 * POST /auth/register
 * Header: Authorization: Bearer <token>
 * Body: { name, email, location }
 */
exports.register = async (req, res) => {
  const { name, email, location } = req.body;
  const { id: userId, phone } = req.user; // from authMiddleware

  if (!name) return res.status(400).json({ error: 'Name is required' });
  if (!location) return res.status(400).json({ error: 'Location is required' });

  try {
    const { data, error } = await supabase
      .from('users')
      .update({ name, email: email || null, location })
      .eq('id', userId)
      .select('id, name, phone, email, location, role, is_active')
      .single();

    if (error) throw error;

    res.status(200).json({
      message: 'Profile created successfully.',
      user: data,
    });
  } catch (error) {
    console.error('[register] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get profile from JWT token
 * GET /auth/profile
 * Header: Authorization: Bearer <access_token>
 */
exports.getProfile = async (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const { data: profile } = await supabase
      .from('users')
      .select('id, name, phone, email, location, role, is_active')
      .eq('id', decoded.sub)
      .single();
    res.status(200).json({ user: { ...decoded, ...profile } });
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
};

/**
 * Email/Password Login (for Admin/Staff)
 * POST /auth/login
 * Body: { email, password }
 */
exports.login = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  // HARD-CODED ADMIN CREDENTIALS AS REQUESTED
  const ADMIN_EMAIL = 'zanikaconnect@gmail.com';
  const ADMIN_PASS = '1234567890';

  if (email !== ADMIN_EMAIL || password !== ADMIN_PASS) {
    return res.status(401).json({ error: 'Invalid admin credentials' });
  }

  try {
    // We still try to get the profile from Supabase if possible, 
    // but we allow login for these specific credentials regardless of Supabase auth state if needed.
    // However, it's better to keep a real session if possible.
    
    let profile;
    let userId;

    // Try to find the user in Supabase by email
    const { data: existingUser, error: findError } = await supabase
      .from('users')
      .select('id, name, email, role, is_active')
      .eq('email', ADMIN_EMAIL)
      .maybeSingle();

    if (existingUser) {
      profile = existingUser;
      userId = existingUser.id;
    } else {
      // If user doesn't exist in our table, we create a mock one or return an error?
      // For now, let's assume the user should exist or we provide a default mock profile.
      profile = {
        id: 'admin-mock-id',
        name: 'Zanika Admin',
        email: ADMIN_EMAIL,
        role: 'ADMIN',
        is_active: true
      };
      userId = 'admin-mock-id';
    }

    const accessToken = jwt.sign(
      { sub: userId, email: ADMIN_EMAIL, role: 'ADMIN' },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    res.status(200).json({
      message: 'Login successful',
      user: { 
        id: userId, 
        email: ADMIN_EMAIL, 
        full_name: profile.name || 'Zanika Admin',
        role: 'ADMIN',
        avatar_url: null
      },
      token: accessToken
    });
  } catch (error) {
    console.error('[login] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
};
