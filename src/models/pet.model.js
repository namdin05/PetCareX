import db from '../config/database.js';

export function getPetsByOwner(username) {
    return db('pet').where('owner_username', username).orderBy('pet_id');
}

export function getPetById(petId) {
    return db('pet').where('pet_id', petId).first();
}

export function getOwnedPet(petId, username) {
    return db('pet').where({ pet_id: petId, owner_username: username }).first();
}

export async function addPet(pet) {
    const [row] = await db('pet').insert(pet).returning('pet_id');
    return row.pet_id;
}

export function updatePet(petId, username, pet) {
    return db('pet').where({ pet_id: petId, owner_username: username }).update(pet);
}

/** Xoá thú cưng - chỉ khi chưa có lịch hẹn / bệnh án / tiêm phòng */
export async function deletePet(petId, username) {
    const used = await db('appointment').where('pet_id', petId).first()
        || await db('medical_examination').where('pet_id', petId).first()
        || await db('vaccination').where('pet_id', petId).first();
    if (used) return false;
    await db('pet').where({ pet_id: petId, owner_username: username }).del();
    return true;
}

/** Hồ sơ thú cưng kèm thông tin chủ */
export function getPetProfile(petId) {
    return db('pet as p')
        .join('customer as c', 'p.owner_username', 'c.username')
        .where('p.pet_id', petId)
        .select('p.*', 'c.full_name as owner_name', 'c.phone_number as owner_phone', 'c.email as owner_email')
        .first();
}

/** Bác sĩ cập nhật cân nặng / tình trạng sức khoẻ */
export function updateHealth(petId, data) {
    return db('pet').where('pet_id', petId).update(data);
}

/** Tìm thú cưng theo tên thú cưng, tên/SĐT/CCCD/username của chủ */
export function searchPets(keyword) {
    const like = `%${keyword}%`;
    return db('pet as p')
        .join('customer as c', 'p.owner_username', 'c.username')
        .where(q => q
            .whereILike('p.name', like)
            .orWhereILike('c.full_name', like)
            .orWhereILike('c.phone_number', like)
            .orWhere('c.cccd', keyword)
            .orWhere('c.username', keyword))
        .select('p.pet_id', 'p.name', 'p.species', 'p.breed', 'p.owner_username',
            'c.full_name as owner_name', 'c.phone_number')
        .orderBy('p.name')
        .limit(50);
}

/** Toàn bộ lịch sử: khám, tiêm, hoá đơn */
export async function getPetHistory(petId) {
    const pet = await getPetProfile(petId);

    const examinations = await db('medical_examination as m')
        .join('staff as s', 'm.staff_username', 's.username')
        .where('m.pet_id', petId)
        .select('m.*', 's.full_name as doctor_name')
        .orderBy('m.examination_date', 'desc');

    const examIds = examinations.map(e => e.examination_id);
    const items = examIds.length
        ? await db('prescription as pr')
            .join('prescription_item as pi', 'pr.prescription_id', 'pi.prescription_id')
            .join('medicine as me', 'pi.medicine_id', 'me.medicine_id')
            .whereIn('pr.examination_id', examIds)
            .select('pr.examination_id', 'me.medicine_name', 'me.unit', 'pi.quantity', 'pi.dosage')
        : [];
    for (const e of examinations) {
        e.medicines = items.filter(i => i.examination_id === e.examination_id);
    }

    const vaccinations = await db('vaccination as v')
        .join('vaccine_vaccination as vv', 'v.vaccination_id', 'vv.vaccination_id')
        .join('vaccine as vc', 'vv.vaccine_id', 'vc.vaccine_id')
        .join('staff as s', 'v.staff_username', 's.username')
        .where('v.pet_id', petId)
        .select('v.vaccination_id', 'v.vaccination_date', 'v.dosage', 'vc.vaccine_name', 'vc.vaccine_type',
            's.full_name as doctor_name')
        .orderBy('v.vaccination_date', 'desc');

    const packages = await db('pet_vaccination_package as pvp')
        .join('vaccination_package as vp', 'pvp.package_id', 'vp.package_id')
        .where('pvp.pet_id', petId)
        .select('vp.package_id', 'vp.package_name', 'vp.discount_percentage', 'pvp.start_date', 'pvp.end_date', 'pvp.status')
        .orderBy('pvp.start_date', 'desc');

    const invoices = await db('invoice as i')
        .join('appointment as a', 'i.appointment_id', 'a.appointment_id')
        .where('a.pet_id', petId)
        .select('i.invoice_id', 'i.invoice_date', 'i.total_price', 'i.discount', 'i.payment_status', 'a.appointment_date')
        .orderBy('i.invoice_date', 'desc');

    return { pet, examinations, vaccinations, packages, invoices };
}
