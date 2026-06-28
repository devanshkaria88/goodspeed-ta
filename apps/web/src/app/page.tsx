import { redirect } from 'next/navigation';

// The app shell handles auth; unauthenticated users get bounced to /login there.
export default function Home() {
  redirect('/documents');
}
