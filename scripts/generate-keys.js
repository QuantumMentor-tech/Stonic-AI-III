const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Error: Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

// Professional 8-char key: CORTEXA-XXXX-XXXX
function generateProKey() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const blocks = [];
    for (let b = 0; b < 2; b++) {
        let part = '';
        for (let i = 0; i < 4; i++) {
            part += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        blocks.push(part);
    }
    return `CORTEXA-${blocks.join('-')}`;
}

async function bulkGenerate(count) {
    console.log(`Generating ${count} professional keys...`);
    const keys = [];
    for (let i = 0; i < count; i++) {
        keys.push({
            license_key: generateProKey(),
            status: 'active'
        });
    }

    const { data, error } = await supabase
        .from('licenses')
        .insert(keys)
        .select();

    if (error) {
        console.error('Error inserting keys:', error);
    } else {
        console.log('Successfully generated and saved keys:');
        data.forEach(row => console.log(row.license_key));
        console.log('\nCopy these keys and send them to your users via WhatsApp.');
    }
}

const count = process.argv[2] ? parseInt(process.argv[2]) : 35;
bulkGenerate(count);
