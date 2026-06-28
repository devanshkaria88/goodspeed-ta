'use client';

import { useEffect, useState } from 'react';
import { Coins, MessageSquare, MessagesSquare, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { ModelUsageDto, UsageDto } from '@/lib/api-types';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FullPageSpinner } from '@/components/ui/spinner';

export default function UsagePage() {
  const [usage, setUsage] = useState<UsageDto | null>(null);

  useEffect(() => {
    api.GET('/usage').then(({ data }) => setUsage(data ?? null));
  }, []);

  return (
    <div className="flex h-screen flex-col">
      <PageHeader title="Usage" description="Token and request usage across your conversations." />
      <div className="flex-1 overflow-y-auto p-6">
        {!usage ? <FullPageSpinner /> : <UsageContent usage={usage} />}
      </div>
    </div>
  );
}

function UsageContent({ usage }: { usage: UsageDto }) {
  const { totals, byModel } = usage;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={MessagesSquare} label="Conversations" value={totals.conversations} />
        <Stat icon={MessageSquare} label="Assistant replies" value={totals.messages} />
        <Stat icon={Coins} label="Total tokens" value={totals.totalTokens} />
        <Stat
          icon={Sparkles}
          label="Prompt / completion"
          value={`${compact(totals.promptTokens)} / ${compact(totals.completionTokens)}`}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">By model</CardTitle>
        </CardHeader>
        <CardContent>
          {byModel.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No usage yet. Start a conversation to see token usage here.
            </p>
          ) : (
            <ul className="space-y-3">
              {byModel.map((row) => (
                <ModelRow key={row.model} row={row} max={byModel[0]?.totalTokens || 1} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          <p className="text-lg font-semibold tabular-nums">
            {typeof value === 'number' ? value.toLocaleString() : value}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function ModelRow({ row, max }: { row: ModelUsageDto; max: number }) {
  const pct = Math.max(2, Math.round((row.totalTokens / max) * 100));
  return (
    <li>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{row.model}</span>
        <span className="tabular-nums text-muted-foreground">
          {row.totalTokens.toLocaleString()} tokens · {row.messages} msg
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full bg-primary')} style={{ width: `${pct}%` }} />
      </div>
    </li>
  );
}

function compact(value: number): string {
  return Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}
