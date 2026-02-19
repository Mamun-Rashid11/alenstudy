import { listFiles } from '../../src/lib/google-drive.ts';
import fs from 'fs';
import path from 'path';

// Manually load .env.local
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf-8');
    envConfig.split('\n').forEach(line => {
        const match = line.match(/^([^=]+)=(.*)$/);
        if (match) {
            const key = match[1].trim();
            let value = match[2].trim();
            // Remove quotes if present
            if (value.startsWith('"') && value.endsWith('"')) {
                value = value.slice(1, -1);
            }
            if (key === 'GOOGLE_DRIVE_PRIVATE_KEY') {
                value = value.replace(/\\n/g, '\n');
            }
            process.env[key] = value;
        }
    });
} else {
    console.warn('.env.local not found at', envPath);
}

async function testConnection() {
    try {
        const folderId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
        if (!folderId) {
            console.error('Error: GOOGLE_DRIVE_ROOT_FOLDER_ID is not set in environment.');
            return;
        }

        console.log(`Testing connection with Folder ID: ${folderId}`);
        console.log(`Using Client Email: ${process.env.GOOGLE_DRIVE_CLIENT_EMAIL}`);

        const files = await listFiles(folderId);

        console.log('Connection Successful!');
        console.log(`Found ${files.length} files.`);
        files.slice(0, 5).forEach(f => console.log(`- ${f.name} (${f.id})`));

    } catch (error) {
        console.error('Connection Failed:', error);
        if (error instanceof Error) {
            console.error(error.message);
        }
    }
}

testConnection();
