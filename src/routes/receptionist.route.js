import express from 'express';
import * as apptModel from '../models/appointment.model.js';
import * as invoiceModel from '../models/invoice.model.js';
import * as staffModel from '../models/staff.model.js';
import * as serviceModel from '../models/service.model.js';
import * as petModel from '../models/pet.model.js';
import { getPaging, buildPagination } from './_paging.js';

const router = express.Router();
router.use((req, res, next) => {
    res.locals.layout = 'staff';
    next();
});

const branchOf = req => req.session.authUser.branch_id;
const me = req => req.session.authUser.username;

const MESSAGES = {
    created: 'Đã tạo lịch hẹn.',
    updated: 'Đã cập nhật lịch hẹn.',
    assigned: 'Đã nhận xử lý hoá đơn.',
    assign_failed: 'Hoá đơn đã có nhân viên khác nhận.',
    paid: 'Đã xác nhận thanh toán.',
    pay_failed: 'Không thể cập nhật hoá đơn này.',
    not_found: 'Không tìm thấy lịch hẹn.'
};

function statusCounts(rows) {
    const out = {};
    for (const r of rows) out[r.status] = Number(r.total);
    return out;
}

/* ================= DASHBOARD ================= */
router.get('/', async (req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const [todayRows, allRows, unassigned] = await Promise.all([
        apptModel.countByStatus(branchOf(req), today),
        apptModel.countByStatus(branchOf(req)),
        invoiceModel.getUnassigned(branchOf(req))
    ]);
    const todayCounts = statusCounts(todayRows);
    const allCounts = statusCounts(allRows);
    const todayList = await apptModel.findPage({ branchId: branchOf(req), date: today, limit: 20, offset: 0 });
    res.render('vwReceptionist/dashboard', {
        todayAppointments: Object.values(todayCounts).reduce((a, b) => a + b, 0),
        pendingAppointments: allCounts.Scheduled || 0,
        completedToday: (todayCounts.Completed || 0) + (todayCounts['Need re-exam'] || 0),
        pendingInvoices: unassigned.length,
        todayList
    });
});

/* ================= LỊCH HẸN ================= */
router.get('/appointments', async (req, res) => {
    const { page, limit, offset } = getPaging(req);
    const status = apptModel.STATUSES.includes(req.query.status) ? req.query.status : null;
    const opts = {
        branchId: branchOf(req),
        status,
        // Mặc định chỉ hiện các lịch còn cần xử lý
        excludeStatuses: status || req.query.all ? null : ['Completed', 'Cancelled'],
        date: req.query.date || null,
        keyword: (req.query.keyword || '').trim(),
        field: req.query.field
    };
    const [appointments, total] = await Promise.all([
        apptModel.findPage({ ...opts, limit, offset }),
        apptModel.count(opts)
    ]);
    res.render('vwReceptionist/appointments', {
        appointments,
        pagination: buildPagination(req, page, limit, total),
        statuses: apptModel.STATUSES,
        query: req.query,
        success: MESSAGES[req.query.success],
        error: MESSAGES[req.query.error]
    });
});

async function renderCreate(req, res, extra = {}) {
    const keyword = (req.query.keyword || '').trim();
    const [pets, services, doctors] = await Promise.all([
        keyword ? petModel.searchPets(keyword) : [],
        serviceModel.getServicesByBranch(branchOf(req)),
        staffModel.getDoctorsByBranch(branchOf(req))
    ]);
    // Khi POST lỗi, pet_id lấy từ form (req.query trong Express 5 không ghi đè được)
    const petId = extra.form?.pet_id || req.query.pet_id;
    const selectedPet = petId ? await petModel.getPetProfile(petId) : null;
    res.render('vwReceptionist/create-appointment', {
        keyword, pets, searched: Boolean(keyword), selectedPet, services, doctors,
        today: new Date().toISOString().slice(0, 10),
        ...extra
    });
}

router.get('/create-appointment', (req, res) => res.redirect('/receptionist/appointments/new'));
router.get('/appointments/new', (req, res) => renderCreate(req, res));

