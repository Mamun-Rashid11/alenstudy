'use server'

import { createClient } from '@/lib/supabase'
import { revalidatePath } from 'next/cache'

export async function updateProgress(lessonId: string, isDone: boolean, position: number) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: 'Unauthorized' }

    console.log(`Updating progress for user ${user.id}, lesson ${lessonId}: start`);

    const { error } = await supabase
        .from('Progress')
        .upsert({
            userId: user.id,
            lessonId: lessonId,
            isDone: isDone,
            lastPosition: Math.floor(position),
            updatedAt: new Date().toISOString()
        }, { onConflict: 'userId, lessonId' })

    if (error) {
        console.error('Error updating progress:', JSON.stringify(error, null, 2))
        return { error: 'Failed to update progress' }
    }
    console.log(`Updating progress for user ${user.id}, lesson ${lessonId}: success`);

    if (isDone) {
        revalidatePath(`/dashboard`)
        // revalidatePath(`/course/[id]`) // Only if we knew the course ID
    }

    return { success: true }
}
