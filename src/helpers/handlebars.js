// Handlebars helpers dùng chung cho toàn bộ ứng dụng

function toDate(value) {
    if (!value) return null;
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
}

const helpers = {
    eq: (a, b) => String(a) === String(b),
    ne: (a, b) => String(a) !== String(b),
    gt: (a, b) => Number(a) > Number(b),
    lt: (a, b) => Number(a) < Number(b),
    or: (...args) => args.slice(0, -1).some(Boolean),
    and: (...args) => args.slice(0, -1).every(Boolean),
    not: (a) => !a,

    add: (a, b) => Number(a || 0) + Number(b || 0),
    subtract: (a, b) => Number(a || 0) - Number(b || 0),
    multiply: (a, b) => Number(a || 0) * Number(b || 0),
    divide: (a, b) => (Number(b) ? Number(a || 0) / Number(b) : 0),
    math(op, a, b) {
        a = parseFloat(a); b = parseFloat(b);
        switch (op) {
            case '+': return a + b;
            case '-': return a - b;
            case '*': return a * b;
            case '/': return b ? a / b : 0;
            case '%': return a % b;
            default: return null;
        }
    },

    encode: (value) => encodeURIComponent(value ?? ''),
    // An toàn khi chèn vào <script>: escape <, >, & và ký tự xuống dòng đặc biệt
    json: (context) => JSON.stringify(context ?? null)
        .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'),
    substring: (str, start, length) => (str ? String(str).substring(start, start + length) : ''),
    getInitial: (name) => (name && String(name).trim() ? String(name).trim().charAt(0).toUpperCase() : 'U'),
    limit: (arr, n) => (Array.isArray(arr) ? arr.slice(0, n) : []),
    range(from, to) {
        const out = [];
        for (let i = from; i <= to; i++) out.push(i);
        return out;
    },

    formatDate(date) {
        const d = toDate(date);
        return d ? d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
    },
    formatDateTime(date) {
        const d = toDate(date);
        return d ? d.toLocaleString('vi-VN') : '';
    },
    formatDateForInput(date) {
        const d = toDate(date);
        if (!d) return '';
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${d.getFullYear()}-${mm}-${dd}`;
    },
    formatTime: (time) => (time ? String(time).substring(0, 5) : ''),
    formatCurrency: (amount) => new Intl.NumberFormat('vi-VN').format(Number(amount) || 0),
    formatNumber: (num) => new Intl.NumberFormat('vi-VN').format(Number(num) || 0),
    formatDecimal: (num, places) => (parseFloat(num) || 0).toFixed(typeof places === 'number' ? places : 2),

    statusBadge(status) {
        const map = {
            Scheduled: 'warning', Confirmed: 'info', Completed: 'success', Cancelled: 'secondary',
            'Need re-exam': 'danger', Pending: 'warning', Paid: 'success', Active: 'success'
        };
        return map[status] || 'secondary';
    },
    statusLabel(status) {
        const map = {
            Scheduled: 'Chờ xác nhận', Confirmed: 'Đã xác nhận', Completed: 'Hoàn thành', Cancelled: 'Đã huỷ',
            'Need re-exam': 'Cần tái khám', Pending: 'Chờ thanh toán', Paid: 'Đã thanh toán'
        };
        return map[status] || status;
    }
};

export default helpers;
