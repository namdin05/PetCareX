// Khởi tạo database: chạy database/schema.sql (+ seed.sql nếu có --seed)
//   npm run db:init          -> chỉ tạo bảng & trigger (XOÁ dữ liệu cũ!)
//   npm run db:init -- --seed -> tạo bảng + dữ liệu mẫu
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import db from '../config/database.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../database');
const files = ['schema.sql'];
if (process.argv.includes('--seed')) files.push('seed.sql');

try {
    for (const file of files) {
        console.log(`Running ${file} ...`);
        await db.raw(fs.readFileSync(path.join(root, file), 'utf8'));
    }
    console.log('Database is ready.');
} catch (err) {
    console.error('Database init failed:', err.message);
    process.exitCode = 1;
} finally {
    await db.destroy();
}
