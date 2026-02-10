const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

class App {
    constructor() {
        this.app = express();
        this.initializeMiddlewares();
        this.initializeRoutes();
        this.initializeErrorHandling();
    }

    initializeMiddlewares() {
        // Security headers
        this.app.use(helmet({
            contentSecurityPolicy: {
                directives: {
                    defaultSrc: ["'self'"],
                    styleSrc: ["'self'", "'unsafe-inline'"],
                    scriptSrc: ["'self'"],
                    imgSrc: ["'self'", "data:", "https:"]
                }
            },
            hsts: {
                maxAge: 31536000,
                includeSubDomains: true,
                preload: true
            }
        }));

        // CORS configuration
        this.app.use(cors({
            origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
            credentials: true,
            methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
            allowedHeaders: ['Content-Type', 'Authorization']
        }));

        // Body parsing
        this.app.use(express.json({ limit: '10kb' }));
        this.app.use(express.urlencoded({ extended: true, limit: '10kb' }));

        // Request logging
        this.app.use((req, res, next) => {
            console.log(`${new Date().toISOString()} - ${req.method} ${req.path} - IP: ${req.ip}`);
            next();
        });

        // XSS Protection
        this.app.use((req, res, next) => {
            res.setHeader('X-XSS-Protection', '1; mode=block');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('X-Frame-Options', 'DENY');
            next();
        });
    }

    initializeRoutes() {
        const apiVersion = process.env.API_VERSION || 'v1';
        
        // Health check
        this.app.get('/', (req, res) => {
            res.json({
                message: 'Secure Authentication System API',
                version: apiVersion,
                documentation: '/api-docs',
                health: '/api/health'
            });
        });

        // API Routes
        this.app.use(`/api/${apiVersion}/auth`, require('./routes/auth.routes'));

        // 404 handler
        this.app.use('*', (req, res) => {
            res.status(404).json({
                success: false,
                error: 'Endpoint not found',
                code: 'ENDPOINT_NOT_FOUND'
            });
        });
    }

    initializeErrorHandling() {
        // Global error handler
        this.app.use((err, req, res, next) => {
            console.error('Global error handler:', err);

            const statusCode = err.statusCode || 500;
            const message = process.env.NODE_ENV === 'production' 
                ? 'Internal server error' 
                : err.message;

            res.status(statusCode).json({
                success: false,
                error: message,
                code: 'INTERNAL_SERVER_ERROR',
                ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
            });
        });

        // Unhandled promise rejection
        process.on('unhandledRejection', (reason, promise) => {
            console.error('Unhandled Rejection at:', promise, 'reason:', reason);
        });

        // Uncaught exception
        process.on('uncaughtException', (error) => {
            console.error('Uncaught Exception:', error);
            process.exit(1);
        });
    }

    getApp() {
        return this.app;
    }
}

module.exports = new App().getApp();