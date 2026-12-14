import express from 'express';
import * as accountModel from '../models/account.model.js';
import * as serviceModel from '../models/service.model.js';
import * as staffModel from '../models/staff.model.js';
import * as branchModel from '../models/branch.model.js';
import { generatePassword, sendEmail } from '../models/email.model.js';
import { HOME_BY_ROLE } from '../middlewares/auth.mdw.js';

const router = express.Router();

router.get('/', async function (req, res) {
    const [services, doctors, branches] = await Promise.all([
        serviceModel.getAllServices(),
        staffModel.getAllDoctors(),
        branchModel.getAllBranches()
    ]);
    res.render('vwAccounts/home', { services, doctors, branches });
});

/* ================= ĐĂNG NHẬP ================= */
router.get('/signin', function (req, res) {
    if (req.session.isAuth && req.session.authUser) {
        return res.redirect(HOME_BY_ROLE[req.session.authUser.role] || '/');
    }
    res.render('vwAccounts/signin', {
        success: req.query.success ? 'Đăng ký thành công! Vui lòng đăng nhập.' : null,
        info: req.query.reset ? 'Nếu email tồn tại, mật khẩu mới đã được gửi tới hộp thư của bạn.' : null
    });
});

router.post('/signin', async function (req, res) {
    const username = (req.body.username || '').trim();
    const user = await accountModel.verifyCredentials(username, req.body.password);
    const authUser = user ? await accountModel.buildSessionUser(user.username) : null;

    if (!authUser) {
        return res.render('vwAccounts/signin', { error: 'Sai tên đăng nhập hoặc mật khẩu', username });
    }

    const retUrl = req.session.retUrl;
    req.session.regenerate(err => {
        if (err) throw err;
        req.session.isAuth = true;
        req.session.authUser = authUser;
        res.redirect(retUrl || HOME_BY_ROLE[authUser.role] || '/');
    });
});

router.post('/signout', function (req, res) {
    req.session.destroy(() => res.redirect('/'));
});

/* ================= ĐĂNG KÝ (khách hàng) ================= */
router.get('/signup', function (req, res) {
    res.render('vwAccounts/signup');
});

router.post('/signup', async function (req, res) {
    const { username, email, password, confirm_password, name, phone, gender, dob, cccd } = req.body;
    const form = { username, email, name, phone, gender, dob, cccd };
    const fail = (error) => res.render('vwAccounts/signup', { error, form });

    if (!/^[a-zA-Z0-9_.]{3,50}$/.test(username || '')) {
        return fail('Tên đăng nhập 3-50 ký tự, chỉ gồm chữ, số, dấu chấm hoặc gạch dưới.');
    }
    if (!password || password.length < 6) return fail('Mật khẩu phải có ít nhất 6 ký tự.');
    if (confirm_password !== undefined && password !== confirm_password) return fail('Mật khẩu xác nhận không khớp.');
    if (await accountModel.findUserByUsername(username)) return fail('Tên đăng nhập đã tồn tại!');
    if (email && await accountModel.isEmailTaken(email)) return fail('Email đã được sử dụng!');

    try {
        await accountModel.registerCustomer(username, password, {
            full_name: name,
            email: email || null,
            phone_number: phone || null,
            gender: gender === 'Nữ' || gender === 'F' ? 'F' : 'M',
            date_of_birth: dob || null,
            cccd: cccd || null,
            membership_level: 'Basic'
        });
        res.redirect('/signin?success=true');
    } catch (err) {
        console.error('Lỗi đăng ký:', err);
        fail('Đã có lỗi xảy ra. Vui lòng kiểm tra lại thông tin (CCCD có thể đã được đăng ký).');
    }
});

/* ================= QUÊN MẬT KHẨU ================= */
router.get('/forgot-password', function (req, res) {
    res.render('vwAccounts/forgot-password');
});

router.post('/forgot-password', async function (req, res) {
    const email = (req.body.email || '').trim();
    const account = email ? await accountModel.findAccountByEmail(email) : null;

    if (account) {
        const newPassword = generatePassword();
        try {
            await sendEmail(email, 'PetCare - Mật khẩu mới',
                `Xin chào ${account.full_name},\n\nMật khẩu mới của tài khoản "${account.username}" là: ${newPassword}\n` +
                'Vui lòng đổi mật khẩu sau khi đăng nhập.\n\nPetCare');
            await accountModel.updatePassword(account.username, newPassword);
        } catch (err) {
            console.error('Không gửi được email đặt lại mật khẩu:', err.message);
            return res.render('vwAccounts/forgot-password', {
                error: 'Không gửi được email lúc này. Vui lòng thử lại sau.'
            });
        }
    }
    // Không tiết lộ email có tồn tại hay không
    res.redirect('/signin?reset=true');
});

export default router;
