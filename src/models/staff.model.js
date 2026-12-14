import db from '../config/database.js';
import { hashPassword } from './account.model.js';

export const POSITIONS = ['Branch Manager', 'Receptionist', 'Doctor', 'Sales Staff'];

function applySearch(query, field, keyword) {
    if (!keyword) return query;
    const like = `%${keyword}%`;
    switch (field) {
        case 'username': return query.whereILike('s.username', like);
        case 'name': return query.whereILike('s.full_name', like);
        case 'email': return query.whereILike('s.email', like);
        case 'phone': return query.whereILike('s.phone_number', like);
        default:
            return query.where(q => q
                .whereILike('s.username', like)
                .orWhereILike('s.full_name', like)
                .orWhereILike('s.email', like)
                .orWhereILike('s.phone_number', like));
    }
}

function baseQuery(branchId, position) {
    const q = db('staff as s').where('s.branch_id', branchId);
    if (position) q.where('s.position', position);
    return q;
}

export function findPage({ branchId, position, field, keyword, limit, offset }) {
    const q = baseQuery(branchId, position)
        .join('branch as b', 's.branch_id', 'b.branch_id')
        .select('s.*', 'b.branch_name')
        .orderBy('s.position')
        .orderBy('s.full_name')
        .limit(limit)
        .offset(offset);
    return applySearch(q, field, keyword);
}

export async function count({ branchId, position, field, keyword }) {
    const row = await applySearch(baseQuery(branchId, position), field, keyword).count('* as total').first();
    return Number(row.total);
}

export function countByPosition(branchId) {
    return db('staff').where('branch_id', branchId).select('position').count('* as total').groupBy('position');
}

export function findByUsername(username) {
    return db('staff').where('username', username).first();
}

export function getDoctorsByBranch(branchId) {
    return db('staff')
        .where({ branch_id: branchId, position: 'Doctor', status: 'active' })
        .select('username', 'full_name', 'specialization', 'phone_number')
        .orderBy('full_name');
}

export function getAllDoctors() {
    return db('staff as s')
        .join('branch as b', 's.branch_id', 'b.branch_id')
        .where({ 's.position': 'Doctor', 's.status': 'active' })
        .select('s.username', 's.full_name', 's.specialization', 'b.branch_name')
        .orderBy('s.full_name');
}

export function addStaff(username, password, staff) {
    return db.transaction(async trx => {
        await trx('app_user').insert({ username, password: hashPassword(password) });
        await trx('staff').insert({ ...staff, username });
    });
}

export function updateStaff(username, branchId, staff) {
    return db('staff').where({ username, branch_id: branchId }).update(staff);
}
