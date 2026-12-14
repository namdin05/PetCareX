import express from 'express';
import * as branchModel from '../models/branch.model.js';
import * as customerModel from '../models/customer.model.js';
import * as staffModel from '../models/staff.model.js';
import * as apptModel from '../models/appointment.model.js';
import * as serviceModel from '../models/service.model.js';
import * as invoiceModel from '../models/invoice.model.js';
import * as statModel from '../models/statistic.model.js';
import * as petModel from '../models/pet.model.js';
import * as accountModel from '../models/account.model.js';
import * as inventory from '../models/inventory.model.js';
import { getPaging, buildPagination } from './_paging.js';

const router = express.Router();
router.use((req, res, next) => {
    res.locals.layout = 'staff';
    next();
});

const branchOf = req => req.session.authUser.branch_id;

const MESSAGES = {
    added: 'Đã thêm mới.',
    updated: 'Đã cập nhật.',
    not_found: 'Không tìm thấy dữ liệu.'
};

function toMap(rows, key) {
    const out = {};
    for (const r of rows) out[r[key]] = Number(r.total);
    return out;
}

/* ================= DASHBOARD ================= */
router.get('/', async (req, res) => {
    const year = new Date().getFullYear();
    const today = new Date().toISOString().slice(0, 10);
    const [branch, staffRows, todayRows, allRows, summary, monthly, lowStock] = await Promise.all([
        branchModel.findBranchById(branchOf(req)),
        staffModel.countByPosition(branchOf(req)),
        apptModel.countByStatus(branchOf(req), today),
        apptModel.countByStatus(branchOf(req)),
        statModel.getSummary(branchOf(req), year),
        statModel.getRevenueByMonth(branchOf(req), year),
        inventory.getLowStock(10)
    ]);
    const staffCounts = toMap(staffRows, 'position');
    const todayCounts = toMap(todayRows, 'status');
    res.render('vwManager/dashboard', {
        branch,
        year,
        staffTotal: Object.values(staffCounts).reduce((a, b) => a + b, 0),
        doctorCount: staffCounts.Doctor || 0,
        todayAppointments: Object.values(todayCounts).reduce((a, b) => a + b, 0),
        waitingAppointments: toMap(allRows, 'status').Scheduled || 0,
        summary,
        monthly,
        lowStock: lowStock.slice(0, 5)
    });
});

/* ================= KHÁCH HÀNG ================= */
router.get('/customers', async (req, res) => {
    const { page, limit, offset } = getPaging(req);
    const opts = { field: req.query.field, keyword: (req.query.keyword || '').trim() };
    const [customers, total] = await Promise.all([
        customerModel.findPage({ ...opts, limit, offset }),
        customerModel.count(opts)
    ]);
    res.render('vwManager/customer', {
        customers, query: req.query, pagination: buildPagination(req, page, limit, total)
    });
});

router.get('/customers/:username', async (req, res, next) => {
    const customer = await customerModel.findByUsername(req.params.username);
    if (!customer) return next();
    const [pets, appointments, invoices] = await Promise.all([
        petModel.getPetsByOwner(customer.username),
        apptModel.getByCustomer(customer.username),
        invoiceModel.getByCustomer(customer.username)
    ]);
    res.render('vwManager/customer-detail', { customer, pets, appointments, invoices });
});

/* ================= NHÂN VIÊN ================= */
router.get('/staffs', async (req, res) => {
    const { page, limit, offset } = getPaging(req);
    const position = staffModel.POSITIONS.includes(req.query.position) ? req.query.position : null;
    const opts = { branchId: branchOf(req), position, field: req.query.field, keyword: (req.query.keyword || '').trim() };
    const [staffs, total] = await Promise.all([
        staffModel.findPage({ ...opts, limit, offset }),
        staffModel.count(opts)
    ]);
    res.render('vwManager/staff', {
        staffs,
        positions: staffModel.POSITIONS,
        query: req.query,
        pagination: buildPagination(req, page, limit, total),
        success: MESSAGES[req.query.success]
    });
});

function staffFromBody(b) {
    return {
        full_name: b.full_name,
        email: b.email || null,
        phone_number: b.phone_number || null,
        gender: b.gender || null,
        date_of_birth: b.date_of_birth || null,
        position: b.position,
        specialization: b.position === 'Doctor' ? (b.specialization || null) : null,
        salary: b.salary || null,
        status: b.status === 'inactive' ? 'inactive' : 'active'
    };
}

router.get('/staffs/add', (req, res) => {
    res.render('vwManager/staff-form', { staff: { status: 'active' }, positions: staffModel.POSITIONS, isAdd: true });
});

