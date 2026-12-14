import express from 'express';
import * as petModel from '../models/pet.model.js';
import * as apptModel from '../models/appointment.model.js';
import * as serviceModel from '../models/service.model.js';
import * as staffModel from '../models/staff.model.js';
import * as branchModel from '../models/branch.model.js';
import * as examModel from '../models/examination.model.js';
import * as invoiceModel from '../models/invoice.model.js';
import * as inventoryModel from '../models/inventory.model.js';
import * as customerModel from '../models/customer.model.js';

const router = express.Router();
const me = req => req.session.authUser.username;

const MESSAGES = {
    added: 'Đã thêm thú cưng.',
    updated: 'Đã cập nhật thông tin thú cưng.',
    deleted: 'Đã xoá thú cưng.',
    in_use: 'Không thể xoá thú cưng đã có lịch hẹn hoặc hồ sơ khám.',
    booked: '🎉 Đặt lịch thành công! Phòng khám sẽ xác nhận lịch hẹn sớm.',
    cancelled: 'Đã huỷ lịch hẹn.',
    cannot_cancel: 'Không thể huỷ lịch hẹn này.',
    paid: 'Thanh toán thành công. Cảm ơn bạn!',
    pay_failed: 'Không thể thanh toán hoá đơn này.',
    purchased: 'Mua hàng thành công!'
};

/* ================= TRANG CHỦ ================= */
router.get('/', async (req, res) => {
    const [pets, upcoming, loyalty] = await Promise.all([
        petModel.getPetsByOwner(me(req)),
        apptModel.getByCustomer(me(req), 'upcoming'),
        customerModel.getLoyalty(me(req))
    ]);
    res.render('vwCustomer/home', { pets, upcoming: upcoming.slice(0, 5), loyalty });
});

/* ================= THÚ CƯNG ================= */
function petFromBody(body) {
    return {
        name: body.name,
        species: body.species,
        breed: body.breed || null,
        sex: body.sex || null,
        day_born: body.day_born || null,
        weight: body.weight || null,
        notes: body.notes || null
    };
}

router.get('/pets', async (req, res) => {
    const pets = await petModel.getPetsByOwner(me(req));
    res.render('vwCustomer/pets', {
        pets,
        success: MESSAGES[req.query.success],
        error: MESSAGES[req.query.error]
    });
});

router.get('/pets/add', (req, res) => {
    res.render('vwCustomer/pet-form', { pet: {}, isAdd: true });
});

router.post('/pets/add', async (req, res) => {
    await petModel.addPet({ ...petFromBody(req.body), owner_username: me(req) });
    res.redirect('/customer/pets?success=added');
});

router.get('/pets/:id/edit', async (req, res, next) => {
    const pet = await petModel.getOwnedPet(req.params.id, me(req));
    if (!pet) return next();
    res.render('vwCustomer/pet-form', { pet, isAdd: false });
});

router.post('/pets/:id/edit', async (req, res) => {
    await petModel.updatePet(req.params.id, me(req), petFromBody(req.body));
    res.redirect('/customer/pets?success=updated');
});

router.post('/pets/:id/delete', async (req, res) => {
    const ok = await petModel.deletePet(req.params.id, me(req));
    res.redirect(`/customer/pets?${ok ? 'success=deleted' : 'error=in_use'}`);
});

router.get('/pets/:id/history', async (req, res, next) => {
    const pet = await petModel.getOwnedPet(req.params.id, me(req));
    if (!pet) return next();
    const data = await petModel.getPetHistory(pet.pet_id);
    res.render('vwCustomer/pet-history', data);
});

/* ================= LỊCH HẸN ================= */
router.get('/appointments', async (req, res) => {
    const filter = ['upcoming', 'past'].includes(req.query.filter) ? req.query.filter : 'all';
    const appointments = await apptModel.getByCustomer(me(req), filter);
    res.render('vwCustomer/appointments', {
        appointments,
        filter,
        success: MESSAGES[req.query.success],
        error: MESSAGES[req.query.error]
    });
});

async function renderBooking(res, req, extra = {}) {
    const [branches, pets] = await Promise.all([
        branchModel.getAllBranches(),
        petModel.getPetsByOwner(me(req))
    ]);
    res.render('vwCustomer/appointment', {
        branches, pets, today: new Date().toISOString().slice(0, 10), ...extra
    });
}

router.get('/appointment', (req, res) => res.redirect('/customer/appointments/new'));

router.get('/appointments/new', (req, res) => renderBooking(res, req));

