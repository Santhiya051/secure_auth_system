const jwtService = require('../config/jwt');
const db = require('../config/db');

class AuthMiddleware {
    // Main authentication middleware
    authenticate = async (req, res, next) => {
        try {
            // Get token from Authorization header
            const authHeader = req.headers.authorization;
            if (!authHeader || !authHeader.startsWith('Bearer ')) {
                return res.status(401).json({
                    success: false,
                    error: 'Access denied. No token provided.',
                    code: 'NO_TOKEN'
                });
            }

            const token = authHeader.split(' ')[1];
            
            // Verify token
            const decoded = jwtService.verifyToken(token);
            
            // Check if token is access token
            if (decoded.type !== 'access') {
                return res.status(401).json({
                    success: false,
                    error: 'Invalid token type',
                    code: 'INVALID_TOKEN_TYPE'
                });
            }

            // Check if user exists and is active
            const user = await db.query(
                'SELECT id, username, email, role, is_active FROM users WHERE id = ?',
                [decoded.userId]
            );

            if (user.length === 0) {
                return res.status(401).json({
                    success: false,
                    error: 'User not found',
                    code: 'USER_NOT_FOUND'
                });
            }

            if (!user[0].is_active) {
                return res.status(403).json({
                    success: false,
                    error: 'Account is deactivated',
                    code: 'ACCOUNT_DEACTIVATED'
                });
            }

            // Attach user to request
            req.user = user[0];
            req.token = token;
            
            // Log successful authentication
            await this.logAuthAttempt(req, user[0].id, 'AUTH_SUCCESS');
            
            next();
        } catch (error) {
            // Log failed authentication
            await this.logAuthAttempt(req, null, 'AUTH_FAILED', error.message);
            
            if (error.message === 'Token expired') {
                return res.status(401).json({
                    success: false,
                    error: 'Token expired',
                    code: 'TOKEN_EXPIRED'
                });
            }
            
            return res.status(401).json({
                success: false,
                error: 'Invalid token',
                code: 'INVALID_TOKEN'
            });
        }
    }

    // Rate limiting middleware for authentication endpoints
    createRateLimiter = () => {
        const rateLimit = require('express-rate-limit');
        
        return rateLimit({
            windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
            max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
            message: {
                success: false,
                error: 'Too many requests from this IP, please try again later.',
                code: 'RATE_LIMIT_EXCEEDED'
            },
            standardHeaders: true,
            legacyHeaders: false
        });
    }

    // Login attempt limiter (prevents brute force attacks)
    createLoginLimiter = () => {
        const rateLimit = require('express-rate-limit');
        
        return rateLimit({
            windowMs: 15 * 60 * 1000, // 15 minutes
            max: 5, // 5 attempts per window
            message: {
                success: false,
                error: 'Too many login attempts, please try again later.',
                code: 'LOGIN_LIMIT_EXCEEDED'
            },
            skipSuccessfulRequests: true
        });
    }

    // Helper method to log authentication attempts
    logAuthAttempt = async (req, userId, action, error = null) => {
        try {
            await db.query(
                `INSERT INTO audit_logs (user_id, action, ip_address, user_agent, status) 
                 VALUES (?, ?, ?, ?, ?)`,
                [
                    userId,
                    action,
                    req.ip,
                    req.headers['user-agent'],
                    error ? 'FAILED' : 'SUCCESS'
                ]
            );
        } catch (logError) {
            console.error('Failed to log auth attempt:', logError);
        }
    }
}

module.exports = new AuthMiddleware();