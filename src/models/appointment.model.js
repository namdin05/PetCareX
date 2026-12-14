import db from '../config/database.js';

export const STATUSES = ['Scheduled', 'Confirmed', 'Completed', 'Cancelled', 'Need re-exam'];

function detailQuery() {
    return db('appointment as a')
        .join('pet as p', 'a.pet_id', 'p.pet_id')
        .join('customer as c', 'a.username', 'c.username')
        .join('branch as b', 'a.branch_id', 'b.branch_id')
        .leftJoin('staff as s', 'a.staff_username', 's.username')
        .leftJoin('invoice as i', 'a.appointment_id', 'i.appointment_id')
        .select(
            'a.*',
            'p.name as pet_name', 'p.species',
            'c.full_name as customer_name', 'c.phone_number', 'c.email as customer_email',
            'b.branch_name',
            's.full_name as doctor_name',
            'i.invoice_id', 'i.payment_status', 'i.total_price', 'i.discount'
        );
}

/** Tạo lịch hẹn + chốt giá dịch vụ tại thời điểm đặt */
export function createAppointment(appt, serviceIds) {
    return db.transaction(async trx => {
        const [a] = await trx('appointment').insert(appt).returning('*');

        const ids = [...new Set(serviceIds.map(Number))].filter(n => Number.isInteger(n) && n > 0);
        if (!ids.length) throw new Error('Vui lòng chọn ít nhất một dịch vụ hợp lệ.');
        {
            const services = await trx('service as s')
                .join('branch_service as bs', 's.service_id', 'bs.service_id')
                .where('bs.branch_id', appt.branch_id)
                .whereIn('s.service_id', ids)
                .select('s.service_id', 's.base_price');
            if (services.length !== ids.length) {
                throw new Error('Có dịch vụ không được cung cấp tại chi nhánh đã chọn.');
            }
            await trx('appointment_service').insert(services.map(s => ({
                appointment_id: a.appointment_id,
                service_id: s.service_id,
                unit_price: s.base_price
            })));
        }
        return a.appointment_id;
    });
}

export function getById(appointmentId) {
    return detailQuery().where('a.appointment_id', appointmentId).first();
}

export function getServices(appointmentId) {
    return db('appointment_service as aps')
        .join('service as s', 'aps.service_id', 's.service_id')
        .where('aps.appointment_id', appointmentId)
        .select('s.service_id', 's.service_name', 'aps.unit_price', 'aps.line_discount', 'aps.line_total');
}

export function update(appointmentId, data) {
    return db('appointment').where('appointment_id', appointmentId).update(data);
}

/* ---------------- Khách hàng ---------------- */

export async function getByCustomer(username, filter = 'all') {
    const q = detailQuery().where('a.username', username);
    if (filter === 'upcoming') {
        q.where('a.appointment_date', '>=', db.raw('CURRENT_DATE'))
            .whereIn('a.status', ['Scheduled', 'Confirmed'])
            .orderBy('a.appointment_date').orderBy('a.appointment_time');
    } else if (filter === 'past') {
        q.where(w => w.where('a.appointment_date', '<', db.raw('CURRENT_DATE'))
            .orWhereIn('a.status', ['Completed', 'Cancelled', 'Need re-exam']))
            .orderBy('a.appointment_date', 'desc').orderBy('a.appointment_time', 'desc');
    } else {
        q.orderBy('a.appointment_date', 'desc').orderBy('a.appointment_time', 'desc');
    }
    const rows = await q;
    if (rows.length) {
        const services = await db('appointment_service as aps')
            .join('service as s', 'aps.service_id', 's.service_id')
            .whereIn('aps.appointment_id', rows.map(r => r.appointment_id))
            .select('aps.appointment_id', 's.service_name', 'aps.line_total');
        for (const r of rows) {
            r.services = services.filter(s => s.appointment_id === r.appointment_id);
        }
    }
    return rows;
}

/** Khách chỉ huỷ được lịch của mình khi chưa khám */
export async function cancelByCustomer(appointmentId, username) {
    const n = await db('appointment')
        .where({ appointment_id: appointmentId, username })
        .whereIn('status', ['Scheduled', 'Confirmed'])
        .update({ status: 'Cancelled' });
    return n > 0;
}

/* ---------------- Chi nhánh (quản lý / lễ tân) ---------------- */

function applyBranchFilters(q, { branchId, status, excludeStatuses, date, field, keyword }) {
    if (branchId) q.where('a.branch_id', branchId);
    if (status) q.where('a.status', status);
    if (excludeStatuses?.length) q.whereNotIn('a.status', excludeStatuses);
    if (date) q.where('a.appointment_date', date);
    if (keyword) {
        const like = `%${keyword}%`;
        switch (field) {
            case 'id': if (/^\d+$/.test(keyword)) q.where('a.appointment_id', Number(keyword)); else q.whereRaw('false'); break;
            case 'customer': q.whereILike('c.full_name', like); break;
            case 'pet': q.whereILike('p.name', like); break;
            case 'doctor': q.whereILike('s.full_name', like); break;
            default:
                q.where(w => w.whereILike('c.full_name', like).orWhereILike('p.name', like)
                    .orWhereILike('c.phone_number', like).orWhereILike('s.full_name', like));
        }
    }
    return q;
}

export function findPage(opts) {
    const q = detailQuery()
        .orderBy('a.appointment_date', 'desc')
        .orderBy('a.appointment_time', 'desc')
        .limit(opts.limit)
        .offset(opts.offset);
    return applyBranchFilters(q, opts);
}

export async function count(opts) {
    const q = db('appointment as a')
        .join('pet as p', 'a.pet_id', 'p.pet_id')
        .join('customer as c', 'a.username', 'c.username')
        .leftJoin('staff as s', 'a.staff_username', 's.username');
    const row = await applyBranchFilters(q, opts).count('* as total').first();
    return Number(row.total);
}

export function countByStatus(branchId, date = null) {
    const q = db('appointment').where('branch_id', branchId).select('status').count('* as total').groupBy('status');
    if (date) q.where('appointment_date', date);
    return q;
}

/* ---------------- Bác sĩ ---------------- */

export function getByDoctor(username, { today = false, status = null } = {}) {
    const q = detailQuery().where('a.staff_username', username);
    if (today) q.where('a.appointment_date', db.raw('CURRENT_DATE'));
    if (status) q.where('a.status', status);
    else q.whereIn('a.status', ['Scheduled', 'Confirmed', 'Need re-exam']);
    return q.orderBy('a.appointment_date').orderBy('a.appointment_time');
}

/** Lịch làm việc của bác sĩ (khách xem) - chỉ hiện khung giờ đã có hẹn */
export function getDoctorSchedules(doctorUsername = '') {
    const q = db('appointment as a')
        .join('staff as s', 'a.staff_username', 's.username')
        .join('branch as b', 'a.branch_id', 'b.branch_id')
        .where('a.appointment_date', '>=', db.raw('CURRENT_DATE'))
        .whereNot('a.status', 'Cancelled');
    if (doctorUsername) q.where('s.username', doctorUsername);
    return q.select('s.full_name', 's.username', 'b.branch_name', 'a.appointment_date', 'a.appointment_time', 'a.status')
        .orderBy('a.appointment_date')
        .orderBy('a.appointment_time');
}
