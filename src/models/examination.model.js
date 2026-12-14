import db from '../config/database.js';

/**
 * Tạo bệnh án + (tuỳ chọn) toa thuốc, rồi đánh dấu lịch hẹn Completed.
 * Trigger trong DB: kiểm tra Doctor, trừ kho thuốc, tự sinh hoá đơn dịch vụ.
 */
export function createExamination({ appointment, staff_username, symptoms, diagnosis, re_examination_date, items }) {
    return db.transaction(async trx => {
        const [exam] = await trx('medical_examination').insert({
            pet_id: appointment.pet_id,
            appointment_id: appointment.appointment_id,
            staff_username,
            symptoms,
            diagnosis,
            re_examination_date: re_examination_date || null
        }).returning('*');

        const validItems = (items || []).filter(i => Number(i.medicine_id) && Number(i.quantity) > 0);
        if (validItems.length) {
            const [p] = await trx('prescription').insert({ examination_id: exam.examination_id }).returning('*');
            for (const i of validItems) {
                const med = await trx('medicine').where('medicine_id', i.medicine_id).first();
                if (!med) throw new Error('Thuốc không tồn tại.');
                if (med.stock_quantity < Number(i.quantity)) {
                    throw new Error(`Thuốc "${med.medicine_name}" chỉ còn ${med.stock_quantity} ${med.unit || ''} trong kho.`);
                }
                await trx('prescription_item').insert({
                    prescription_id: p.prescription_id,
                    medicine_id: Number(i.medicine_id),
                    quantity: Number(i.quantity),
                    dosage: i.dosage || null
                });
            }
        }

        await trx('appointment')
            .where('appointment_id', appointment.appointment_id)
            .update({ status: re_examination_date ? 'Need re-exam' : 'Completed' });

        // Dự phòng khi DB chưa cài trigger sinh hoá đơn
        const invoice = await trx('invoice').where('appointment_id', appointment.appointment_id).first();
        if (!invoice) {
            const sum = await trx('appointment_service').where('appointment_id', appointment.appointment_id)
                .sum('line_total as total').first();
            await trx('invoice').insert({
                appointment_id: appointment.appointment_id,
                username: appointment.username,
                total_price: sum.total || 0,
                payment_status: 'Pending'
            });
        }
        return exam;
    });
}

export function getByAppointment(appointmentId) {
    return db('medical_examination as m')
        .join('staff as s', 'm.staff_username', 's.username')
        .where('m.appointment_id', appointmentId)
        .select('m.*', 's.full_name as doctor_name')
        .first();
}

export function getPrescriptionItems(examinationId) {
    return db('prescription as pr')
        .join('prescription_item as pi', 'pr.prescription_id', 'pi.prescription_id')
        .join('medicine as me', 'pi.medicine_id', 'me.medicine_id')
        .where('pr.examination_id', examinationId)
        .select('me.medicine_name', 'me.unit', 'me.form', 'pi.quantity', 'pi.dosage');
}
