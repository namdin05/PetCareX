import express from 'express';
import * as apptModel from '../models/appointment.model.js';
import * as examModel from '../models/examination.model.js';
import * as petModel from '../models/pet.model.js';
import * as vaccModel from '../models/vaccination.model.js';
import { medicines as medicineModel } from '../models/inventory.model.js';

const router = express.Router();
router.use((req, res, next) => {
    res.locals.layout = 'staff';
    next();
});
const me = req => req.session.authUser.username;

/* ================== LỊCH HẸN ================== */
router.get('/', async (req, res) => {
    const today = req.query.today === '1';
    const appts = await apptModel.getByDoctor(me(req), { today });
    res.render('vwDoctor/home', {
        appts,
        today,
        success: req.query.success === 'exam' ? 'Đã lưu bệnh án. Hoá đơn dịch vụ đã được tạo.' : null
    });
});

router.get('/home', (req, res) => res.redirect('/doctor'));

async function loadOwnAppointment(req) {
    const appt = await apptModel.getById(req.params.id);
    if (!appt || appt.staff_username !== me(req)) return null;
    return appt;
}

/* ================== KHÁM + KÊ TOA ================== */
async function renderExam(res, appt, extra = {}) {
    const [pet, history, services, meds] = await Promise.all([
        petModel.getPetProfile(appt.pet_id),
        petModel.getPetHistory(appt.pet_id),
        apptModel.getServices(appt.appointment_id),
        medicineModel.list()
    ]);
    res.render('vwDoctor/exam', {
        appt, pet, services,
        history: history.examinations.slice(0, 5),
        vaccinations: history.vaccinations.slice(0, 5),
        meds: meds.filter(m => m.stock_quantity > 0),
        ...extra
    });
}

router.get('/appointments/:id/exam', async (req, res, next) => {
    const appt = await loadOwnAppointment(req);
    if (!appt) return next();
    if (!['Scheduled', 'Confirmed'].includes(appt.status)) {
        return res.redirect(`/doctor/pets/${appt.pet_id}`);
    }
    await renderExam(res, appt);
});

router.post('/appointments/:id/exam', async (req, res, next) => {
    const appt = await loadOwnAppointment(req);
    if (!appt) return next();

    let items = [];
    try {
        items = JSON.parse(req.body.items || '[]');
    } catch {
        items = [];
    }

    try {
        if (!['Scheduled', 'Confirmed'].includes(appt.status)) throw new Error('Lịch hẹn này đã được xử lý.');
        if (!req.body.diagnosis) throw new Error('Vui lòng nhập chẩn đoán.');
        await examModel.createExamination({
            appointment: appt,
            staff_username: me(req),
            symptoms: req.body.symptoms,
            diagnosis: req.body.diagnosis,
            re_examination_date: req.body.re_examination_date || null,
            items
        });
        res.redirect('/doctor?success=exam');
    } catch (err) {
        await renderExam(res, appt, { error: err.message, form: req.body });
    }
});

/* Đường dẫn cũ của PetCareX */
router.get('/exam', (req, res) => {
    if (req.query.appointment_id) return res.redirect(`/doctor/appointments/${req.query.appointment_id}/exam`);
    res.redirect('/doctor');
});

/* ================== HỒ SƠ THÚ CƯNG ================== */
router.get('/pets', async (req, res) => {
    const keyword = (req.query.keyword || '').trim();
    const pets = keyword ? await petModel.searchPets(keyword) : [];
    res.render('vwDoctor/pet-search', { pets, keyword });
});

router.get('/pets/:id', async (req, res, next) => {
    const data = await petModel.getPetHistory(req.params.id);
    if (!data.pet) return next();
    res.render('vwDoctor/pet-history', {
        ...data,
        success: req.query.success ? 'Đã cập nhật tình trạng thú cưng.' : null
    });
});

router.post('/pets/:id/health', async (req, res) => {
    await petModel.updateHealth(req.params.id, {
        weight: req.body.weight || null,
        health_status: req.body.health_status || null
    });
    res.redirect(`/doctor/pets/${req.params.id}?success=1`);
});

router.get('/pet/:id/history', (req, res) => res.redirect(`/doctor/pets/${req.params.id}`));

/* ================== TRA CỨU THUỐC ================== */
router.get('/medicine', async (req, res) => {
    const keyword = req.query.keyword || '';
    const list = await medicineModel.list(keyword);
    res.render('vwDoctor/medicine', { list, keyword });
});

/* ================== TIÊM PHÒNG ================== */
router.get('/vaccination', async (req, res) => {
    const petId = req.query.pet_id || null;
    const [pets, packages, petProfile] = await Promise.all([
        vaccModel.getPetsWithPackages(),
        petId ? vaccModel.getPetPackages(petId) : [],
        petId ? petModel.getPetProfile(petId) : null
    ]);
    res.render('vwDoctor/vaccination', { pets, packages, pet_id: petId, petProfile });
});

async function renderPackage(res, packageId, petId, extra = {}) {
    const [pkg, doses, pet] = await Promise.all([
        vaccModel.getPackage(packageId),
        vaccModel.getPackageDoses(packageId, petId),
        petModel.getPetProfile(petId)
    ]);
    res.render('vwDoctor/vaccination-detail', {
        pkg, doses, pet, package_id: packageId, pet_id: petId,
        today: new Date().toISOString().slice(0, 10),
        ...extra
    });
}

router.get('/vaccination/package/:package_id', async (req, res, next) => {
    if (!req.query.pet_id) return next();
    await renderPackage(res, req.params.package_id, req.query.pet_id, {
        success: req.query.success ? 'Đã ghi nhận mũi tiêm.' : null
    });
});

router.post('/vaccination/confirm', async (req, res) => {
    const { pet_id, package_id, vaccine_id, dosage, vaccination_date } = req.body;
    try {
        await vaccModel.recordVaccination({
            pet_id: Number(pet_id),
            staff_username: me(req),
            vaccination_date: vaccination_date || new Date(),
            vaccine_id: Number(vaccine_id),
            dosage
        });
        res.redirect(`/doctor/vaccination/package/${package_id}?pet_id=${pet_id}&success=1`);
    } catch (err) {
        // Lỗi từ trigger (vaccine hết hạn, ...) hiển thị cho bác sĩ
        await renderPackage(res, package_id, pet_id, { error: err.message.split(' - ').pop() });
    }
});

export default router;