router.post('/appointments/new', async (req, res) => {
    const { pet_id, appointment_date, appointment_time, staff_username, note } = req.body;
    let services = req.body.services || [];
    if (!Array.isArray(services)) services = [services];

    try {
        const pet = await petModel.getPetById(pet_id);
        if (!pet) throw new Error('Vui lòng chọn thú cưng.');
        if (!services.length) throw new Error('Vui lòng chọn ít nhất một dịch vụ.');
        if (!appointment_date || !appointment_time) throw new Error('Vui lòng chọn ngày giờ hẹn.');

        await apptModel.createAppointment({
            pet_id: pet.pet_id,
            username: pet.owner_username,
            branch_id: branchOf(req),
            staff_username: staff_username || null,
            appointment_date,
            appointment_time,
            note: note || null,
            status: staff_username ? 'Confirmed' : 'Scheduled'
        }, services);
        res.redirect('/receptionist/appointments?success=created');
    } catch (err) {
        const message = err.constraint === 'ux_appointment_doctor_slot'
            ? 'Bác sĩ đã có lịch vào thời gian này.' : err.message;
        await renderCreate(req, res, { error: message, form: req.body });
    }
});

async function loadBranchAppointment(req) {
    const appt = await apptModel.getById(req.params.id);
    return appt && appt.branch_id === branchOf(req) ? appt : null;
}

router.get('/appointments/:id/edit', async (req, res) => {
    const appointment = await loadBranchAppointment(req);
    if (!appointment) return res.redirect('/receptionist/appointments?error=not_found');
    const [doctors, services] = await Promise.all([
        staffModel.getDoctorsByBranch(branchOf(req)),
        apptModel.getServices(appointment.appointment_id)
    ]);
    res.render('vwReceptionist/edit-appointment', { appointment, doctors, services, error: req.query.error });
});

router.post('/appointments/:id/edit', async (req, res) => {
    const appointment = await loadBranchAppointment(req);
    if (!appointment) return res.redirect('/receptionist/appointments?error=not_found');
    if (!['Scheduled', 'Confirmed'].includes(appointment.status)) {
        return res.redirect('/receptionist/appointments?error=not_found');
    }

    const action = req.body.action;
    const data = action === 'cancel'
        ? { status: 'Cancelled' }
        : {
            staff_username: req.body.staff_username || null,
            appointment_date: req.body.appointment_date || appointment.appointment_date,
            appointment_time: req.body.appointment_time || appointment.appointment_time,
            status: req.body.staff_username ? 'Confirmed' : 'Scheduled'
        };
    try {
        await apptModel.update(appointment.appointment_id, data);
        res.redirect('/receptionist/appointments?success=updated');
    } catch (err) {
        const message = err.constraint === 'ux_appointment_doctor_slot'
            ? 'Bác sĩ đã có lịch vào thời gian này.' : err.message;
        res.redirect(`/receptionist/appointments/${appointment.appointment_id}/edit?error=${encodeURIComponent(message)}`);
    }
});

/* ================= HOÁ ĐƠN ================= */
router.get('/invoice', (req, res) => res.redirect('/receptionist/invoices'));

router.get('/invoices', async (req, res) => {
    const [pendingInvoices, myInvoices] = await Promise.all([
        invoiceModel.getUnassigned(branchOf(req)),
        invoiceModel.getByStaff(me(req))
    ]);
    res.render('vwReceptionist/invoice', {
        pendingInvoices,
        myInvoices,
        paymentMethods: invoiceModel.PAYMENT_METHODS,
        success: MESSAGES[req.query.success],
        error: MESSAGES[req.query.error]
    });
});

router.get('/invoices/:id', async (req, res, next) => {
    const invoice = await invoiceModel.getDetail(req.params.id);
    if (!invoice || invoice.branch_id !== branchOf(req)) return next();
    res.render('vwShared/invoice-detail', { invoice, backUrl: '/receptionist/invoices' });
});

router.post('/invoices/:id/assign', async (req, res) => {
    const ok = await invoiceModel.assignToStaff(req.params.id, me(req));
    res.redirect(`/receptionist/invoices?${ok ? 'success=assigned' : 'error=assign_failed'}`);
});

router.post('/invoices/:id/payment', async (req, res) => {
    const invoice = await invoiceModel.getDetail(req.params.id);
    if (!invoice || invoice.staff_username !== me(req)) {
        return res.redirect('/receptionist/invoices?error=pay_failed');
    }
    const discount = Math.max(Number(req.body.discount) || 0, 0);
    const ok = await invoiceModel.updatePending(invoice.invoice_id, {
        discount: Math.min(discount, Number(invoice.total_price)),
        payment_method: invoiceModel.PAYMENT_METHODS.includes(req.body.payment_method) ? req.body.payment_method : 'Cash',
        payment_status: 'Paid'
    });
    res.redirect(`/receptionist/invoices?${ok ? 'success=paid' : 'error=pay_failed'}`);
});

export default router;
