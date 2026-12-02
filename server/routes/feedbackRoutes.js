const express = require('express');
const router = express.Router();
const FeedbackController = require('../controllers/feedbackController');
const { authenticateToken, authorizeRole } = require('../middleware/auth');

router.use(authenticateToken);

router.get('/', FeedbackController.getAll);
router.post('/', FeedbackController.create);
router.patch('/:id/status', authorizeRole('Administrator', 'System Operator'), FeedbackController.updateStatus);
router.delete('/:id', authorizeRole('Administrator'), FeedbackController.delete);

module.exports = router;
