import Link from 'next/link'
import { createClient } from '@/lib/supabase'
import { VideoPlayer } from '@/components/video-player'
import { Button, buttonVariants } from '@/components/ui/button'
import { ChevronRight, ChevronLeft, FileText, Link as LinkIcon } from 'lucide-react'

export const revalidate = 0;

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
    const { lessonId } = await params;
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return null

    // 1. Fetch Lesson Details
    const { data: lesson } = await supabase
        .from('Lesson')
        .select(`
      *,
      modules:Module (
        id,
        title,
        courseId,
        courses:Course (id, title)
      ),
      lessonResources:LessonResource (*)
    `)
        .eq('id', lessonId)
        .single()

    if (!lesson) return <div>Lesson not found</div>

    // 2. Fetch User Progress
    const { data: progress } = await supabase
        .from('Progress')
        .select('*')
        .eq('userId', user.id)
        .eq('lessonId', lessonId)
        .single()

    // 3. Find Previous/Next Lessons
    const { data: moduleLessons } = await supabase
        .from('Lesson')
        .select('id, title, orderIndex')
        .eq('moduleId', lesson.modules.id)
        .order('orderIndex')

    const currentIndex = moduleLessons?.findIndex(l => l.id === lesson.id) ?? -1
    const prevLesson = currentIndex > 0 ? moduleLessons?.[currentIndex - 1] : null
    const nextLesson = currentIndex !== -1 && moduleLessons && currentIndex < moduleLessons.length - 1
        ? moduleLessons[currentIndex + 1]
        : null

    return (
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Main Content */}
            <div className="lg:col-span-2 space-y-6">
                <div>
                    <nav className="text-sm text-gray-500 mb-2">
                        <Link href="/dashboard" className="hover:text-indigo-600">Dashboard</Link>
                        {' > '}
                        <Link href={`/course/${lesson.modules.courses.id}`} className="hover:text-indigo-600">
                            {lesson.modules.courses.title}
                        </Link>
                        {' > '}
                        <span>{lesson.modules.title}</span>
                    </nav>
                    <h1 className="text-2xl font-bold text-gray-900">{lesson.title}</h1>
                </div>

                <VideoPlayer
                    lessonId={lesson.id}
                    initialPosition={progress?.lastPosition || 0}
                    isDone={progress?.isDone || false}
                    nextLessonId={nextLesson?.id}
                />

                <div className="flex items-center justify-between pt-4 border-t">
                    {prevLesson ? (
                        <Link
                            href={`/lesson/${prevLesson.id}`}
                            className={buttonVariants({ variant: "outline" })}
                        >
                            <ChevronLeft className="mr-2 h-4 w-4" />
                            Previous: {prevLesson.title}
                        </Link>
                    ) : (
                        <div />
                    )}

                    {nextLesson ? (
                        <Link
                            href={`/lesson/${nextLesson.id}`}
                            className={buttonVariants()}
                        >
                            Next: {nextLesson.title}
                            <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                    ) : (
                        <Link
                            href={`/course/${lesson.modules.courses.id}`}
                            className={buttonVariants({ variant: "outline" })}
                        >
                            Back to Course
                        </Link>
                    )}
                </div>
            </div>

            {/* Sidebar / Resources */}
            <div className="lg:col-span-1 space-y-6">
                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                    <h3 className="font-semibold text-lg mb-4">Lesson Resources</h3>

                    {lesson.lessonResources && lesson.lessonResources.length > 0 ? (
                        <ul className="space-y-3">
                            {lesson.lessonResources.map((res: any) => (
                                <li key={res.id}>
                                    <a
                                        href={res.url || '#'}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-2 p-2 rounded hover:bg-gray-50 text-indigo-600 transition-colors"
                                    >
                                        {res.type === 'link' ? <LinkIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                                        <span className="text-sm font-medium">{res.title}</span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-sm text-gray-500">No resources available for this lesson.</p>
                    )}
                </div>
            </div>
        </div>
    )
}
