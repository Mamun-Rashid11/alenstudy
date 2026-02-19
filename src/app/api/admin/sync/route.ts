import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase';
import { getDriveClient, listFiles, DriveFile } from '@/lib/google-drive';

// Helper to parse "01 - Title" format
const parseName = (name: string) => {
    // Try "01 - Title" or "1. Title"
    const match = name.match(/^(\d+)[.\s-]+\s*(.+)$/);
    if (match) {
        return {
            orderIndex: parseInt(match[1]),
            title: match[2].trim(),
        };
    }
    return {
        orderIndex: 999999, // Use a large number instead of MAX_SAFE_INTEGER
        title: name.trim(),
    };
};

export async function POST() {
    const supabase = createAdminClient();
    const rootFolderId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
    const logs: any[] = [];

    if (!rootFolderId) {
        return NextResponse.json({ error: 'Missing GOOGLE_DRIVE_ROOT_FOLDER_ID' }, { status: 500 });
    }

    try {
        const drive = getDriveClient();

        // 1. Fetch Courses
        const courseFolders = await listFiles(rootFolderId);
        let coursesSynced = 0;

        for (const courseFolder of courseFolders) {
            console.log(`Processing item: ${courseFolder.name} (${courseFolder.mimeType})`);
            if (courseFolder.mimeType !== 'application/vnd.google-apps.folder') {
                console.log(`Skipping - not a folder: ${courseFolder.mimeType}`);
                continue;
            }

            const { orderIndex, title } = parseName(courseFolder.name);
            console.log(`Parsed course: ${title} (Index: ${orderIndex})`);
            logs.push({ type: 'parsing', name: courseFolder.name, title, orderIndex });

            const { data: course, error: courseError } = await supabase
                .from('Course')
                .upsert({
                    id: courseFolder.id,
                    driveFolderId: courseFolder.id,
                    title,
                    orderIndex: orderIndex,
                    updatedAt: new Date().toISOString(),
                }, { onConflict: 'driveFolderId' })
                .select()
                .single();

            if (courseError) {
                console.error(`Error syncing course ${title}:`, courseError);
                logs.push({ type: 'course_error', title, error: courseError });
                continue;
            }
            coursesSynced++;

            // 2. Fetch Modules
            const moduleFolders = await listFiles(courseFolder.id);

            for (const moduleFolder of moduleFolders) {
                if (moduleFolder.mimeType !== 'application/vnd.google-apps.folder') continue;

                const { orderIndex: moduleOrder, title: moduleTitle } = parseName(moduleFolder.name);

                const { data: moduleData, error: moduleError } = await supabase
                    .from('Module')
                    .upsert({
                        id: moduleFolder.id,
                        courseId: course.id,
                        driveFolderId: moduleFolder.id,
                        title: moduleTitle,
                        orderIndex: moduleOrder,
                        updatedAt: new Date().toISOString(),
                    }, { onConflict: 'driveFolderId' })
                    .select()
                    .single();

                if (moduleError) {
                    console.error(`Error syncing module ${moduleTitle}:`, moduleError);
                    continue;
                }

                // 3. Fetch Lessons (Videos)
                const lessonFiles = await listFiles(moduleFolder.id);

                for (const lessonFile of lessonFiles) {
                    if (!lessonFile.mimeType.startsWith('video/')) continue;

                    const { orderIndex: lessonOrder, title: lessonTitle } = parseName(lessonFile.name.replace(/\.[^/.]+$/, "")); // Remove extension

                    let duration = 0;
                    if (lessonFile.videoMediaMetadata?.durationMillis) {
                        duration = Math.round(parseInt(lessonFile.videoMediaMetadata.durationMillis) / 1000);
                    }

                    const { error: lessonError } = await supabase
                        .from('Lesson')
                        .upsert({
                            id: lessonFile.id,
                            moduleId: moduleData.id,
                            driveFileId: lessonFile.id,
                            title: lessonTitle,
                            mimeType: lessonFile.mimeType,
                            durationSeconds: duration,
                            orderIndex: lessonOrder,
                            isArchived: false,
                            updatedAt: new Date().toISOString(),
                        }, { onConflict: 'driveFileId' });

                    if (lessonError) {
                        console.error(`Error syncing lesson ${lessonTitle}:`, lessonError);
                    }
                }
            }
        }

        // Update last sync time
        await supabase.from('Settings').upsert({ key: 'last_sync', value: new Date().toISOString() });

        return NextResponse.json({ success: true, coursesSynced, logs: logs });
    } catch (error: any) {
        console.error('Sync failed:', error);
        return NextResponse.json({ error: error.message, logs: logs }, { status: 500 });
    }
}
