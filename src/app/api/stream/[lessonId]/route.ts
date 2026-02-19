import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { createAdminClient } from '@/lib/supabase';
import { getFileMetadata, getDriveFileStream } from '@/lib/google-drive';
import { isCached, getCachedStream, getCacheStats, triggerCacheDownload } from '@/lib/video-cache';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ lessonId: string }> }
) {
    const { lessonId } = await params;
    const supabase = await createClient();
    const adminSupabase = createAdminClient();

    // 1. Auth Check
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 2. Get Drive File ID from DB
    const { data: lesson, error: lessonError } = await adminSupabase
        .from('Lesson')
        .select('driveFileId, mimeType')
        .eq('id', lessonId)
        .single();

    if (lessonError || !lesson) {
        return NextResponse.json({ error: 'Lesson not found' }, { status: 404 });
    }

    // 3. Check Local Cache (FAST PATH)
    try {
        // Trigger background download if not fully cached
        if (!isCached(lesson.driveFileId)) {
            triggerCacheDownload(lesson.driveFileId).catch(err => console.error("Background download error", err));
        } else {
            // Serve from Cache
            console.log(`Serving from local cache: ${lesson.driveFileId}`);
            const stats = getCacheStats(lesson.driveFileId);
            if (stats && stats.size > 0) {
                const fileSize = stats.size;
                const range = request.headers.get('range') || 'bytes=0-';

                const parts = range.replace(/bytes=/, "").split("-");
                const start = parseInt(parts[0], 10);
                const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
                const chunksize = (end - start) + 1;

                const stream = getCachedStream(lesson.driveFileId, { start, end });
                if (stream) {
                    const headers: HeadersInit = {
                        'Content-Type': lesson.mimeType || 'video/mp4',
                        'Content-Length': chunksize.toString(),
                        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                        'Accept-Ranges': 'bytes',
                        'Cache-Control': 'public, max-age=31536000, immutable',
                    };

                    // Convert Node stream to Web stream
                    const webStream = new ReadableStream({
                        start(controller) {
                            stream.on('data', (chunk) => controller.enqueue(chunk));
                            stream.on('end', () => controller.close());
                            stream.on('error', (err) => controller.error(err));
                        }
                    });

                    // @ts-ignore
                    return new NextResponse(webStream, { status: 206, headers });
                }
            }
        }
    } catch (e) {
        console.error("Cache read error, falling back to proxy", e);
    }

    // 4. Proxy Fallback (SLOW PATH)
    try {
        const { size, contentType } = await getFileMetadata(lesson.driveFileId);
        const range = request.headers.get('range') || 'bytes=0-';

        console.log(`Proxying stream for ${lesson.driveFileId}, Range: ${range}`);

        const stream = await getDriveFileStream(lesson.driveFileId, range);

        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : size - 1;
        const chunksize = (end - start) + 1;

        const headers: HeadersInit = {
            'Content-Type': contentType,
            'Content-Length': chunksize.toString(),
            'Content-Range': `bytes ${start}-${end}/${size}`,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=31536000, immutable',
        };

        const webStream = new ReadableStream({
            start(controller) {
                stream.on('data', (chunk) => controller.enqueue(chunk));
                stream.on('end', () => controller.close());
                stream.on('error', (err) => controller.error(err));
            }
        });

        // @ts-ignore
        return new NextResponse(webStream, {
            status: 206,
            headers,
        });

    } catch (error: any) {
        console.error('Streaming error:', error);
        return NextResponse.json({ error: 'Streaming failed' }, { status: 500 });
    }
}
