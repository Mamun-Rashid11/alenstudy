import Link from 'next/link'
import { createClient } from '@/lib/supabase'
import { Card, CardHeader, CardTitle, CardContent, CardFooter, CardDescription } from '@/components/ui/card'
import { Button, buttonVariants } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { PlayCircle } from 'lucide-react'

export const revalidate = 0; // Ensure fresh data on navigation

export default async function DashboardPage() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return null

    // Fetch courses with hierarchy to count lessons
    const { data: courses } = await supabase
        .from('Course')
        .select(`
      id, 
      title, 
      modules:Module (
        id,
        lessons:Lesson (id)
      )
    `)
        .order('orderIndex')

    // Fetch user progress
    const { data: userProgress } = await supabase
        .from('Progress')
        .select('lessonId, isDone')
        .eq('userId', user.id)
        .eq('isDone', true)

    const completedLessonIds = new Set(userProgress?.map((p: any) => p.lessonId));

    return (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {courses?.map(course => {
                let totalLessons = 0;
                course.modules.forEach((m: any) => {
                    totalLessons += m.lessons.length;
                });

                let completedLessons = 0;
                course.modules.forEach((m: any) => {
                    m.lessons.forEach((l: any) => {
                        if (completedLessonIds.has(l.id)) {
                            completedLessons++;
                        }
                    });
                });

                const progressPercent = totalLessons > 0 ? (completedLessons / totalLessons) * 100 : 0;

                return (
                    <Card key={course.id} className="flex flex-col">
                        <CardHeader>
                            <CardTitle>{course.title}</CardTitle>
                            <CardDescription>{totalLessons} Lessons</CardDescription>
                        </CardHeader>
                        <CardContent className="flex-grow">
                            <div className="space-y-2">
                                <div className="flex justify-between text-sm">
                                    <span>Progress</span>
                                    <span>{Math.round(progressPercent)}%</span>
                                </div>
                                <Progress value={progressPercent} className="h-2 bg-gray-100" />
                            </div>
                        </CardContent>
                        <CardFooter>
                            <Link
                                href={`/course/${course.id}`}
                                className={buttonVariants({ className: "w-full" })}
                            >
                                <PlayCircle className="mr-2 h-4 w-4" />
                                Continue Learning
                            </Link>
                        </CardFooter>
                    </Card>
                )
            })}

            {(!courses || courses.length === 0) && (
                <div className="col-span-full text-center py-10 text-gray-500">
                    No courses found. Please run the sync process.
                </div>
            )}
        </div>
    )
}
