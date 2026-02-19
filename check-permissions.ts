import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';

// Load env
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf-8');
    const lines = envConfig.split(/\r?\n/);
    lines.forEach(line => {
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

const getDriveClient = () => {
    const privateKey = process.env.GOOGLE_DRIVE_PRIVATE_KEY?.replace(/\\n/g, '\n');
    const auth = new google.auth.GoogleAuth({
        credentials: {
            client_email: process.env.GOOGLE_DRIVE_CLIENT_EMAIL,
            private_key: privateKey,
        },
        scopes: ['https://www.googleapis.com/auth/drive'], // Full drive scope to check/update permissions
    });
    return google.drive({ version: 'v3', auth });
};

async function checkPermissions() {
    const drive = getDriveClient();
    const fileId = '1dgRbQG8d-ltKQBEssPl3SuIo6UUNA5mH'; // The test file

    try {
        console.log(`Checking permissions for ${fileId}...`);
        const res = await drive.files.get({
            fileId,
            fields: 'permissions',
            supportsAllDrives: true
        });

        console.log('Current Permissions:');
        console.dir(res.data.permissions, { depth: null });

        // Check if "anyone" has "reader" access
        const isPublic = res.data.permissions?.some((p: any) =>
            p.type === 'anyone' && p.role === 'reader'
        );

        if (isPublic) {
            console.log('File is PUBLIC.');
        } else {
            console.log('File is PRIVATE.');
            // Try to make it public
            console.log('Attempting to make PUBLIC...');
            await drive.permissions.create({
                fileId,
                requestBody: {
                    role: 'reader',
                    type: 'anyone',
                },
                supportsAllDrives: true
            });
            console.log('Successfully made file PUBLIC.');
        }

    } catch (e: any) {
        console.error('Error:', e.message);
    }
}

checkPermissions();
