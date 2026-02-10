const { body, validationResult } = require('express-validator');
const db = require('../config/db');

class ValidationMiddleware {
    // Common validation rules
    validateRegistration() {
        return [
            body('username')
                .trim()
                .isLength({ min: 3, max: 50 })
                .withMessage('Username must be between 3 and 50 characters')
                .matches(/^[a-zA-Z0-9_.-]+$/)
                .withMessage('Username can only contain letters, numbers, dots, hyphens, and underscores'),
            
            body('email')
                .trim()
                .isEmail()
                .withMessage('Please provide a valid email')
                .normalizeEmail()
                .custom(async (email) => {
                    const existingUser = await db.query(
                        'SELECT id FROM users WHERE email = ?',
                        [email]
                    );
                    if (existingUser.length > 0) {
                        throw new Error('Email already registered');
                    }
                    return true;
                }),
            
            body('password')
                .isLength({ min: 8 })
                .withMessage('Password must be at least 8 characters')
                .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
                .withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
            
            body('confirmPassword')
                .custom((value, { req }) => {
                    if (value !== req.body.password) {
                        throw new Error('Passwords do not match');
                    }
                    return true;
                })
        ];
    }

    validateLogin() {
        return [
            body('email')
                .trim()
                .isEmail()
                .withMessage('Please provide a valid email')
                .normalizeEmail(),
            
            body('password')
                .notEmpty()
                .withMessage('Password is required')
        ];
    }

    validateForgotPassword() {
        return [
            body('email')
                .trim()
                .isEmail()
                .withMessage('Please provide a valid email')
                .normalizeEmail()
        ];
    }

    validateResetPassword() {
        return [
            body('password')
                .isLength({ min: 8 })
                .withMessage('Password must be at least 8 characters')
                .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
                .withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
            
            body('confirmPassword')
                .custom((value, { req }) => {
                    if (value !== req.body.password) {
                        throw new Error('Passwords do not match');
                    }
                    return true;
                })
        ];
    }

    // Error handling middleware
    handleValidationErrors(req, res, next) {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            const errorMessages = errors.array().map(err => ({
                field: err.param,
                message: err.msg
            }));
            
            return res.status(400).json({
                success: false,
                errors: errorMessages,
                code: 'VALIDATION_ERROR'
            });
        }
        next();
    }
}

module.exports = new ValidationMiddleware();