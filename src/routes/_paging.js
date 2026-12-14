// Tiện ích phân trang dùng chung
export function getPaging(req, defaultLimit = 10) {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || defaultLimit, 1), 100);
    return { page, limit, offset: (page - 1) * limit };
}

/** Dữ liệu cho partial phân trang; giữ nguyên các query khác (bộ lọc, tìm kiếm) */
export function buildPagination(req, page, limit, total) {
    const totalPages = Math.max(Math.ceil(total / limit), 1);
    const params = new URLSearchParams(req.query);
    const urlFor = p => {
        params.set('page', p);
        return `${req.baseUrl}${req.path}?${params.toString()}`;
    };
    const pages = [];
    for (let p = Math.max(1, page - 2); p <= Math.min(totalPages, page + 2); p++) {
        pages.push({ number: p, url: urlFor(p), active: p === page });
    }
    return {
        total,
        page,
        totalPages,
        pages,
        hasPrev: page > 1,
        hasNext: page < totalPages,
        prevUrl: urlFor(page - 1),
        nextUrl: urlFor(page + 1),
        from: total ? (page - 1) * limit + 1 : 0,
        to: Math.min(page * limit, total)
    };
}
