import bcrypt from 'bcryptjs';
import db from '../config/database.js';
import { ROLE_BY_POSITION } from '../middlewares/auth.mdw.js';

const BCRYPT_PREFIX = /^\$2[aby]\$\d{2}\$/;

export function hashPassword(plain) {
    return bcrypt.hashSync(plain, 10);
}

export function findUserByUsername(username) {
    return db('app_user').where('username', username).first();
}

export function findCustomer(username) {
    return db('customer').where('username', username).first();
}

export function findStaff(username) {
    return db('staff as s')
        .leftJoin('branch as b', 's.branch_id', 'b.branch_id')
        .where('s.username', username)
        .select('s.*', 'b.branch_name')
        .first();
}

/** Tìm tài khoản theo email (khách hàng trước, rồi nhân viên). */
export async function findAccountByEmail(email) {
    const customer = await db('customer').where('email', email).first();
    if (customer) return customer;
    return db('staff').where('email', email).first();
}

/**
 * Kiểm tra đăng nhập. Hỗ trợ cả mật khẩu bcrypt và mật khẩu dạng text cũ
 * (dữ liệu PetCareX trước đây); mật khẩu cũ được hash lại sau lần đăng nhập đúng.
 */
export async function verifyCredentials(usernameOrEmail, password) {
    let user = await findUserByUsername(usernameOrEmail);
    if (!user && usernameOrEmail.includes('@')) {
        const account = await findAccountByEmail(usernameOrEmail);
        if (account) user = await findUserByUsername(account.username);
    }
    if (!user || !password) return null;

    if (BCRYPT_PREFIX.test(user.password)) {
        return bcrypt.compareSync(password, user.password) ? user : null;
    }

    if (user.password === password) {
        await updatePassword(user.username, password);
        return user;
    }
    return null;
}

/** Dựng object lưu vào session.authUser */
export async function buildSessionUser(username) {
    const staff = await findStaff(username);
    if (staff) {
        if (staff.status !== 'active') return null;   // tài khoản nhân viên đã bị khoá
        return {
            username: staff.username,
            full_name: staff.full_name,
            email: staff.email,
            phone_number: staff.phone_number,
            position: staff.position,
            role: ROLE_BY_POSITION[staff.position],
            branch_id: staff.branch_id,
            branch_name: staff.branch_name
        };
    }

    const customer = await findCustomer(username);
    if (customer) {
        return {
            username: customer.username,
            full_name: customer.full_name,
            email: customer.email,
            phone_number: customer.phone_number,
            membership_level: customer.membership_level,
            role: 'customer'
        };
    }
    return null;
}

export function registerCustomer(username, password, customer) {
    return db.transaction(async trx => {
        await trx('app_user').insert({ username, password: hashPassword(password) });
        await trx('customer').insert({ ...customer, username });
    });
}

export function updatePassword(username, plainPassword) {
    return db('app_user').where('username', username).update({ password: hashPassword(plainPassword) });
}

/** Thông tin hồ sơ đầy đủ theo vai trò */
export async function getProfile(sessionUser) {
    if (sessionUser.role === 'customer') return findCustomer(sessionUser.username);
    return findStaff(sessionUser.username);
}

export function updateProfile(sessionUser, data) {
    const table = sessionUser.role === 'customer' ? 'customer' : 'staff';
    return db(table).where('username', sessionUser.username).update(data);
}

export async function isEmailTaken(email, exceptUsername = null) {
    const q1 = db('customer').where('email', email);
    const q2 = db('staff').where('email', email);
    if (exceptUsername) {
        q1.whereNot('username', exceptUsername);
        q2.whereNot('username', exceptUsername);
    }
    const [c, s] = await Promise.all([q1.first(), q2.first()]);
    return Boolean(c || s);
}
