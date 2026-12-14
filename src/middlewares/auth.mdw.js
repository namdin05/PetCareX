// Vai trò trong session.authUser.role:
//   customer | manager | receptionist | doctor | saler
export const ROLE_BY_POSITION = {
    'Branch Manager': 'manager',
    'Receptionist': 'receptionist',
    'Doctor': 'doctor',
    'Sales Staff': 'saler'
};

export const HOME_BY_ROLE = {
    customer: '/customer',
    manager: '/manager',
    receptionist: '/receptionist',
    doctor: '/doctor',
    saler: '/saler'
};

export function isAuth(req, res, next) {
    if (!req.session.isAuth || !req.session.authUser) {
        req.session.retUrl = req.originalUrl;
        return res.redirect('/signin');
    }
    next();
}

function requireRole(role) {
    return function (req, res, next) {
        if (req.session.authUser?.role !== role) {
            return res.status(403).render('403', { layout: false });
        }
        next();
    };
}

export const isCustomer = requireRole('customer');
export const isManager = requireRole('manager');
export const isReceptionist = requireRole('receptionist');
export const isDoctor = requireRole('doctor');
export const isSaler = requireRole('saler');
