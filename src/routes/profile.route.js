import express from 'express';
import * as accountModel from '../models/account.model.js';
import { HOME_BY_ROLE } from '../middlewares/auth.mdw.js';

const router = express.Router();


const MESSAGES = {
    updated: 'Cập nhật thông tin thành công.',
    password_changed: 'Đổi mật khẩu thành công.',
    wrong_password: 'Mật khẩu hiện tại không đúng.',
    password_mismatch: 'Mật khẩu xác nhận không khớp.',
    weak_password: 'Mật khẩu mới phải có ít nhất 6 ký tự.',
    email_taken: 'Email đã được sử dụng bởi tài khoản khác.'
};

router.get('/', async function (req, res) {
    const authUser = req.session.authUser;
    const profile = await accountModel.getProfile(authUser);
    res.render('vwAccounts/profile', {
        layout: authUser.role === 'customer' ? 'main' : 'staff',
        profile,
        isCustomer: authUser.role === 'customer',
        homeUrl: HOME_BY_ROLE[authUser.role],
        success: MESSAGES[req.query.success],
        error: MESSAGES[req.query.error]
    });
});

router.post('/update', async function (req, res) {
    const authUser = req.session.authUser;
    const email = (req.body.email || '').trim() || null;

    if (email && await accountModel.isEmailTaken(email, authUser.username)) {
        return res.redirect('/profile?error=email_taken');
    }

    const data = {
        full_name: req.body.full_name,
        email,
        phone_number: req.body.phone_number || null,
        gender: req.body.gender || null,
        date_of_birth: req.body.date_of_birth || null
    };
    if (authUser.role === 'customer') data.address = req.body.address || null;

    await accountModel.updateProfile(authUser, data);
    Object.assign(req.session.authUser, {
        full_name: data.full_name, email: data.email, phone_number: data.phone_number
    });
    res.redirect('/profile?success=updated');
});

router.post('/change-password', async function (req, res) {
    const { username } = req.session.authUser;
    const { current_password, new_password, confirm_password } = req.body;

    if (!await accountModel.verifyCredentials(username, current_password)) {
        return res.redirect('/profile?error=wrong_password');
    }
    if (!new_password || new_password.length < 6) return res.redirect('/profile?error=weak_password');
    if (new_password !== confirm_password) return res.redirect('/profile?error=password_mismatch');

    await accountModel.updatePassword(username, new_password);
    res.redirect('/profile?success=password_changed');
});

export default router;
