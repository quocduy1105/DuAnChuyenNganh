import express from 'express';
import { protect } from '../middleware/auth.js';
import {
    createReview,
    getProductReviews,
    getAverageRating,
    getUserReviews,
    updateReview,
    deleteReview
} from '../controllers/reviewController.js';

const router = express.Router();

// Public routes
router.get('/product/:productId', getProductReviews);
router.get('/product/:productId/average', getAverageRating);
router.get('/user/:userId', getUserReviews);

// Protected routes (require authentication)
router.post('/', protect, createReview);
router.put('/:id', protect, updateReview);
router.delete('/:id', protect, deleteReview);

export default router;
