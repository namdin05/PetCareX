import db from '../config/database.js';

/** Thú cưng đang có gói tiêm */
export function getPetsWithPackages() {
    return db('pet as p')
        .join('pet_vaccination_package as pvp', 'p.pet_id', 'pvp.pet_id')
        .join('customer as c', 'p.owner_username', 'c.username')
        .select('p.pet_id', 'p.name', 'p.species', 'c.full_name as owner_name', 'c.phone_number')
        .groupBy('p.pet_id', 'p.name', 'p.species', 'c.full_name', 'c.phone_number')
        .orderBy('p.name');
}

export function getPetPackages(petId) {
    return db('pet_vaccination_package as pvp')
        .join('vaccination_package as vp', 'pvp.package_id', 'vp.package_id')
        .where('pvp.pet_id', petId)
        .select('pvp.pet_id', 'pvp.package_id', 'vp.package_name', 'vp.discount_percentage',
            'pvp.start_date', 'pvp.end_date', 'pvp.status')
        .orderBy('pvp.start_date', 'desc');
}

export function getPackage(packageId) {
    return db('vaccination_package').where('package_id', packageId).first();
}

/** Các mũi trong gói, đánh dấu mũi đã tiêm cho thú cưng (đếm theo thứ tự) */
export async function getPackageDoses(packageId, petId) {
    const doses = await db('package_vaccine as pv')
        .join('vaccine as v', 'pv.vaccine_id', 'v.vaccine_id')
        .where('pv.package_id', packageId)
        .select('pv.package_id', 'pv.vaccine_id', 'pv.dose_order', 'pv.interval_days', 'pv.required',
            'v.vaccine_name', 'v.vaccine_type', 'v.expiry_date')
        .orderBy('pv.dose_order');

    const given = await db('vaccination as va')
        .join('vaccine_vaccination as vv', 'va.vaccination_id', 'vv.vaccination_id')
        .where('va.pet_id', petId)
        .select('vv.vaccine_id', 'va.vaccination_date')
        .orderBy('va.vaccination_date');

    const usedCount = {};
    for (const d of doses) {
        const list = given.filter(g => g.vaccine_id === d.vaccine_id);
        const idx = usedCount[d.vaccine_id] || 0;
        d.done = idx < list.length;
        d.done_date = d.done ? list[idx].vaccination_date : null;
        usedCount[d.vaccine_id] = idx + 1;
        d.expired = d.expiry_date && new Date(d.expiry_date) < new Date();
    }
    return doses;
}

/** Ghi nhận 1 mũi tiêm (trigger kiểm tra bác sĩ + hạn vaccine) */
export function recordVaccination({ pet_id, staff_username, vaccination_date, dosage, vaccine_id }) {
    return db.transaction(async trx => {
        const [vacc] = await trx('vaccination')
            .insert({ pet_id, staff_username, vaccination_date, dosage: dosage || null })
            .returning('*');
        await trx('vaccine_vaccination').insert({ vaccination_id: vacc.vaccination_id, vaccine_id });
        return vacc;
    });
}
