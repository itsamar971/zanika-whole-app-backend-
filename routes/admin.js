const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');

const validateParams = require('../middleware/validateParams');

router.get('/agents', validateParams, adminController.getAgents);
router.get('/users', validateParams, adminController.getUsers);
router.get('/pickups', validateParams, adminController.getAllPickups);
router.get('/analytics', validateParams, adminController.getAnalytics);
router.post('/create-agent', adminController.createAgent);
router.post('/create-recycler', adminController.createRecycler);
router.post('/create-zone', adminController.createZone);
router.post('/block-user', adminController.blockUser);
router.post('/update-pickup-status', adminController.updatePickupStatus);
router.post('/assign-agent', adminController.assignAgent);
router.get('/zones', validateParams, adminController.getZones);
router.get('/recyclers', validateParams, adminController.getRecyclers);
router.post('/update-agent-status', adminController.updateAgentStatus);
router.post('/reassign-agent-zone', adminController.reassignAgentZone);
router.post('/update-user-status', adminController.updateUserStatus);
router.delete('/pickups/:id', adminController.deleteRecord('pickups'));
router.delete('/agents/:id', adminController.deleteRecord('agents'));
router.delete('/users/:id', adminController.deleteRecord('users'));
router.delete('/zones/:id', adminController.deleteRecord('zones'));
router.delete('/recyclers/:id', adminController.deleteRecord('recyclers'));



module.exports = router;
