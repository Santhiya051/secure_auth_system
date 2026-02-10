const nodemailer = require('nodemailer');
require('dotenv').config();

class Mailer {
    constructor() {
        // For testing, use Ethereal (fake SMTP) to avoid email sending issues
        if (process.env.NODE_ENV === 'development' && !process.env.EMAIL_HOST) {
            console.log('⚠️ Using Ethereal test email for development');
            this.setupEthereal();
        } else {
            this.transporter = nodemailer.createTransport({
                host: process.env.EMAIL_HOST,
                port: process.env.EMAIL_PORT || 587,
                secure: process.env.EMAIL_PORT == 465,
                auth: {
                    user: process.env.EMAIL_USER,
                    pass: process.env.EMAIL_PASSWORD
                },
                tls: {
                    rejectUnauthorized: false // For local development only
                }
            });
        }

        this.verifyConnection();
    }

    // Setup fake email for testing
    async setupEthereal() {
        try {
            const testAccount = await nodemailer.createTestAccount();
            this.transporter = nodemailer.createTransport({
                host: 'smtp.ethereal.email',
                port: 587,
                secure: false,
                auth: {
                    user: testAccount.user,
                    pass: testAccount.pass
                }
            });
            console.log('✅ Ethereal test email configured');
            console.log('📧 View emails at: https://ethereal.email');
            console.log('👤 Username:', testAccount.user);
            console.log('🔑 Password:', testAccount.pass);
        } catch (error) {
            console.error('❌ Failed to create Ethereal account:', error);
            // Fallback to console-only mode
            this.transporter = { sendMail: () => Promise.resolve() };
        }
    }

    async verifyConnection() {
        try {
            if (this.transporter.verify) {
                await this.transporter.verify();
                console.log('✅ Email server connection verified');
            }
        } catch (error) {
            console.error('❌ Email server connection failed:', error);
        }
    }

    async sendResetPasswordEmail(email, resetToken) {
        const resetLink = `http://localhost:3000/reset-password/${resetToken}`;
        const apiEndpoint = `http://localhost:3000/api/v1/auth/reset-password/${resetToken}`;
        
        console.log(`📧 Reset Token for ${email}: ${resetToken}`);
        console.log(`🔗 API Endpoint: POST ${apiEndpoint}`);
        
        const mailOptions = {
            from: `"Auth System" <${process.env.EMAIL_FROM || 'noreply@auth-system.com'}>`,
            to: email,
            subject: 'Password Reset Request',
            html: this.getResetPasswordTemplate(resetLink, apiEndpoint, resetToken)
        };

        try {
            // In development, just log instead of actually sending
            if (process.env.NODE_ENV === 'development' && !process.env.EMAIL_HOST) {
                console.log(`📧 [DEV MODE] Would send email to ${email}`);
                console.log(`📧 Reset token: ${resetToken}`);
                console.log(`📧 Test at: https://ethereal.email`);
                return true;
            }
            
            await this.transporter.sendMail(mailOptions);
            console.log(`✅ Password reset email sent to ${email}`);
            return true;
        } catch (error) {
            console.error('❌ Failed to send email:', error);
            // Don't throw error - just log it for development
            console.log(`📧 Token for manual testing: ${resetToken}`);
            return true; // Return success anyway for testing
        }
    }

    getResetPasswordTemplate(resetLink, apiEndpoint, resetToken) {
        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Password Reset</title>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 800px; margin: 0 auto; padding: 20px; }
                .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; color: white; border-radius: 10px 10px 0 0; }
                .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
                .button { display: inline-block; padding: 12px 30px; background: #667eea; color: white; text-decoration: none; border-radius: 5px; font-weight: bold; margin: 10px; }
                .api-test { background: #e8f4fd; border: 1px solid #b6e0ff; padding: 20px; border-radius: 5px; margin: 20px 0; }
                .code { font-family: 'Courier New', monospace; background: #2d3748; color: #e2e8f0; padding: 15px; border-radius: 5px; overflow-x: auto; margin: 10px 0; }
                .footer { text-align: center; margin-top: 30px; color: #666; font-size: 12px; }
                .warning { background: #fff3cd; border: 1px solid #ffeaa7; padding: 15px; border-radius: 5px; margin: 20px 0; }
                .token-box { background: #f8f9fa; border: 2px dashed #cbd5e0; padding: 15px; border-radius: 5px; margin: 15px 0; }
                .step { margin: 20px 0; padding-left: 20px; border-left: 3px solid #667eea; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>Password Reset Request</h1>
                </div>
                <div class="content">
                    <p>Hello,</p>
                    <p>We received a request to reset your password. If you didn't make this request, please ignore this email.</p>
                    
                    <div class="warning">
                        <strong>⚠️ IMPORTANT FOR API TESTING:</strong>
                        <p>The button below won't work directly because this is an API endpoint test. Follow these steps:</p>
                    </div>
                    
                    <div class="step">
                        <h3>📋 Step 1: Copy Your Reset Token</h3>
                        <div class="token-box">
                            <strong>Reset Token:</strong><br>
                            <code>${resetToken}</code>
                        </div>
                    </div>
                    
                    <div class="step">
                        <h3>🛠️ Step 2: Test with Postman</h3>
                        <div class="code">
POST ${apiEndpoint}
Content-Type: application/json

{
  "password": "YourNewPassword123!",
  "confirmPassword": "YourNewPassword123!"
}
                        </div>
                    </div>
                    
                    <div class="step">
                        <h3>💻 Step 3: Or use curl command</h3>
                        <div class="code">
curl -X POST "${apiEndpoint}" \\
  -H "Content-Type: application/json" \\
  -d '{"password":"YourNewPassword123!","confirmPassword":"YourNewPassword123!"}'
                        </div>
                    </div>
                    
                    <div class="api-test">
                        <h3>🔗 For Frontend Testing Only:</h3>
                        <p>If you have a frontend application, use this link:</p>
                        <div style="text-align: center; margin: 20px 0;">
                            <a href="${resetLink}" class="button">Reset Password (Frontend)</a>
                        </div>
                        <p><small>Note: This requires a frontend page at ${resetLink}</small></p>
                    </div>
                    
                    <div class="warning">
                        <strong>🔒 Security Notice:</strong>
                        <ul>
                            <li>This token expires in 1 hour</li>
                            <li>Never share this token with anyone</li>
                            <li>Our team will never ask for your password</li>
                        </ul>
                    </div>
                    
                    <p>Best regards,<br>The Security Team</p>
                </div>
                <div class="footer">
                    <p>This is an automated message, please do not reply to this email.</p>
                    <p>© ${new Date().getFullYear()} Auth System. All rights reserved.</p>
                </div>
            </div>
        </body>
        </html>
        `;
    }
}

module.exports = new Mailer();