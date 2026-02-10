const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../config/db');
const jwtService = require('../config/jwt');
const mailer = require('../config/mailer');

class AuthController {
    // User Registration
    register = async (req, res) => {
        try {
            const { username, email, password, role = 'user' } = req.body;

            // Check if username already exists
            const existingUsername = await db.query(
                'SELECT id FROM users WHERE username = ?',
                [username]
            );

            if (existingUsername.length > 0) {
                return res.status(409).json({
                    success: false,
                    error: 'Username already taken',
                    code: 'USERNAME_EXISTS'
                });
            }

            // Hash password with salt
            const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12);
            const hashedPassword = await bcrypt.hash(password, salt);

            // Create user in transaction
            const result = await db.transaction(async (connection) => {
                const [userResult] = await connection.execute(
                    `INSERT INTO users (username, email, password, role, is_active, created_at) 
                     VALUES (?, ?, ?, ?, TRUE, NOW())`,
                    [username, email, hashedPassword, role]
                );

                // Get the created user (excluding password)
                const [user] = await connection.execute(
                    `SELECT id, username, email, role, created_at 
                     FROM users WHERE id = ?`,
                    [userResult.insertId]
                );

                return user[0];
            });

            // Generate tokens
            const accessToken = jwtService.generateAccessToken({
                userId: result.id,
                role: result.role
            });

            const refreshToken = jwtService.generateRefreshToken({
                userId: result.id
            });

            // Store refresh token (bonus feature)
            await this.storeRefreshToken(result.id, refreshToken);

            // Remove password from response
            delete result.password;

            // Log registration
            await this.logAudit(req, result.id, 'REGISTER_SUCCESS');

            res.status(201).json({
                success: true,
                message: 'Registration successful',
                data: {
                    user: result,
                    tokens: {
                        accessToken,
                        refreshToken,
                        expiresIn: process.env.JWT_ACCESS_EXPIRY || '1h'
                    }
                }
            });

        } catch (error) {
            console.error('Registration error:', error);
            
            // Log failed registration
            await this.logAudit(req, null, 'REGISTER_FAILED', error.message);
            
            res.status(500).json({
                success: false,
                error: 'Registration failed. Please try again.',
                code: 'REGISTRATION_FAILED'
            });
        }
    }

    // User Login
    login = async (req, res) => {
        try {
            const { email, password } = req.body;

            // Check if account is locked
            const lockedCheck = await db.query(
                `SELECT id, account_locked_until FROM users 
                 WHERE email = ? AND account_locked_until > NOW()`,
                [email]
            );

            if (lockedCheck.length > 0) {
                const lockTime = new Date(lockedCheck[0].account_locked_until);
                const remainingTime = Math.ceil((lockTime - new Date()) / 1000 / 60);
                
                return res.status(423).json({
                    success: false,
                    error: `Account is locked. Try again in ${remainingTime} minutes.`,
                    code: 'ACCOUNT_LOCKED'
                });
            }

            // Get user with password
            const users = await db.query(
                `SELECT id, username, email, password, role, login_attempts, is_active 
                 FROM users WHERE email = ?`,
                [email]
            );

            if (users.length === 0) {
                // Log failed login attempt
                await this.incrementLoginAttempts(null, req.ip);
                
                return res.status(401).json({
                    success: false,
                    error: 'Invalid credentials',
                    code: 'INVALID_CREDENTIALS'
                });
            }

            const user = users[0];

            // Check if account is active
            if (!user.is_active) {
                return res.status(403).json({
                    success: false,
                    error: 'Account is deactivated',
                    code: 'ACCOUNT_DEACTIVATED'
                });
            }

            // Verify password
            const isValidPassword = await bcrypt.compare(password, user.password);
            
            if (!isValidPassword) {
                // Increment login attempts
                await this.incrementLoginAttempts(user.id, req.ip);
                
                // Check if account should be locked
                const newAttempts = user.login_attempts + 1;
                if (newAttempts >= parseInt(process.env.MAX_LOGIN_ATTEMPTS || 5)) {
                    await this.lockAccount(user.id);
                    
                    return res.status(423).json({
                        success: false,
                        error: 'Account locked due to too many failed attempts. Please try again later.',
                        code: 'ACCOUNT_LOCKED'
                    });
                }

                return res.status(401).json({
                    success: false,
                    error: 'Invalid credentials',
                    code: 'INVALID_CREDENTIALS'
                });
            }

            // Reset login attempts on successful login
            await this.resetLoginAttempts(user.id);

            // Generate tokens
            const accessToken = jwtService.generateAccessToken({
                userId: user.id,
                role: user.role
            });

            const refreshToken = jwtService.generateRefreshToken({
                userId: user.id
            });

            // Store refresh token
            await this.storeRefreshToken(user.id, refreshToken);

            // Remove sensitive data
            delete user.password;
            delete user.login_attempts;

            // Log successful login
            await this.logAudit(req, user.id, 'LOGIN_SUCCESS');

            res.status(200).json({
                success: true,
                message: 'Login successful',
                data: {
                    user,
                    tokens: {
                        accessToken,
                        refreshToken,
                        expiresIn: process.env.JWT_ACCESS_EXPIRY || '1h'
                    }
                }
            });

        } catch (error) {
            console.error('Login error:', error);
            
            // Log failed login
            await this.logAudit(req, null, 'LOGIN_FAILED', error.message);
            
            res.status(500).json({
                success: false,
                error: 'Login failed. Please try again.',
                code: 'LOGIN_FAILED'
            });
        }
    }

    // Forgot Password
    forgotPassword = async (req, res) => {
        try {
            const { email } = req.body;

            // Find user
            const users = await db.query(
                'SELECT id, email FROM users WHERE email = ? AND is_active = TRUE',
                [email]
            );

            if (users.length === 0) {
                // Return success even if user not found (security best practice)
                return res.status(200).json({
                    success: true,
                    message: 'If an account exists with this email, you will receive a reset link shortly.'
                });
            }

            const user = users[0];

            // Generate secure reset token
            const resetToken = crypto.randomBytes(32).toString('hex');
            
            // Set expiry (1 hour from now)
            const resetTokenExpiry = new Date(Date.now() + parseInt(process.env.RESET_TOKEN_EXPIRY) || 3600000);

            // Store token in database
            await db.query(
                'UPDATE users SET reset_token = ?, reset_token_expiry = ? WHERE id = ?',
                [resetToken, resetTokenExpiry, user.id]
            );

            // Send reset email
            await mailer.sendResetPasswordEmail(email, resetToken);

            // Log password reset request
            await this.logAudit(req, user.id, 'PASSWORD_RESET_REQUESTED');

            res.status(200).json({
                success: true,
                message: 'Password reset email sent successfully'
            });

        } catch (error) {
            console.error('Forgot password error:', error);
            
            // Log failed request
            await this.logAudit(req, null, 'PASSWORD_RESET_FAILED', error.message);
            
            res.status(500).json({
                success: false,
                error: 'Failed to process password reset request',
                code: 'RESET_REQUEST_FAILED'
            });
        }
    }

    // Reset Password
    resetPassword = async (req, res) => {
        try {
            const { token } = req.params;
            const { password } = req.body;

            // Find user with valid reset token
            const users = await db.query(
                `SELECT id, reset_token_expiry FROM users 
                 WHERE reset_token = ? AND reset_token_expiry > NOW() AND is_active = TRUE`,
                [token]
            );

            if (users.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid or expired reset token',
                    code: 'INVALID_RESET_TOKEN'
                });
            }

            const user = users[0];

            // Hash new password
            const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12);
            const hashedPassword = await bcrypt.hash(password, salt);

            // Update password and clear reset token
            await db.query(
                `UPDATE users 
                 SET password = ?, reset_token = NULL, reset_token_expiry = NULL, login_attempts = 0 
                 WHERE id = ?`,
                [hashedPassword, user.id]
            );

            // Invalidate all refresh tokens (bonus security feature)
            await this.invalidateRefreshTokens(user.id);

            // Log password reset
            await this.logAudit(req, user.id, 'PASSWORD_RESET_SUCCESS');

            res.status(200).json({
                success: true,
                message: 'Password reset successfully'
            });

        } catch (error) {
            console.error('Reset password error:', error);
            
            // Log failed reset
            await this.logAudit(req, null, 'PASSWORD_RESET_FAILED', error.message);
            
            res.status(500).json({
                success: false,
                error: 'Failed to reset password',
                code: 'RESET_FAILED'
            });
        }
    }

    // Get User Profile
    getProfile = async (req, res) => {
        try {
            const user = req.user;

            // Get additional user info if needed
            const [userData] = await db.query(
                `SELECT id, username, email, role, created_at 
                 FROM users WHERE id = ?`,
                [user.id]
            );

            res.status(200).json({
                success: true,
                data: userData[0]
            });

        } catch (error) {
            console.error('Get profile error:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get profile',
                code: 'PROFILE_FETCH_FAILED'
            });
        }
    }

    // Refresh Token (Bonus Feature)
    refreshToken = async (req, res) => {
        try {
            const { refreshToken } = req.body;

            if (!refreshToken) {
                return res.status(400).json({
                    success: false,
                    error: 'Refresh token required',
                    code: 'REFRESH_TOKEN_REQUIRED'
                });
            }

            // Verify refresh token
            const decoded = jwtService.verifyToken(refreshToken);
            
            if (decoded.type !== 'refresh') {
                return res.status(401).json({
                    success: false,
                    error: 'Invalid token type',
                    code: 'INVALID_TOKEN_TYPE'
                });
            }

            // Check if refresh token exists and is not revoked
            const [tokenRecord] = await db.query(
                `SELECT id, revoked_at FROM refresh_tokens 
                 WHERE user_id = ? AND token = ? AND expires_at > NOW()`,
                [decoded.userId, refreshToken]
            );

            if (!tokenRecord || tokenRecord.revoked_at) {
                return res.status(401).json({
                    success: false,
                    error: 'Invalid or revoked refresh token',
                    code: 'INVALID_REFRESH_TOKEN'
                });
            }

            // Generate new access token
            const user = await db.query(
                'SELECT id, role FROM users WHERE id = ? AND is_active = TRUE',
                [decoded.userId]
            );

            if (user.length === 0) {
                return res.status(401).json({
                    success: false,
                    error: 'User not found',
                    code: 'USER_NOT_FOUND'
                });
            }

            const newAccessToken = jwtService.generateAccessToken({
                userId: user[0].id,
                role: user[0].role
            });

            res.status(200).json({
                success: true,
                data: {
                    accessToken: newAccessToken,
                    expiresIn: process.env.JWT_ACCESS_EXPIRY || '1h'
                }
            });

        } catch (error) {
            console.error('Refresh token error:', error);
            
            if (error.message === 'Token expired') {
                return res.status(401).json({
                    success: false,
                    error: 'Refresh token expired',
                    code: 'REFRESH_TOKEN_EXPIRED'
                });
            }
            
            res.status(500).json({
                success: false,
                error: 'Failed to refresh token',
                code: 'REFRESH_FAILED'
            });
        }
    }

    // Logout (Bonus Feature)
    logout = async (req, res) => {
        try {
            const { refreshToken } = req.body;
            const userId = req.user.id;

            // Revoke refresh token
            if (refreshToken) {
                await db.query(
                    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND token = ?',
                    [userId, refreshToken]
                );
            }

            // Log logout
            await this.logAudit(req, userId, 'LOGOUT_SUCCESS');

            res.status(200).json({
                success: true,
                message: 'Logged out successfully'
            });

        } catch (error) {
            console.error('Logout error:', error);
            res.status(500).json({
                success: false,
                error: 'Logout failed',
                code: 'LOGOUT_FAILED'
            });
        }
    }

    // Helper Methods
    incrementLoginAttempts = async (userId, ipAddress) => {
        try {
            if (userId) {
                await db.query(
                    'UPDATE users SET login_attempts = login_attempts + 1 WHERE id = ?',
                    [userId]
                );
            }
            
            // Log failed attempt
            await db.query(
                `INSERT INTO audit_logs (user_id, action, ip_address, status) 
                 VALUES (?, ?, ?, 'FAILED')`,
                [userId, 'LOGIN_ATTEMPT', ipAddress]
            );
        } catch (error) {
            console.error('Failed to increment login attempts:', error);
        }
    }

    resetLoginAttempts = async (userId) => {
        try {
            await db.query(
                'UPDATE users SET login_attempts = 0, account_locked_until = NULL WHERE id = ?',
                [userId]
            );
        } catch (error) {
            console.error('Failed to reset login attempts:', error);
        }
    }

    lockAccount = async (userId) => {
        try {
            const lockTime = new Date(Date.now() + parseInt(process.env.ACCOUNT_LOCK_TIME) || 900000);
            
            await db.query(
                'UPDATE users SET account_locked_until = ? WHERE id = ?',
                [lockTime, userId]
            );
            
            // Log account lock
            await db.query(
                `INSERT INTO audit_logs (user_id, action, status) 
                 VALUES (?, ?, 'SECURITY')`,
                [userId, 'ACCOUNT_LOCKED']
            );
        } catch (error) {
            console.error('Failed to lock account:', error);
        }
    }

    storeRefreshToken = async (userId, token) => {
        try {
            const decoded = jwtService.decodeToken(token);
            const expiresAt = new Date(decoded.exp * 1000);
            
            await db.query(
                `INSERT INTO refresh_tokens (user_id, token, expires_at) 
                 VALUES (?, ?, ?)`,
                [userId, token, expiresAt]
            );
        } catch (error) {
            console.error('Failed to store refresh token:', error);
        }
    }

    invalidateRefreshTokens = async (userId) => {
        try {
            await db.query(
                'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
                [userId]
            );
        } catch (error) {
            console.error('Failed to invalidate refresh tokens:', error);
        }
    }

    logAudit = async (req, userId, action, error = null) => {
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
            console.error('Failed to log audit:', logError);
        }
    }
}

module.exports = new AuthController();