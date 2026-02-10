class RoleMiddleware {
    // Restrict access based on roles
    restrictTo = (...roles) => {
        return (req, res, next) => {
            try {
                if (!req.user) {
                    return res.status(401).json({
                        success: false,
                        error: 'Authentication required',
                        code: 'AUTH_REQUIRED'
                    });
                }

                if (!roles.includes(req.user.role)) {
                    // Log unauthorized access attempt
                    console.warn(`Unauthorized access attempt by user ${req.user.id} to ${req.path}`);
                    
                    return res.status(403).json({
                        success: false,
                        error: 'You do not have permission to perform this action',
                        code: 'INSUFFICIENT_PERMISSIONS'
                    });
                }

                next();
            } catch (error) {
                console.error('Role middleware error:', error);
                return res.status(500).json({
                    success: false,
                    error: 'Internal server error',
                    code: 'ROLE_CHECK_FAILED'
                });
            }
        };
    }

    // Check if user is admin
    isAdmin = (req, res, next) => {
        return this.restrictTo('admin')(req, res, next);
    }

    // Check if user is owner or admin
    isOwnerOrAdmin = (ownerIdField = 'userId') => {
        return (req, res, next) => {
            try {
                if (!req.user) {
                    return res.status(401).json({
                        success: false,
                        error: 'Authentication required',
                        code: 'AUTH_REQUIRED'
                    });
                }

                const ownerId = req.params[ownerIdField] || req.body[ownerIdField];
                
                if (req.user.role === 'admin' || req.user.id.toString() === ownerId.toString()) {
                    return next();
                }

                return res.status(403).json({
                    success: false,
                    error: 'You can only modify your own resources',
                    code: 'NOT_OWNER'
                });
            } catch (error) {
                console.error('Ownership check error:', error);
                return res.status(500).json({
                    success: false,
                    error: 'Internal server error',
                    code: 'OWNERSHIP_CHECK_FAILED'
                });
            }
        };
    }
}

module.exports = new RoleMiddleware();