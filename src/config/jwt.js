const jwt = require('jsonwebtoken');
require('dotenv').config();

class JWTService {
    constructor() {
        this.secret = process.env.JWT_SECRET;
        if (!this.secret || this.secret.length < 32) {
            throw new Error('JWT_SECRET must be at least 32 characters long');
        }
    }

    generateAccessToken(payload) {
        return jwt.sign(
            {
                ...payload,
                type: 'access'
            },
            this.secret,
            {
                expiresIn: process.env.JWT_ACCESS_EXPIRY || '1h',
                issuer: 'auth-system',
                audience: 'user'
            }
        );
    }

    generateRefreshToken(payload) {
        return jwt.sign(
            {
                ...payload,
                type: 'refresh'
            },
            this.secret,
            {
                expiresIn: process.env.JWT_REFRESH_EXPIRY || '7d',
                issuer: 'auth-system',
                audience: 'user'
            }
        );
    }

verifyToken(token) {
        try {
            return jwt.verify(token, this.secret, {
                issuer: 'auth-system',
                audience: 'user'
            });
        } catch (error) {
            console.error('❌ Token verification failed:', error.message);
            console.error('❌ Token attempted:', token.substring(0, 20) + '...');
            
            // More specific error messages
            if (error.name === 'TokenExpiredError') {
                throw new Error('Token expired');
            } else if (error.name === 'JsonWebTokenError') {
                console.error('❌ Possible JWT_SECRET mismatch!');
                throw new Error('Invalid token - check JWT_SECRET');
            } else if (error.name === 'NotBeforeError') {
                throw new Error('Token not yet valid');
            }
            throw new Error('Token verification failed');
        }
    }

    decodeToken(token) {
        try {
            return jwt.decode(token);
        } catch (error) {
            throw new Error('Failed to decode token');
        }
    }
}

module.exports = new JWTService();