import fs from 'fs';
import path from 'path';
import { getDriveFileStream } from './google-drive';
import { Readable } from 'stream';

const CACHE_DIR = path.resolve(process.cwd(), '.video_cache');

// Ensure cache directory exists
if (!fs.existsSync(CACHE_DIR)) {
    try {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
    } catch (e) {
        console.error('Failed to create cache directory:', e);
    }
}

export const getCachePath = (fileId: string): string => {
    return path.join(CACHE_DIR, `${fileId}.mp4`);
};

export const isCached = (fileId: string): boolean => {
    const filePath = getCachePath(fileId);
    // Check if file exists and has non-zero size (basic check)
    // Ideally we track completion status, but for now existence is our flag
    return fs.existsSync(filePath) && fs.statSync(filePath).size > 0;
};

// Returns a readable stream from cache if it exists
export const getCachedStream = (fileId: string, range?: { start: number, end: number }): Readable | null => {
    const filePath = getCachePath(fileId);
    if (!isCached(fileId)) return null;

    if (range) {
        return fs.createReadStream(filePath, { start: range.start, end: range.end });
    }
    return fs.createReadStream(filePath);
};

export const getCacheStats = (fileId: string) => {
    const filePath = getCachePath(fileId);
    if (!fs.existsSync(filePath)) return null;
    return fs.statSync(filePath);
}

// Downloads file from drive to cache in background
// Returns a promise that resolves when download starts (not finishes)
export const formatCacheKey = (fileId: string) => fileId;

const activeDownloads = new Set<string>();

export const triggerCacheDownload = async (fileId: string) => {
    if (isCached(fileId) || activeDownloads.has(fileId)) return;

    console.log(`Starting background cache download for ${fileId}`);
    activeDownloads.add(fileId);
    const filePath = getCachePath(fileId);
    const tempPath = `${filePath}.tmp`;

    try {
        const stream = await getDriveFileStream(fileId);
        const writeStream = fs.createWriteStream(tempPath);

        stream.pipe(writeStream);

        writeStream.on('finish', () => {
            fs.renameSync(tempPath, filePath);
            activeDownloads.delete(fileId);
            console.log(`Cache download complete for ${fileId}`);
        });

        writeStream.on('error', (err) => {
            console.error(`Cache download failed for ${fileId}`, err);
            activeDownloads.delete(fileId);
            if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        });

    } catch (error) {
        console.error(`Failed to start cache download for ${fileId}`, error);
        activeDownloads.delete(fileId);
    }
};
