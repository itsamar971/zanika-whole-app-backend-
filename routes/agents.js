const express = require('express');
const router = express.Router();
const agentController = require('../controllers/agentController');

// ── Dispatch ──────────────────────────────────────────────────
router.post('/accept',          agentController.acceptPickup);
router.post('/reject',          agentController.rejectPickup);
router.post('/location',        agentController.updateLocation);
router.post('/toggle-status',   agentController.toggleStatus);
router.post('/update-status',   agentController.updatePickupStatus);

// ── Job Workflow (legacy + OTP flow) ─────────────────────────
router.get('/available-pickups', agentController.getAvailablePickups);
router.post('/start-navigation', agentController.startNavigation);
router.post('/confirm-arrival',  agentController.confirmArrival);
router.post('/verify-otp',       agentController.verifyOTP);
router.post('/complete-pickup',  agentController.completePickup);

// ── Profile & Earnings ────────────────────────────────────────
router.get('/earnings',          agentController.getEarnings);
router.put('/profile',           agentController.updateProfile);

module.exports = router;
