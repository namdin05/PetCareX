import express from 'express';
import session from 'express-session';
import { engine } from 'express-handlebars';
import expressHandlebarsSections from 'express-handlebars-sections';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';

import helpers from './helpers/handlebars.js';
import { isAuth, isCustomer, isManager, isDoctor, isReceptionist, isSaler } from './middlewares/auth.mdw.js';

import accountRoute from './routes/account.route.js';
import profileRoute from './routes/profile.route.js';
import customerRoute from './routes/customer.route.js';
import doctorRoute from './routes/doctor.route.js';
import receptionistRoute from './routes/receptionist.route.js';
import salerRoute from './routes/saler.route.js';
import managerRoute from './routes/manager.route.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

if (isProduction && !process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET is required in production.');
}
if (isProduction) {
    app.set('trust proxy', 1);
}

/* ================= STATIC & BODY ================= */
app.use('/static', express.static(path.join(__dirname, 'static')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

/* ================= VIEW ENGINE ================= */
app.engine('hbs', engine({
    extname: '.hbs',
    defaultLayout: 'main',
    layoutsDir: path.join(__dirname, 'views/layouts'),
    partialsDir: path.join(__dirname, 'views/partials'),
    helpers: {
        ...helpers,
        section: expressHandlebarsSections()
    }
}));
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, 'views'));

/* ================= SESSION ================= */
app.use(session({
    secret: process.env.SESSION_SECRET || 'petcare-dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: isProduction,
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 1000 * 60 * 60 * 24
    }
}));

app.use((req, res, next) => {
    res.locals.isAuth = req.session.isAuth || false;
    res.locals.authUser = req.session.authUser || null;
    next();
});

/* ================= ROUTES ================= */
app.use('/', accountRoute);
app.use('/profile', isAuth, profileRoute);

app.use('/customer', isAuth, isCustomer, customerRoute);
app.use('/doctor', isAuth, isDoctor, doctorRoute);
app.use('/receptionist', isAuth, isReceptionist, receptionistRoute);
app.use('/saler', isAuth, isSaler, salerRoute);
app.use('/manager', isAuth, isManager, managerRoute);

/* ================= ERRORS ================= */
app.use((req, res) => {
    res.status(404).render('403', { layout: false, code: 404, message: 'Không tìm thấy trang bạn yêu cầu.' });
});

app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).render('403', { layout: false, code: 500, message: 'Đã có lỗi xảy ra. Vui lòng thử lại sau.' });
});

app.listen(PORT, () => {
    console.log(`PetCare is running at http://localhost:${PORT}`);
});