router.post('/staffs/add', async (req, res) => {
    const { username, password } = req.body;
    const staff = staffFromBody(req.body);
    const fail = error => res.render('vwManager/staff-form', {
        staff: { ...staff, username }, positions: staffModel.POSITIONS, isAdd: true, error
    });

    if (!/^[a-zA-Z0-9_.]{3,50}$/.test(username || '')) return fail('Tên đăng nhập không hợp lệ.');
    if (!password || password.length < 6) return fail('Mật khẩu phải có ít nhất 6 ký tự.');
    if (!staffModel.POSITIONS.includes(staff.position)) return fail('Chức vụ không hợp lệ.');
    if (await accountModel.findUserByUsername(username)) return fail('Tên đăng nhập đã tồn tại.');
    if (staff.email && await accountModel.isEmailTaken(staff.email)) return fail('Email đã được sử dụng.');

    await staffModel.addStaff(username, password, { ...staff, branch_id: branchOf(req) });
    res.redirect('/manager/staffs?success=added');
});

async function loadBranchStaff(req) {
    const staff = await staffModel.findByUsername(req.params.username);
    return staff && staff.branch_id === branchOf(req) ? staff : null;
}

router.get('/staffs/:username/edit', async (req, res, next) => {
    const staff = await loadBranchStaff(req);
    if (!staff) return next();
    res.render('vwManager/staff-form', { staff, positions: staffModel.POSITIONS, isAdd: false });
});

router.post('/staffs/:username/edit', async (req, res, next) => {
    const current = await loadBranchStaff(req);
    if (!current) return next();
    const staff = staffFromBody(req.body);
    const fail = error => res.render('vwManager/staff-form', {
        staff: { ...staff, username: current.username }, positions: staffModel.POSITIONS, isAdd: false, error
    });

    if (!staffModel.POSITIONS.includes(staff.position)) return fail('Chức vụ không hợp lệ.');
    if (current.username === req.session.authUser.username &&
        (staff.position !== 'Branch Manager' || staff.status !== 'active')) {
        return fail('Bạn không thể tự đổi chức vụ hoặc khoá tài khoản của chính mình.');
    }
    if (staff.email && await accountModel.isEmailTaken(staff.email, current.username)) {
        return fail('Email đã được sử dụng.');
    }
    if (req.body.new_password) {
        if (req.body.new_password.length < 6) return fail('Mật khẩu mới phải có ít nhất 6 ký tự.');
        await accountModel.updatePassword(current.username, req.body.new_password);
    }
    await staffModel.updateStaff(current.username, branchOf(req), staff);
    res.redirect('/manager/staffs?success=updated');
});

/* ================= LỊCH HẸN ================= */
router.get('/appointments', async (req, res) => {
    const { page, limit, offset } = getPaging(req);
    const opts = {
        branchId: branchOf(req),
        status: apptModel.STATUSES.includes(req.query.status) ? req.query.status : null,
        date: req.query.date || null,
        field: req.query.field,
        keyword: (req.query.keyword || '').trim()
    };
    const [appointments, total, statusRows] = await Promise.all([
        apptModel.findPage({ ...opts, limit, offset }),
        apptModel.count(opts),
        apptModel.countByStatus(branchOf(req))
    ]);
    res.render('vwManager/appointment', {
        appointments,
        statuses: apptModel.STATUSES,
        counts: toMap(statusRows, 'status'),
        query: req.query,
        pagination: buildPagination(req, page, limit, total),
        success: MESSAGES[req.query.success],
        error: req.query.error
    });
});

router.get('/appointments/:id', async (req, res, next) => {
    const appointment = await apptModel.getById(req.params.id);
    if (!appointment || appointment.branch_id !== branchOf(req)) return next();
    const [services, doctors] = await Promise.all([
        apptModel.getServices(appointment.appointment_id),
        staffModel.getDoctorsByBranch(branchOf(req))
    ]);
    res.render('vwManager/appointment-detail', { appointment, services, doctors, error: req.query.error });
});

router.post('/appointments/:id', async (req, res, next) => {
    const appointment = await apptModel.getById(req.params.id);
    if (!appointment || appointment.branch_id !== branchOf(req)) return next();
    if (!['Scheduled', 'Confirmed'].includes(appointment.status)) {
        return res.redirect(`/manager/appointments/${appointment.appointment_id}?error=${encodeURIComponent('Lịch hẹn đã kết thúc, không thể sửa.')}`);
    }
    const status = ['Scheduled', 'Confirmed', 'Cancelled'].includes(req.body.status) ? req.body.status : appointment.status;
    try {
        await apptModel.update(appointment.appointment_id, {
            staff_username: req.body.staff_username || null,
            status: status === 'Confirmed' && !req.body.staff_username ? 'Scheduled' : status
        });
        res.redirect('/manager/appointments?success=updated');
    } catch (err) {
        const message = err.constraint === 'ux_appointment_doctor_slot' ? 'Bác sĩ đã có lịch vào thời gian này.' : err.message;
        res.redirect(`/manager/appointments/${appointment.appointment_id}?error=${encodeURIComponent(message)}`);
    }
});

/* ================= DỊCH VỤ ================= */
router.get('/services', async (req, res) => {
    const keyword = (req.query.keyword || '').trim();
    const services = await serviceModel.getServicesForBranch(branchOf(req), keyword);
    res.render('vwManager/service', {
        services, keyword, success: MESSAGES[req.query.success], error: req.query.error
    });
});

