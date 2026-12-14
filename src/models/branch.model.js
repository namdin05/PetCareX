import db from '../config/database.js';

export function getAllBranches() {
    return db('branch').orderBy('branch_id');
}

export function findBranchById(branchId) {
    return db('branch').where('branch_id', branchId).first();
}
