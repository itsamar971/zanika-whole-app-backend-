const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const authMiddleware = require('../middleware/authMiddleware');

// GET /users/me — returns full authenticated user profile
router.get('/me', authMiddleware, userController.getMe);

// GET /users/impact — impact stats for a user
router.get('/impact', userController.getImpactStats);

// Address management (all protected)
router.get('/addresses', authMiddleware, userController.getAddresses);
router.post('/addresses', authMiddleware, userController.addAddress);
router.delete('/addresses/:id', authMiddleware, userController.deleteAddress);

module.exports = router;