function serviceFromBody(b) {
    return {
        service_name: (b.service_name || '').trim(),
        description: b.description || null,
        base_price: Number(b.base_price) || 0
    };
}

router.post('/services/add', async (req, res) => {
    if (!serviceFromBody(req.body).service_name) {
        return res.redirect(`/manager/services?error=${encodeURIComponent('Vui lòng nhập tên dịch vụ.')}`);
    }
    try {
        await serviceModel.addService(serviceFromBody(req.body), branchOf(req));
        res.redirect('/manager/services?success=added');
    } catch (err) {
        res.redirect(`/manager/services?error=${encodeURIComponent(err.code === '23505' ? 'Tên dịch vụ đã tồn tại.' : err.message)}`);
    }
});

router.post('/services/:id/edit', async (req, res) => {
    if (!serviceFromBody(req.body).service_name) {
        return res.redirect(`/manager/services?error=${encodeURIComponent('Vui lòng nhập tên dịch vụ.')}`);
    }
    try {
        await serviceModel.updateService(req.params.id, serviceFromBody(req.body));
        res.redirect('/manager/services?success=updated');
    } catch (err) {
        res.redirect(`/manager/services?error=${encodeURIComponent(err.code === '23505' ? 'Tên dịch vụ đã tồn tại.' : err.message)}`);
    }
});

router.post('/services/:id/toggle', async (req, res) => {
    await serviceModel.setOffered(branchOf(req), req.params.id, req.body.offered === '1');
    res.redirect('/manager/services?success=updated');
});

/* ================= HOÁ ĐƠN ================= */
router.get('/invoices', async (req, res) => {
    const { page, limit, offset } = getPaging(req);
    const opts = {
        branchId: branchOf(req),
        status: ['Pending', 'Paid', 'Cancelled'].includes(req.query.status) ? req.query.status : null,
        type: req.query.type,
        keyword: (req.query.keyword || '').trim()
    };
    const [invoices, total] = await Promise.all([
        invoiceModel.findPage({ ...opts, limit, offset }),
        invoiceModel.count(opts)
    ]);
    res.render('vwManager/invoice', {
        invoices, query: req.query, pagination: buildPagination(req, page, limit, total),
        success: MESSAGES[req.query.success], error: req.query.error
    });
});

router.get('/invoices/:id', async (req, res, next) => {
    const invoice = await invoiceModel.getDetail(req.params.id);
    if (!invoice || invoice.branch_id !== branchOf(req)) return next();
    res.render('vwShared/invoice-detail', {
        invoice, backUrl: '/manager/invoices', canEdit: invoice.payment_status === 'Pending',
        paymentMethods: invoiceModel.PAYMENT_METHODS,
        editAction: `/manager/invoices/${invoice.invoice_id}`
    });
});

router.post('/invoices/:id', async (req, res, next) => {
    const invoice = await invoiceModel.getDetail(req.params.id);
    if (!invoice || invoice.branch_id !== branchOf(req)) return next();

    const status = ['Pending', 'Paid', 'Cancelled'].includes(req.body.payment_status) ? req.body.payment_status : 'Pending';
    const discount = Math.min(Math.max(Number(req.body.discount) || 0, 0), Number(invoice.total_price));
    const ok = await invoiceModel.updatePending(invoice.invoice_id, {
        discount,
        payment_method: invoiceModel.PAYMENT_METHODS.includes(req.body.payment_method) ? req.body.payment_method : null,
        payment_status: status
    });
    res.redirect(ok ? '/manager/invoices?success=updated'
        : `/manager/invoices?error=${encodeURIComponent('Chỉ sửa được hoá đơn đang chờ thanh toán.')}`);
});

/* ================= DOANH THU ================= */
router.get('/revenue', async (req, res) => {
    const year = parseInt(req.query.year, 10) || new Date().getFullYear();
    const branchId = branchOf(req);
    const [summary, monthlyRevenue, revenueByService, revenueByDoctor, years] = await Promise.all([
        statModel.getSummary(branchId, year),
        statModel.getRevenueByMonth(branchId, year),
        statModel.getRevenueByService(branchId, year),
        statModel.getRevenueByDoctor(branchId, year),
        statModel.getAvailableYears(branchId)
    ]);

    if (req.query.export === 'csv') {
        const rows = [
            ['Loại', 'Hạng mục', 'Số lượng', 'Doanh thu (VND)'],
            ...monthlyRevenue.map(m => ['Tháng', `Tháng ${m.month}/${year}`, m.total_invoices, m.total_revenue]),
            ...revenueByService.map(s => ['Dịch vụ', s.service_name, s.times_used, s.revenue]),
            ...revenueByDoctor.map(d => ['Bác sĩ', d.doctor_name, d.total_invoices, d.total_revenue])
        ];
        const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="doanh-thu-${year}.csv"`);
        return res.send('﻿' + csv);
    }

    res.render('vwManager/revenue', {
        year, years, summary, monthlyRevenue, revenueByService, revenueByDoctor
    });
});

export default router;
