'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateProgress } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { CheckCircle, Circle } from 'lucide-react'

interface VideoPlayerProps {
    lessonId: string
    initialPosition: number
    isDone: boolean
    nextLessonId?: string
}

export function VideoPlayer({ lessonId, initialPosition, isDone: initialIsDone, nextLessonId }: VideoPlayerProps) {
    const videoRef = useRef<HTMLVideoElement>(null)
    const [isDone, setIsDone] = useState(initialIsDone)
    const [saving, setSaving] = useState(false)
    const router = useRouter()

    // Set initial position
    useEffect(() => {
        if (videoRef.current && initialPosition > 0) {
            videoRef.current.currentTime = initialPosition
        }
    }, [initialPosition])

    // Save progress periodically
    useEffect(() => {
        const interval = setInterval(() => {
            if (videoRef.current && !videoRef.current.paused) {
                saveProgress(false)
            }
        }, 10000) // Every 10 seconds

        return () => clearInterval(interval)
    }, [lessonId])

    const saveProgress = async (done: boolean) => {
        if (!videoRef.current) return
        setSaving(true)
        const position = videoRef.current.currentTime
        const result = await updateProgress(lessonId, done, position)

        if (result && result.error) {
            console.error("Failed to save progress:", result.error)
            // Revert optimistic update if needed, but for now just log
        } else if (done) {
            setIsDone(true)
        }
        setSaving(false)
    }

    const handleEnded = () => {
        saveProgress(true)
        if (nextLessonId) {
            // Optional: Auto-advance logic could go here
        }
    }

    const toggleDone = async () => {
        const newDone = !isDone
        setIsDone(newDone) // Optimistic update
        await saveProgress(newDone)
        router.refresh() // Force refresh to get latest server state
    }

    return (
        <div className="space-y-4">
            <div className="relative aspect-video bg-black rounded-lg overflow-hidden shadow-lg">
                <video
                    ref={videoRef}
                    src={`/api/stream/${lessonId}`}
                    className="w-full h-full"
                    controls
                    onEnded={handleEnded}
                    onError={(e) => console.error("Video Error:", e.currentTarget.error)}
                    preload="auto"
                />
            </div>

            <div className="flex items-center justify-between">
                <div className="text-sm text-gray-500">
                    {saving ? 'Saving progress...' : 'Progress saved'}
                </div>

                <Button
                    onClick={toggleDone}
                    variant={isDone ? "default" : "outline"}
                    className="gap-2"
                >
                    {isDone ? (
                        <>
                            <CheckCircle className="h-4 w-4" />
                            Completed
                        </>
                    ) : (
                        <>
                            <Circle className="h-4 w-4" />
                            Mark as Complete
                        </>
                    )}
                </Button>
            </div>
        </div>
    )
}
