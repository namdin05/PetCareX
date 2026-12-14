import db from '../config/database.js';

// Doanh thu = tổng (total_price - discount) của hoá đơn đã thanh toán.
// Hoá đơn dịch vụ thuộc chi nhánh của lịch hẹn; hoá đơn sản phẩm thuộc chi nhánh của nhân viên xử lý.
function paidInvoices(branchId, year) {
    const q = db('invoice as i')
        .leftJoin('appointment as a', 'i.appointment_id', 'a.appointment_id')
        .leftJoin('staff as st', 'i.staff_username', 'st.username')
        .where('i.payment_status', 'Paid')
        .whereRaw('EXTRACT(YEAR FROM COALESCE(i.payment_date, i.invoice_date)) = ?', [year]);
    if (branchId) q.whereRaw('COALESCE(a.branch_id, st.branch_id) = ?', [branchId]);
    return q;
}

export async function getSummary(branchId, year) {
    const row = await paidInvoices(branchId, year)
        .select(
            db.raw('COALESCE(SUM(i.total_price - i.discount), 0)::float as total_revenue'),
            db.raw('COUNT(*)::int as total_invoices'),
            db.raw('COALESCE(SUM(CASE WHEN i.appointment_id IS NOT NULL THEN i.total_price - i.discount END), 0)::float as service_revenue'),
            db.raw('COALESCE(SUM(CASE WHEN i.appointment_id IS NULL THEN i.total_price - i.discount END), 0)::float as product_revenue')
        ).first();
    const exams = await db('medical_examination as m')
        .join('staff as s', 'm.staff_username', 's.username')
        .where('s.branch_id', branchId)
        .whereRaw('EXTRACT(YEAR FROM m.examination_date) = ?', [year])
        .count('* as total').first();
    return { ...row, total_examinations: Number(exams.total) };
}

export async function getRevenueByMonth(branchId, year) {
    const rows = await paidInvoices(branchId, year)
        .select(
            db.raw('EXTRACT(MONTH FROM COALESCE(i.payment_date, i.invoice_date))::int as month'),
            db.raw('SUM(i.total_price - i.discount)::float as total_revenue'),
            db.raw('COUNT(*)::int as total_invoices')
        )
        .groupByRaw('1')
        .orderBy('month');
    return Array.from({ length: 12 }, (_, k) => {
        const r = rows.find(x => x.month === k + 1);
        return { month: k + 1, total_revenue: r ? r.total_revenue : 0, total_invoices: r ? r.total_invoices : 0 };
    });
}

export function getRevenueByService(branchId, year) {
    return db('appointment_service as aps')
        .join('service as s', 'aps.service_id', 's.service_id')
        .join('appointment as a', 'aps.appointment_id', 'a.appointment_id')
        .join('invoice as i', 'i.appointment_id', 'a.appointment_id')
        .where('i.payment_status', 'Paid')
        .where('a.branch_id', branchId)
        .whereRaw('EXTRACT(YEAR FROM COALESCE(i.payment_date, i.invoice_date)) = ?', [year])
        .select('s.service_id', 's.service_name',
            db.raw('COUNT(*)::int as times_used'),
            db.raw('SUM(aps.line_total)::float as revenue'))
        .groupBy('s.service_id', 's.service_name')
        .orderBy('revenue', 'desc');
}

export function getRevenueByDoctor(branchId, year) {
    return db('staff as s')
        .join('appointment as a', 's.username', 'a.staff_username')
        .join('invoice as i', 'a.appointment_id', 'i.appointment_id')
        .where({ 's.position': 'Doctor', 's.branch_id': branchId, 'i.payment_status': 'Paid' })
        .whereRaw('EXTRACT(YEAR FROM COALESCE(i.payment_date, i.invoice_date)) = ?', [year])
        .select(
            's.username as doctor_username', 's.full_name as doctor_name', 's.specialization',
            db.raw('COUNT(DISTINCT i.invoice_id)::int as total_invoices'),
            db.raw('SUM(i.total_price - i.discount)::float as total_revenue'),
            db.raw('AVG(i.total_price - i.discount)::float as avg_revenue_per_invoice'),
            db.raw('COUNT(DISTINCT a.pet_id)::int as total_pets_treated')
        )
        .groupBy('s.username', 's.full_name', 's.specialization')
        .orderBy('total_revenue', 'desc');
}

export async function getAvailableYears(branchId) {
    const rows = await db('invoice')
        .select(db.raw('DISTINCT EXTRACT(YEAR FROM COALESCE(payment_date, invoice_date))::int as year'))
        .where('payment_status', 'Paid')
        .orderBy('year', 'desc');
    const years = rows.map(r => r.year);
    const current = new Date().getFullYear();
    if (!years.includes(current)) years.unshift(current);
    return years;
}
