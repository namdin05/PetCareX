import crypto from 'crypto';
import { transporter } from '../config/email.js';

export function generatePassword(length = 10) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = crypto.randomBytes(length);
    return Array.from(bytes, b => chars[b % chars.length]).join('');
}

export function sendEmail(to, subject, text) {
    return transporter.sendMail({
        from: `"PetCare Support" <${process.env.EMAIL_USER}>`,
        to,
        subject,
        text
    });
}
