const app = require('./app');
const db = require('./config/db');

const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Test database connection on startup
async function testDatabaseConnection() {
    try {
        await db.query('SELECT 1');
        console.log('✅ Database connection test successful');
    } catch (error) {
        console.error('❌ Database connection test failed:', error);
        process.exit(1);
    }
}

// Start server
async function startServer() {
    try {
        // Test database connection
        await testDatabaseConnection();

        // Start listening
        const server = app.listen(PORT, () => {
            console.log(`
            🚀 Server is running!
            📍 Environment: ${NODE_ENV}
            🔗 Local: http://localhost:${PORT}
            ⏰ Started at: ${new Date().toISOString()}
            `);
        });

        // Graceful shutdown
        const shutdown = async (signal) => {
            console.log(`\n${signal} received. Starting graceful shutdown...`);
            
            server.close(async () => {
                console.log('✅ HTTP server closed');
                
                // Close database pool
                if (db.pool) {
                    await db.pool.end();
                    console.log('✅ Database connection pool closed');
                }
                
                console.log('👋 Graceful shutdown complete');
                process.exit(0);
            });

            // Force shutdown after 10 seconds
            setTimeout(() => {
                console.error('❌ Could not close connections in time, forcefully shutting down');
                process.exit(1);
            }, 10000);
        };

        // Handle shutdown signals
        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('SIGINT', () => shutdown('SIGINT'));

        // Handle uncaught errors
        process.on('uncaughtException', (error) => {
            console.error('Uncaught Exception:', error);
            shutdown('UNCAUGHT_EXCEPTION');
        });

    } catch (error) {
        console.error('❌ Failed to start server:', error);
        process.exit(1);
    }
}

// Start the application
startServer();