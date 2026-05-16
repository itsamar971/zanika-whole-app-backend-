const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');

// Step 1: Send OTP
router.post('/send-otp', authController.sendOTP);

// Step 2: Verify OTP — returns isNewUser flag + JWT
router.post('/verify-otp', authController.verifyOTP);

// Step 3: Register new user profile (protected — token required)
router.post('/register', authMiddleware, authController.register);

// Legacy email/password login (for Admin)
router.post('/login', authController.login);

// Get current user profile
router.get('/profile', authController.getProfile);

module.exports = router;
