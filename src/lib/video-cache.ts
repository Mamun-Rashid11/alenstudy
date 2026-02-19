import fs from 'fs';
import path from 'path';
import { getDriveFileStream } from './google-drive';
import { Readable } from 'stream';

const CACHE_DIR = path.resolve(process.cwd(), '.video_cache');
let CACHE_ENABLED = false;

// Initialize cache with error handling
try {
    if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    // Test write permission
    const testFile = path.join(CACHE_DIR, '.perm_test');
    fs.writeFileSync(testFile, 'test');
    fs.unlinkSync(testFile);
    CACHE_ENABLED = true;
} catch (e) {
    console.warn('Video Caching Disabled (Read-only filesystem or permission error):', e);
}

export const getCachePath = (fileId: string): string => {
    return path.join(CACHE_DIR, `${fileId}.mp4`);
};

export const isCached = (fileId: string): boolean => {
    if (!CACHE_ENABLED) return false;
    try {
        const filePath = getCachePath(fileId);
        return fs.existsSync(filePath) && fs.statSync(filePath).size > 0;
    } catch (e) {
        return false;
    }
};

export const getCachedStream = (fileId: string, range?: { start: number, end: number }): Readable | null => {
    if (!CACHE_ENABLED || !isCached(fileId)) return null;
    try {
        const filePath = getCachePath(fileId);
        if (range) {
            return fs.createReadStream(filePath, { start: range.start, end: range.end });
        }
        return fs.createReadStream(filePath);
    } catch (e) {
        console.error('Failed to read from cache:', e);
        return null;
    }
};

export const getCacheStats = (fileId: string) => {
    if (!CACHE_ENABLED) return null;
    try {
        const filePath = getCachePath(fileId);
        if (!fs.existsSync(filePath)) return null;
        return fs.statSync(filePath);
    } catch (e) {
        return null;
    }
}

export const formatCacheKey = (fileId: string) => fileId;

const activeDownloads = new Set<string>();

export const triggerCacheDownload = async (fileId: string) => {
    if (!CACHE_ENABLED || isCached(fileId) || activeDownloads.has(fileId)) return;

    console.log(`Starting background cache download for ${fileId}`);
    activeDownloads.add(fileId);
    const filePath = getCachePath(fileId);
    const tempPath = `${filePath}.tmp`;

    try {
        const stream = await getDriveFileStream(fileId);
        const writeStream = fs.createWriteStream(tempPath);

        stream.pipe(writeStream);

        writeStream.on('finish', () => {
            try {
                fs.renameSync(tempPath, filePath);
                activeDownloads.delete(fileId);
                console.log(`Cache download complete for ${fileId}`);
            } catch (renameError) {
                console.error(`Failed to rename cache file for ${fileId}`, renameError);
                activeDownloads.delete(fileId);
            }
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
