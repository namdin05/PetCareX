import express from 'express';
import * as inventory from '../models/inventory.model.js';
import * as invoiceModel from '../models/invoice.model.js';

const router = express.Router();
router.use((req, res, next) => {
    res.locals.layout = 'staff';
    next();
});

const num = v => (v === '' || v === undefined || v === null ? null : Number(v));

// Cấu hình cho 3 loại hàng: sản phẩm, thuốc, vaccine
const KINDS = {
    products: {
        model: inventory.products,
        idCol: 'product_id',
        view: 'vwSaler/products',
        title: 'Sản phẩm',
        fromBody: b => ({
            product_name: b.product_name,
            product_type: b.product_type || null,
            description: b.description || null,
            selling_price: num(b.selling_price) ?? 0,
            stock_quantity: num(b.stock_quantity) ?? 0
        })
    },
    medicines: {
        model: inventory.medicines,
        idCol: 'medicine_id',
        view: 'vwSaler/medicines',
        title: 'Thuốc',
        fromBody: b => ({
            medicine_name: b.medicine_name,
            form: b.form || null,
            unit: b.unit || null,
            description: b.description || null,
            selling_price: num(b.selling_price) ?? 0,
            stock_quantity: num(b.stock_quantity) ?? 0
        })
    },
    vaccines: {
        model: inventory.vaccines,
        idCol: 'vaccine_id',
        view: 'vwSaler/vaccines',
        title: 'Vaccine',
        fromBody: b => ({
            vaccine_name: b.vaccine_name,
            vaccine_type: b.vaccine_type || null,
            dosage: b.dosage || null,
            manufacturer: b.manufacturer || null,
            production_date: b.production_date || null,
            expiry_date: b.expiry_date || null,
            price: num(b.price) ?? 0
        })
    }
};

const MESSAGES = { added: 'Đã thêm mới.', updated: 'Đã cập nhật.' };

/* ================= DASHBOARD ================= */
router.get('/', async (req, res) => {
    const [products, lowStock, expiring, orders] = await Promise.all([
        inventory.products.list(),
        inventory.getLowStock(10),
        inventory.getExpiringVaccines(90),
        invoiceModel.getProductOrders(req.session.authUser.branch_id, 5)
    ]);
    const today = new Date().toDateString();
    res.render('vwSaler/dashboard', {
        totalProducts: products.length,
        inStockProducts: products.filter(p => p.stock_quantity > 10).length,
        lowStockProducts: products.filter(p => p.stock_quantity <= 10).length,
        todayOrders: orders.filter(o => new Date(o.invoice_date).toDateString() === today).length,
        lowStock,
        expiring,
        orders,
        currentDate: new Date().toLocaleDateString('vi-VN')
    });
});

/* ================= ĐƠN HÀNG ================= */
router.get('/orders', async (req, res) => {
    const orders = await invoiceModel.getProductOrders(req.session.authUser.branch_id);
    res.render('vwSaler/orders', { orders });
});

router.get('/orders/:id', async (req, res, next) => {
    const invoice = await invoiceModel.getDetail(req.params.id);
    if (!invoice || invoice.appointment_id || invoice.branch_id !== req.session.authUser.branch_id) return next();
    res.render('vwShared/invoice-detail', { invoice, backUrl: '/saler/orders' });
});

/* ================= SẢN PHẨM / THUỐC / VACCINE ================= */
for (const [path, kind] of Object.entries(KINDS)) {
    router.get(`/${path}`, async (req, res) => {
        const keyword = req.query.keyword || '';
        const items = await kind.model.list(keyword);
        res.render(kind.view, {
            items,
            keyword,
            success: MESSAGES[req.query.success],
            error: req.query.error
        });
    });

    router.post(`/${path}/add`, async (req, res) => {
        try {
            await kind.model.add(kind.fromBody(req.body));
            res.redirect(`/saler/${path}?success=added`);
        } catch (err) {
            res.redirect(`/saler/${path}?error=${encodeURIComponent('Không thể thêm: ' + err.message)}`);
        }
    });

    router.post(`/${path}/:id/edit`, async (req, res) => {
        try {
            await kind.model.update(req.params.id, kind.fromBody(req.body));
            res.redirect(`/saler/${path}?success=updated`);
        } catch (err) {
            res.redirect(`/saler/${path}?error=${encodeURIComponent('Không thể cập nhật: ' + err.message)}`);
        }
    });
}

export default router;
