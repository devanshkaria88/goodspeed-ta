import type { ComponentType } from 'react';
import { PageHeader } from '@/components/page-header';

export function ComingSoon({
  title,
  description,
  icon: Icon,
  note,
}: {
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  note: string;
}) {
  return (
    <div className="flex h-screen flex-col">
      <PageHeader title={title} description={description} />
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="flex max-w-sm flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Icon className="h-6 w-6 text-muted-foreground" />
          </span>
          <p className="mt-4 text-sm text-muted-foreground">{note}</p>
        </div>
      </div>
    </div>
  );
}
