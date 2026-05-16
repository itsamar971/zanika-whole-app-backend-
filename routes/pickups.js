const express = require('express');
const router = express.Router();
const pickupController = require('../controllers/pickupController');
// const authMiddleware = require('../middleware/authMiddleware');

// router.use(authMiddleware);

router.post('/create', pickupController.createPickup);
router.get('/my-pickups', pickupController.getMyPickups);
router.get('/status/:id', pickupController.getPickupStatus);

module.exports = router;
