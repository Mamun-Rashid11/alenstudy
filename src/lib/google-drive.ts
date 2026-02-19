import { google } from 'googleapis';
import { Readable } from 'stream';
import { GaxiosOptions } from 'gaxios';
import https from 'https';

const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];

// Global agent for persistent connections
// keepAlive: true ensures that the connection to Google's API stays open
// This significantly reduces the overhead of SSL handshakes for subsequent chunk requests
const httpsAgent = new https.Agent({ keepAlive: true });

// Cache the drive client so we don't recreate it on every request
let driveClient: any = null;

export const getDriveClient = () => {
    if (driveClient) return driveClient;

    const privateKey = process.env.GOOGLE_DRIVE_PRIVATE_KEY?.replace(/\\n/g, '\n');

    const auth = new google.auth.GoogleAuth({
        credentials: {
            client_email: process.env.GOOGLE_DRIVE_CLIENT_EMAIL,
            private_key: privateKey,
        },
        scopes: SCOPES,
    });

    driveClient = google.drive({ version: 'v3', auth });
    return driveClient;
};

export interface DriveFile {
    id: string;
    name: string;
    mimeType: string;
    parents?: string[];
    videoMediaMetadata?: {
        durationMillis?: string;
    };
}

export const listFiles = async (folderId: string): Promise<DriveFile[]> => {
    const drive = getDriveClient();
    let files: DriveFile[] = [];
    let pageToken: string | undefined = undefined;

    do {
        const res: any = await drive.files.list({
            q: `'${folderId}' in parents and trashed = false`,
            fields: 'nextPageToken, files(id, name, mimeType, parents, videoMediaMetadata)',
            pageToken,
        });

        if (res.data.files) {
            files = files.concat(res.data.files as DriveFile[]);
        }
        pageToken = res.data.nextPageToken || undefined; // Ensure undefined if null
    } while (pageToken);

    return files;
};

export const getFile = async (fileId: string): Promise<DriveFile> => {
    const drive = getDriveClient();
    const res: any = await drive.files.get({
        fileId,
        fields: 'id, name, mimeType, parents, videoMediaMetadata',
    });
    return res.data as DriveFile;
};

export const getFileMetadata = async (fileId: string): Promise<{ size: number, contentType: string }> => {
    const drive = getDriveClient();
    const metadata: any = await drive.files.get({
        fileId,
        fields: 'size, mimeType',
        supportsAllDrives: true
    });
    return {
        size: parseInt(metadata.data.size || '0'),
        contentType: metadata.data.mimeType || 'application/octet-stream'
    };
};

export const getDriveFileStream = async (fileId: string, range?: string): Promise<Readable> => {
    const drive = getDriveClient();
    console.log(`getDriveFileStream called for ${fileId}, range: ${range}`);

    // Explicitly casting to any because headers type definition in googleapis might be strict
    const params: any = {
        fileId,
        alt: 'media',
        supportsAllDrives: true
    };

    const axiosConfig: any = {
        responseType: 'stream',
        headers: {},
        httpsAgent: httpsAgent, // Use the persistent agent
        timeout: 10000 // 10s timeout for initial connection
    };

    if (range) {
        axiosConfig.headers['Range'] = range;
    }

    const res = await drive.files.get(params, axiosConfig);
    return res.data as Readable;
};

// Deprecated wrapper for backward compatibility if needed, but we will update route.ts
export const getFileStream = async (fileId: string, range?: string): Promise<{ stream: Readable, size: number, contentType: string }> => {
    const { size, contentType } = await getFileMetadata(fileId);
    const stream = await getDriveFileStream(fileId, range);
    return { stream, size, contentType };
}
