# Postman Collection for Auth System

## 📋 Overview
This folder contains Postman collections for testing the Secure Authentication System API.

## 📁 Files
- `SecureAuthSystem.postman_collection.json` - Main API test collection
- `Auth_System_Environment.json` - Environment variables (optional)

## 🚀 Setup Instructions

### 1. Import Collection
1. Open Postman
2. Click **Import** button
3. Select `SecureAuthSystem.postman_collection.json`
4. Click **Import**

### 2. Create Environment
1. In Postman, click the eye icon (top-right)
2. Click **Add**
3. Name it "Auth System Local"
4. Add these variables:base_url: http://localhost:3000
api_version: v1
access_token: (leave empty)
refresh_token: (leave empty)
### 3. Update Collection Variables
1. Open the imported collection
2. Click **Variables** tab
3. Add:
base_url: {{base_url}}/api/{{api_version}}/auth


## 🧪 Testing Sequence
Run these requests in order:

1. **Health Check** - Verify server is running
2. **Register** - Create new user
3. **Login** - Authenticate and get tokens
4. **Profile** - Test protected route
5. **Forgot Password** - Request password reset
6. **Reset Password** - Complete password reset
7. **Refresh Token** - Test token refresh
8. **Logout** - End session

## 🛠 Troubleshooting

### Server not responding
```bash
cd auth-system
npm run dev
Database connection errors
bash
# Start MySQL
sudo service mysql start

# Check if running
sudo service mysql status
Email not received
Check .env email configuration

Verify Gmail App Password

Check spam folder

text

## 🔧 **Environment Variables File (Optional)**

Create an environment file for Postman:

**`documentation/postman/Auth_System_Environment.json`**
```json
{
  "id": "auth-system-local",
  "name": "Auth System Local",
  "values": [
    {
      "key": "base_url",
      "value": "http://localhost:3000",
      "type": "default",
      "enabled": true
    },
    {
      "key": "api_version",
      "value": "v1",
      "type": "default",
      "enabled": true
    },
    {
      "key": "access_token",
      "value": "",
      "type": "secret",
      "enabled": true
    },
    {
      "key": "refresh_token",
      "value": "",
      "type": "secret",
      "enabled": true
    }
  ],
  "_postman_variable_scope": "environment",
  "_postman_exported_at": "2024-01-15T10:00:00.000Z",
  "_postman_exported_using": "Postman/10.0"
}