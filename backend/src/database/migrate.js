const fs = require('fs');
const path = require('path');
const db = require('../config/database');

async function runMigrations() {
  try {
    console.log('Running database migrations...');
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    await db.exec(schema);
    console.log('✅ Database migrations completed successfully');
    if (require.main === module) process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    if (require.main === module) process.exit(1);
    else throw error;
  }
}

module.exports = runMigrations;