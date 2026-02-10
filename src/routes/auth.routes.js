const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const authMiddleware = require('../middleware/auth.middleware');
const roleMiddleware = require('../middleware/role.middleware');
const validationMiddleware = require('../middleware/validation.middleware');

// Public routes with rate limiting
router.post(
    '/register',
    authMiddleware.createRateLimiter(),
    validationMiddleware.validateRegistration(),
    validationMiddleware.handleValidationErrors,
    authController.register
);

router.post(
    '/login',
    authMiddleware.createLoginLimiter(),
    validationMiddleware.validateLogin(),
    validationMiddleware.handleValidationErrors,
    authController.login
);

router.post(
    '/forgot-password',
    authMiddleware.createRateLimiter(),
    validationMiddleware.validateForgotPassword(),
    validationMiddleware.handleValidationErrors,
    authController.forgotPassword
);

router.post(
    '/reset-password/:token',
    authMiddleware.createRateLimiter(),
    validationMiddleware.validateResetPassword(),
    validationMiddleware.handleValidationErrors,
    authController.resetPassword
);

router.post(
    '/refresh-token',
    authMiddleware.createRateLimiter(),
    authController.refreshToken
);

// Protected routes
router.get(
    '/profile',
    authMiddleware.authenticate,
    authController.getProfile
);

router.post(
    '/logout',
    authMiddleware.authenticate,
    authController.logout
);

// Admin-only routes
router.get(
    '/admin/users',
    authMiddleware.authenticate,
    roleMiddleware.restrictTo('admin'),
    (req, res) => {
        // Admin user listing endpoint
        res.json({
            success: true,
            message: 'Admin access granted'
        });
    }
);

// Health check endpoint
router.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Auth system is running',
        timestamp: new Date().toISOString(),
        version: process.env.npm_package_version || '1.0.0'
    });
});

module.exports = router;