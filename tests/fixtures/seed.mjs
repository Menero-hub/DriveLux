import { hashPassword } from '../../backend/security/password.mjs';
import { seedCars } from './vehicles.mjs';
export function seedTestData(db) {
    if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n) {
        return;
    }
    const insertUser = db.prepare('INSERT INTO users(full_name,email,phone,password_hash,role,is_owner,verified) VALUES (?,?,?,?,?,?,?)');
    {
        const shared = hashPassword('Admin@123456');
        insertUser.run('Quản trị DriveLux', 'admin@drivelux.local', '0900000001', shared, 'ADMIN', 0, 1);
        insertUser.run('Nguyễn Hoàng Nam', 'owner@demo.test', '0900000002', shared, 'USER', 1, 1);
        insertUser.run('Trần Minh Anh', 'renter@demo.test', '0900000003', shared, 'USER', 0, 1);
        insertUser.run('Lê Thu Hà', 'owner2@demo.test', '0900000004', shared, 'USER', 1, 1);
    }
    for (const [key, value] of Object.entries({
        serviceFeePercent: '5', insuranceFeePercent: '10', commissionPercent: '15', bookingBufferHours: '2', ownerApprovalMinutes: '120', paymentMinutes: '30', lateGraceMinutes: '30'
    })) {
        db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run(key, value);
    }
    const add = db.prepare(`INSERT INTO cars(owner_id,brand,model,year,category,seats,transmission,fuel,city,location,price_day,weekend_price,deposit,instant_book,delivery_fee,image,description,features,status,insurance_expiry,inspection_expiry)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'APPROVED','2028-12-31','2028-12-31')`);
    for (const c of seedCars)
        add.run(...c);
}
