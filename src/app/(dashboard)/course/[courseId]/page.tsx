import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { AccordionItem } from '@/components/ui/accordion';
import { CheckCircle, Circle, PlayCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const revalidate = 0;

export default async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
    const { courseId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return null;

    const { data: course } = await supabase
        .from('Course')
        .select(`
      id,
      title,
      modules:Module (
        id,
        title,
        orderIndex,
        lessons:Lesson (
          id,
          title,
          durationSeconds,
          orderIndex
        )
      )
    `)
        .eq('id', courseId)
        .single();

    if (!course) {
        return <div>Course not found</div>;
    }

    // Sort modules and lessons
    course.modules.sort((a: any, b: any) => a.orderIndex - b.orderIndex);
    course.modules.forEach((m: any) => {
        m.lessons.sort((a: any, b: any) => a.orderIndex - b.orderIndex);
    });

    // Fetch progress
    const { data: progressData } = await supabase
        .from('Progress')
        .select('lessonId, isDone')
        .eq('userId', user.id);

    const doneLessonIds = new Set(progressData?.filter((p: any) => p.isDone).map((p: any) => p.lessonId));

    // Helper to format duration
    const formatDuration = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    return (
        <div className="max-w-4xl mx-auto">
            <div className="mb-8">
                <Link href="/dashboard" className="text-sm text-gray-500 hover:text-gray-900 mb-4 inline-block">
                    &larr; Back to Dashboard
                </Link>
                <h1 className="text-3xl font-bold text-gray-900 mb-6">{course.title}</h1>

                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mb-8">
                    <div className="flex justify-between items-center mb-2">
                        <span className="text-sm font-medium text-gray-700">Course Progress</span>
                        <span className="text-sm font-medium text-gray-900">{Math.round((doneLessonIds.size / (course.modules.reduce((acc: number, m: any) => acc + m.lessons.length, 0) || 1)) * 100)}% Completed</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2.5">
                        <div
                            className="bg-indigo-600 h-2.5 rounded-full transition-all duration-500 ease-in-out"
                            style={{ width: `${Math.round((doneLessonIds.size / (course.modules.reduce((acc: number, m: any) => acc + m.lessons.length, 0) || 1)) * 100)}%` }}
                        ></div>
                    </div>
                </div>
            </div>

            <div className="space-y-4">
                {course.modules.map((module: any) => (
                    <AccordionItem key={module.id} title={module.title} defaultOpen={true}>
                        <div className="divide-y divide-gray-100">
                            {module.lessons.map((lesson: any) => {
                                const isDone = doneLessonIds.has(lesson.id);
                                return (
                                    <Link
                                        key={lesson.id}
                                        href={`/lesson/${lesson.id}`}
                                        className="block hover:bg-gray-50 transition-colors"
                                    >
                                        <div className="px-4 py-4 flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                {isDone ? (
                                                    <CheckCircle className="h-5 w-5 text-green-500" />
                                                ) : (
                                                    <Circle className="h-5 w-5 text-gray-300" />
                                                )}
                                                <div>
                                                    <p className={`font-medium ${isDone ? 'text-gray-900' : 'text-gray-700'}`}>
                                                        {lesson.title}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-4 text-sm text-gray-500">
                                                <span>{formatDuration(lesson.durationSeconds)}</span>
                                                <PlayCircle className="h-4 w-4" />
                                            </div>
                                        </div>
                                    </Link>
                                );
                            })}
                            {module.lessons.length === 0 && (
                                <div className="px-4 py-4 text-sm text-gray-500 italic">No lessons in this module.</div>
                            )}
                        </div>
                    </AccordionItem>
                ))}
            </div>
        </div>
    );
}
