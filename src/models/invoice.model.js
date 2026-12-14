import db from '../config/database.js';

export const PAYMENT_METHODS = ['Cash', 'Card', 'Transfer'];

function listQuery() {
    return db('invoice as i')
        .join('customer as c', 'i.username', 'c.username')
        .leftJoin('appointment as a', 'i.appointment_id', 'a.appointment_id')
        .leftJoin('pet as p', 'a.pet_id', 'p.pet_id')
        .leftJoin('staff as d', 'a.staff_username', 'd.username')
        .leftJoin('staff as st', 'i.staff_username', 'st.username')
        .leftJoin('branch as b', function () {
            this.on('b.branch_id', db.raw('COALESCE(a.branch_id, st.branch_id)'));
        })
        .select(
            'i.*',
            db.raw('(i.total_price - i.discount) as net_amount'),
            db.raw(`CASE WHEN i.appointment_id IS NULL THEN 'Sản phẩm' ELSE 'Dịch vụ' END as invoice_type`),
            'c.full_name as customer_name', 'c.phone_number',
            'p.name as pet_name',
            'd.full_name as doctor_name',
            'st.full_name as staff_name',
            'b.branch_id', 'b.branch_name'
        );
}

/* ---------------- Khách hàng mua sản phẩm ---------------- */

/** Tạo hoá đơn sản phẩm. Trigger tính tổng, trừ kho, cộng điểm khi chuyển sang Paid. */
export function createProductInvoice(username, items, paymentMethod, branchId) {
    return db.transaction(async trx => {
        // Đơn hàng được giao cho nhân viên bán hàng của chi nhánh nhận hàng
        const staff = await trx('staff')
            .where({ branch_id: branchId, status: 'active' })
            .whereIn('position', ['Sales Staff', 'Receptionist'])
            .orderByRaw(`CASE WHEN position = 'Sales Staff' THEN 0 ELSE 1 END`)
            .first();
        if (!staff) throw new Error('Chi nhánh đã chọn hiện chưa có nhân viên bán hàng.');

        for (const i of items) {
            const p = await trx('product').where('product_id', i.product_id).first();
            if (!p) throw new Error('Sản phẩm không tồn tại.');
            if (p.stock_quantity < i.qty) throw new Error(`"${p.product_name}" chỉ còn ${p.stock_quantity} sản phẩm.`);
        }

        const [invoice] = await trx('invoice').insert({
            username,
            staff_username: staff.username,
            payment_method: paymentMethod,
            payment_status: 'Pending'
        }).returning('*');

        await trx('invoice_product').insert(items.map(i => ({
            invoice_id: invoice.invoice_id,
            product_id: i.product_id,
            quantity: i.qty
        })));

        await trx('invoice').where('invoice_id', invoice.invoice_id).update({ payment_status: 'Paid' });
        return invoice.invoice_id;
    });
}

export async function getByCustomer(username) {
    const invoices = await listQuery().where('i.username', username).orderBy('i.invoice_date', 'desc');
    if (invoices.length) {
        const ids = invoices.map(i => i.invoice_id);
        const products = await db('invoice_product as ip')
            .join('product as p', 'ip.product_id', 'p.product_id')
            .whereIn('ip.invoice_id', ids)
            .select('ip.invoice_id', 'p.product_name', 'ip.quantity', 'ip.unit_price', 'ip.line_total');
        const services = await db('appointment_service as aps')
            .join('service as s', 'aps.service_id', 's.service_id')
            .join('invoice as i', 'i.appointment_id', 'aps.appointment_id')
            .whereIn('i.invoice_id', ids)
            .select('i.invoice_id', 's.service_name', 'aps.line_total');
        for (const inv of invoices) {
            inv.products = products.filter(x => x.invoice_id === inv.invoice_id);
            inv.services = services.filter(x => x.invoice_id === inv.invoice_id);
        }
    }
    return invoices;
}

/** Khách tự thanh toán hoá đơn dịch vụ của mình */
export async function payByCustomer(invoiceId, username, paymentMethod) {
    const n = await db('invoice')
        .where({ invoice_id: invoiceId, username, payment_status: 'Pending' })
        .update({ payment_status: 'Paid', payment_method: paymentMethod });
    return n > 0;
}

/* ---------------- Chi tiết ---------------- */

export async function getDetail(invoiceId) {
    const invoice = await listQuery().where('i.invoice_id', invoiceId).first();
    if (!invoice) return null;
    invoice.products = await db('invoice_product as ip')
        .join('product as p', 'ip.product_id', 'p.product_id')
        .where('ip.invoice_id', invoiceId)
        .select('p.product_name', 'ip.quantity', 'ip.unit_price', 'ip.line_total');
    invoice.services = invoice.appointment_id
        ? await db('appointment_service as aps')
            .join('service as s', 'aps.service_id', 's.service_id')
            .where('aps.appointment_id', invoice.appointment_id)
            .select('s.service_name', 'aps.unit_price', 'aps.line_discount', 'aps.line_total')
        : [];
    return invoice;
}

/* ---------------- Chi nhánh (quản lý / lễ tân) ---------------- */

function applyFilters(q, { branchId, status, type, keyword }) {
    if (branchId) q.where('b.branch_id', branchId);
    if (status) q.where('i.payment_status', status);
    if (type === 'service') q.whereNotNull('i.appointment_id');
    if (type === 'product') q.whereNull('i.appointment_id');
    if (keyword) {
        const like = `%${keyword}%`;
        q.where(w => {
            w.whereILike('c.full_name', like).orWhereILike('c.phone_number', like).orWhereILike('p.name', like);
            if (/^\d+$/.test(keyword)) w.orWhere('i.invoice_id', Number(keyword));
        });
    }
    return q;
}

export function findPage(opts) {
    return applyFilters(listQuery(), opts)
        .orderBy('i.invoice_date', 'desc')
        .limit(opts.limit)
        .offset(opts.offset);
}

export async function count(opts) {
    const rows = await applyFilters(listQuery(), opts);
    return rows.length;
}

/** Đơn mua sản phẩm của chi nhánh (nhân viên bán hàng xem) */
export function getProductOrders(branchId, limit = 100) {
    return listQuery().whereNull('i.appointment_id').where('st.branch_id', branchId)
        .orderBy('i.invoice_date', 'desc').limit(limit);
}

/** Hoá đơn dịch vụ chưa có nhân viên nhận (lễ tân) */
export function getUnassigned(branchId) {
    return listQuery().whereNull('i.staff_username').where('a.branch_id', branchId)
        .where('i.payment_status', 'Pending')
        .orderBy('i.invoice_date');
}

export function getByStaff(staffUsername) {
    return listQuery().where('i.staff_username', staffUsername).orderBy('i.invoice_date', 'desc').limit(50);
}

export async function assignToStaff(invoiceId, staffUsername) {
    const n = await db('invoice').where('invoice_id', invoiceId).whereNull('staff_username')
        .update({ staff_username: staffUsername });
    return n > 0;
}

/** Cập nhật thanh toán / giảm giá (chỉ khi còn Pending) */
export async function updatePending(invoiceId, data) {
    const n = await db('invoice').where({ invoice_id: invoiceId, payment_status: 'Pending' }).update(data);
    return n > 0;
}
