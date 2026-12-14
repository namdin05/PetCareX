import db from '../config/database.js';

function applySearch(query, field, keyword) {
    if (!keyword) return query;
    const like = `%${keyword}%`;
    switch (field) {
        case 'username': return query.whereILike('c.username', like);
        case 'name': return query.whereILike('c.full_name', like);
        case 'email': return query.whereILike('c.email', like);
        case 'phone': return query.whereILike('c.phone_number', like);
        case 'level': return query.where('c.membership_level', keyword);
        default:
            return query.where(q => q
                .whereILike('c.username', like)
                .orWhereILike('c.full_name', like)
                .orWhereILike('c.email', like)
                .orWhereILike('c.phone_number', like)
                .orWhereILike('c.cccd', like));
    }
}

export function findPage({ field, keyword, limit, offset }) {
    const query = db('customer as c')
        .leftJoin('pet as p', 'c.username', 'p.owner_username')
        .select('c.*')
        .count('p.pet_id as pet_count')
        .groupBy('c.username')
        .orderBy('c.full_name')
        .limit(limit)
        .offset(offset);
    return applySearch(query, field, keyword);
}

export async function count({ field, keyword }) {
    const row = await applySearch(db('customer as c'), field, keyword).count('* as total').first();
    return Number(row.total);
}

export function findByUsername(username) {
    return db('customer').where('username', username).first();
}

export function getLoyalty(username) {
    return db('customer')
        .select('loyalty_points', 'membership_level', 'total_spending_year')
        .where('username', username)
        .first();
}

export function countByLevel() {
    return db('customer').select('membership_level').count('* as total').groupBy('membership_level');
}
