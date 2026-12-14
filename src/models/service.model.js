import db from '../config/database.js';

export function getAllServices() {
    return db('service').orderBy('service_id');
}

export function getServiceById(serviceId) {
    return db('service').where('service_id', serviceId).first();
}

export function getServicesByBranch(branchId) {
    return db('service as s')
        .join('branch_service as bs', 's.service_id', 'bs.service_id')
        .where('bs.branch_id', branchId)
        .select('s.service_id', 's.service_name', 's.description', 's.base_price')
        .orderBy('s.service_id');
}

/** Danh sách dịch vụ kèm cờ "chi nhánh có cung cấp" và số lượt sử dụng */
export function getServicesForBranch(branchId, keyword = '') {
    const q = db('service as s')
        .leftJoin('branch_service as bs', function () {
            this.on('s.service_id', 'bs.service_id').andOn('bs.branch_id', db.raw('?', [branchId]));
        })
        .select('s.*', db.raw('(bs.branch_id IS NOT NULL) as offered'))
        .select(db.raw(`(SELECT COUNT(*) FROM appointment_service aps
                         JOIN appointment a ON a.appointment_id = aps.appointment_id
                         WHERE aps.service_id = s.service_id AND a.branch_id = ?)::int as usage_count`, [branchId]))
        .orderBy('s.service_id');
    if (keyword) q.whereILike('s.service_name', `%${keyword}%`);
    return q;
}

export async function addService(service, branchId) {
    return db.transaction(async trx => {
        const [row] = await trx('service').insert(service).returning('service_id');
        if (branchId) {
            await trx('branch_service').insert({ branch_id: branchId, service_id: row.service_id });
        }
        return row.service_id;
    });
}

export function updateService(serviceId, service) {
    return db('service').where('service_id', serviceId).update(service);
}

export async function setOffered(branchId, serviceId, offered) {
    if (offered) {
        await db('branch_service').insert({ branch_id: branchId, service_id: serviceId }).onConflict().ignore();
    } else {
        await db('branch_service').where({ branch_id: branchId, service_id: serviceId }).del();
    }
}
