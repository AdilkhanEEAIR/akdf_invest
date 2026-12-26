import { MeetingView } from "./meeting-view";
import { MeetingsView } from "./meetings-view";

interface MeetingPageProps {
  params: Promise<{ id: string }>;
}

export function AnalystMeetingsPage() {
  return <MeetingsView role="analyst" />;
}

export function BoardMeetingsPage() {
  return <MeetingsView role="board" />;
}

export async function AnalystMeetingPage({ params }: MeetingPageProps) {
  return <MeetingView role="analyst" meetingId={(await params).id} />;
}

export async function BoardMeetingPage({ params }: MeetingPageProps) {
  return <MeetingView role="board" meetingId={(await params).id} />;
}
