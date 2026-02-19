import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// Manually load .env.local
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
    console.log('Loading .env.local...');
    const envConfig = fs.readFileSync(envPath, 'utf-8');
    const lines = envConfig.split(/\r?\n/);
    lines.forEach(line => {
        // Simple parser
        const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
        if (match) {
            const key = match[1].trim();
            let value = match[2]?.trim() || '';
            if (value.startsWith('"') && value.endsWith('"')) {
                value = value.slice(1, -1);
            }
            process.env[key] = value;
        }
    });
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Supabase URL or Service Role Key');
    console.log('URL:', supabaseUrl);
    console.log('Key:', supabaseKey ? 'Set' : 'Missing');
    process.exit(1);
}

console.log('Initializing Supabase client...');
const adminSb = createClient(supabaseUrl, supabaseKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

async function testProgress() {
    console.log('Testing progress update...');

    // 1. Get a user
    const { data: users, error: userError } = await adminSb.auth.admin.listUsers();
    if (userError || !users.users.length) {
        console.error('No users found', userError);
        return;
    }
    const userId = users.users[0].id; // This is a UUID from auth schema
    console.log(`Using user: ${userId}`);

    // 2. Get a lesson
    const { data: lesson, error: lessonError } = await adminSb.from('Lesson').select('id').limit(1).single();
    if (lessonError) {
        console.error('No lesson found', lessonError);
        return;
    }
    console.log(`Using lesson: ${lesson.id}`);

    // 3. Try to Upsert Progress
    console.log('Attempting Upsert...');
    // Note: userId in Progress table is TEXT, but our variable causes it to be UUID?
    // JS variable is string.

    const { data, error } = await adminSb
        .from('Progress')
        .upsert({
            userId: userId,
            lessonId: lesson.id,
            isDone: true,
            lastPosition: 100,
            updatedAt: new Date().toISOString()
        }, { onConflict: 'userId, lessonId' })
        .select();

    if (error) {
        console.error('Upsert Error FULL:', JSON.stringify(error, null, 2));
    } else {
        console.log('Upsert Success:', data);
    }
}

testProgress();
