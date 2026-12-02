// Seeds the app with demo data so all three roles can be tested end-to-end.
// Idempotent: safe to run multiple times — skips records that already exist.
//
// Run: npm run seed
//
// Demo accounts (all use password: "password"):
//   student:    student@example.com
//   contractor: contractor@example.com
//   workers:    worker-one@example.com / worker-two@example.com
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

async function seed() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set in backend/.env');
  const pool = new Pool({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });

  try {
    const users = [
      { name: 'Aarav Student', email: 'student@example.com', role: 'student' },
      { name: 'Cass Contractor', email: 'contractor@example.com', role: 'contractor' },
      { name: 'Worker One', email: 'worker-one@example.com', role: 'worker' },
      { name: 'Worker Two', email: 'worker-two@example.com', role: 'worker' }
    ];

    for (const u of users) {
      const exists = await pool.query('SELECT 1 FROM users WHERE email = $1 LIMIT 1', [u.email]);
      if (exists.rowCount) {
        console.log('exists:', u.email);
        continue;
      }
      await pool.query(
        'INSERT INTO users (name, email, role, password_hash) VALUES ($1, $2, $3, $4)',
        [u.name, u.email, u.role, await bcrypt.hash('password', 10)]
      );
      console.log('created user:', u.email, '(' + u.role + ')');
    }

    for (const email of ['worker-one@example.com', 'worker-two@example.com']) {
      const uid = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
      if (!uid.rowCount) continue;
      const av = await pool.query('SELECT 1 FROM worker_availability WHERE worker_id = $1', [
        uid.rows[0].id
      ]);
      if (!av.rowCount) {
        await pool.query('INSERT INTO worker_availability (worker_id, is_available) VALUES ($1, TRUE)', [
          uid.rows[0].id
        ]);
        console.log('created availability:', email);
      }
    }

    const locations = [
      { name: 'Main Library - Study Hall', description: 'Second floor, east wing' },
      { name: 'Cafeteria', description: 'Ground floor, main dining area' },
      { name: 'Block A - Restrooms', description: 'First floor, block A' },
      { name: 'Gymnasium', description: 'Ground floor, sports complex' },
      { name: 'Block B - Lecture Hall 101', description: 'Ground floor, west corridor' },
      { name: 'Block B - Lecture Hall 204', description: 'Second floor, north wing' },
      { name: 'Computer Science Lab 1', description: 'Third floor, tech building' },
      { name: 'Computer Science Lab 2', description: 'Third floor, south wing' },
      { name: 'Engineering Workshop', description: 'Ground floor, annex building' },
      { name: 'Student Center Lounge', description: 'First floor, central atrium' },
      { name: 'Auditorium Foyer', description: 'Main entrance, cultural block' },
      { name: 'Hostel 1 - Common Room', description: 'Ground floor, boys hostel 1' },
      { name: 'Hostel 2 - Dining Mess', description: 'Ground floor, girls hostel 2' },
      { name: 'Chemistry Lab Corridor', description: 'Second floor, science block' },
      { name: 'Physics Lab - East', description: 'First floor, science block' },
      { name: 'Administration Reception', description: 'Ground floor, admin block' },
      { name: 'Medical & First Aid Room', description: 'Ground floor, student welfare wing' },
      { name: 'Parking Lot - Gate 2', description: 'North campus bicycle & scooter bay' },
      { name: 'Outdoor Amphitheater', description: 'Central lawn, stage steps' },
      { name: 'Indoor Badminton Court', description: 'First floor, sports complex' }
    ];

    for (const loc of locations) {
      const exists = await pool.query('SELECT 1 FROM locations WHERE name = $1 LIMIT 1', [loc.name]);
      if (exists.rowCount) {
        console.log('exists:', loc.name);
        continue;
      }
      await pool.query('INSERT INTO locations (name, description) VALUES ($1, $2)', [
        loc.name,
        loc.description
      ]);
      console.log('created location:', loc.name);
    }

    console.log('\nSeed complete. Demo password for all accounts: "password"');
  } finally {
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