router.post('/appointments/new', async (req, res) => {
    const { pet_id, branch_id, date, time, staff_username, note } = req.body;
    let services = req.body.services || [];
    if (typeof services === 'string') {
        services = services.startsWith('[') ? JSON.parse(services).map(s => s.service_id ?? s) : [services];
    }
    const form = req.body;

    try {
        const pet = await petModel.getOwnedPet(pet_id, me(req));
        if (!pet) throw new Error('Vui lòng chọn thú cưng của bạn.');
        if (!branch_id) throw new Error('Vui lòng chọn chi nhánh.');
        if (!services.length) throw new Error('Vui lòng chọn ít nhất một dịch vụ.');
        if (!date || !time) throw new Error('Vui lòng chọn ngày và giờ hẹn.');
        if (new Date(`${date}T${time}`) < new Date()) throw new Error('Thời gian hẹn phải ở tương lai.');

        await apptModel.createAppointment({
            pet_id: pet.pet_id,
            branch_id,
            staff_username: staff_username || null,
            appointment_date: date,
            appointment_time: time,
            note: note || null,
            username: me(req),
            status: 'Scheduled'
        }, services);
        res.redirect('/customer/appointments?success=booked');
    } catch (err) {
        const message = err.constraint === 'ux_appointment_doctor_slot'
            ? 'Bác sĩ đã có lịch vào thời gian này, vui lòng chọn giờ khác.'
            : err.message;
        await renderBooking(res, req, { error: message, form });
    }
});

router.get('/appointments/:id', async (req, res, next) => {
    const appointment = await apptModel.getById(req.params.id);
    if (!appointment || appointment.username !== me(req)) return next();

    const [services, exam] = await Promise.all([
        apptModel.getServices(appointment.appointment_id),
        examModel.getByAppointment(appointment.appointment_id)
    ]);
    const medicines = exam ? await examModel.getPrescriptionItems(exam.examination_id) : [];
    res.render('vwCustomer/appointment-detail', {
        appointment, services, exam, medicines,
        paymentMethods: invoiceModel.PAYMENT_METHODS
    });
});

router.post('/appointments/:id/cancel', async (req, res) => {
    const ok = await apptModel.cancelByCustomer(req.params.id, me(req));
    res.redirect(`/customer/appointments?${ok ? 'success=cancelled' : 'error=cannot_cancel'}`);
});

/* JSON cho form đặt lịch */
router.get('/branch/:id/services', async (req, res) => {
    res.json(await serviceModel.getServicesByBranch(req.params.id));
});

router.get('/branch/:id/doctors', async (req, res) => {
    res.json(await staffModel.getDoctorsByBranch(req.params.id));
});

/* ================= HOÁ ĐƠN ================= */
router.get('/invoices', async (req, res) => {
    const invoices = await invoiceModel.getByCustomer(me(req));
    res.render('vwCustomer/invoices', {
        invoices,
        paymentMethods: invoiceModel.PAYMENT_METHODS,
        success: MESSAGES[req.query.success],
        error: MESSAGES[req.query.error]
    });
});

router.post('/invoices/:id/pay', async (req, res) => {
    const method = invoiceModel.PAYMENT_METHODS.includes(req.body.payment_method) ? req.body.payment_method : 'Card';
    const ok = await invoiceModel.payByCustomer(req.params.id, me(req), method);
    const back = req.body.back === 'appointments' ? '/customer/appointments' : '/customer/invoices';
    res.redirect(`${back}?${ok ? 'success=paid' : 'error=pay_failed'}`);
});

/* ================= SẢN PHẨM ================= */
router.get('/products', async (req, res) => {
    const keyword = req.query.keyword || '';
    const type = req.query.type || '';
    const [products, types, branches] = await Promise.all([
        inventoryModel.getAvailableProducts(keyword, type),
        inventoryModel.getProductTypes(),
        branchModel.getAllBranches()
    ]);
    res.render('vwCustomer/products', {
        products, types, branches, keyword, type,
        paymentMethods: invoiceModel.PAYMENT_METHODS,
        error: req.query.error
    });
});

router.post('/checkout', async (req, res) => {
    const items = Object.keys(req.body)
        .filter(k => k.startsWith('qty_') && parseInt(req.body[k], 10) > 0)
        .map(k => ({ product_id: Number(k.slice(4)), qty: parseInt(req.body[k], 10) }));

    if (!items.length) return res.redirect('/customer/products');

    const method = invoiceModel.PAYMENT_METHODS.includes(req.body.payment_method) ? req.body.payment_method : 'Cash';
    try {
        await invoiceModel.createProductInvoice(me(req), items, method, req.body.branch_id);
        res.redirect('/customer/invoices?success=purchased');
    } catch (err) {
        res.redirect(`/customer/products?error=${encodeURIComponent(err.message)}`);
    }
});

/* ================= THÀNH VIÊN ================= */
router.get('/loyalty', async (req, res) => {
    const info = await customerModel.getLoyalty(me(req));
    const spending = Number(info.total_spending_year);
    const next = spending < 5000000
        ? { level: 'Friendly', remaining: 5000000 - spending, percent: spending / 5000000 * 100 }
        : spending < 12000000
            ? { level: 'VIP', remaining: 12000000 - spending, percent: spending / 12000000 * 100 }
            : null;
    res.render('vwCustomer/loyalty', { info, next });
});

/* ================= LỊCH BÁC SĨ ================= */
router.get('/doctor-schedule', async (req, res) => {
    const selectedDoctor = req.query.doctor || '';
    const [doctorList, schedules] = await Promise.all([
        staffModel.getAllDoctors(),
        apptModel.getDoctorSchedules(selectedDoctor)
    ]);
    res.render('vwCustomer/doctor-schedule', { doctorList, schedules, selectedDoctor });
});

export default router;
