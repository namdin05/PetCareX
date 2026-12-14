// Sản phẩm, thuốc, vaccine (nhân viên bán hàng quản lý)
import db from '../config/database.js';

function crud(table, idCol, nameCol) {
    return {
        list(keyword = '') {
            const q = db(table).orderBy(idCol);
            if (keyword) q.whereILike(nameCol, `%${keyword}%`);
            return q;
        },
        get(id) {
            return db(table).where(idCol, id).first();
        },
        add(data) {
            return db(table).insert(data);
        },
        update(id, data) {
            return db(table).where(idCol, id).update(data);
        }
    };
}

export const products = crud('product', 'product_id', 'product_name');
export const medicines = crud('medicine', 'medicine_id', 'medicine_name');
export const vaccines = crud('vaccine', 'vaccine_id', 'vaccine_name');

/** Sản phẩm còn hàng cho khách mua */
export function getAvailableProducts(keyword = '', type = '') {
    const q = db('product').where('stock_quantity', '>', 0).orderBy('product_name');
    if (keyword) q.whereILike('product_name', `%${keyword}%`);
    if (type) q.where('product_type', type);
    return q;
}

export function getProductTypes() {
    return db('product').distinct('product_type').whereNotNull('product_type').orderBy('product_type')
        .then(rows => rows.map(r => r.product_type));
}

export function getLowStock(threshold = 10) {
    return Promise.all([
        db('product').where('stock_quantity', '<=', threshold).select('product_name as name', 'stock_quantity')
            .then(r => r.map(x => ({ ...x, kind: 'Sản phẩm' }))),
        db('medicine').where('stock_quantity', '<=', threshold).select('medicine_name as name', 'stock_quantity')
            .then(r => r.map(x => ({ ...x, kind: 'Thuốc' })))
    ]).then(([a, b]) => [...a, ...b].sort((x, y) => x.stock_quantity - y.stock_quantity));
}

export function getExpiringVaccines(days = 90) {
    return db('vaccine')
        .whereRaw('expiry_date <= CURRENT_DATE + ?::int', [days])
        .orderBy('expiry_date');
}
