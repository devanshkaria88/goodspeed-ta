'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { ProviderDto, ProviderId } from '@/lib/api-types';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FullPageSpinner } from '@/components/ui/spinner';

export default function SettingsPage() {
  const [providers, setProviders] = useState<ProviderDto[] | null>(null);

  const load = useCallback(async () => {
    const { data } = await api.GET('/providers');
    setProviders(data ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex h-screen flex-col">
      <PageHeader
        title="Settings"
        description="Connect AI providers. Keys are encrypted at rest and never shown again."
      />
      <div className="flex-1 overflow-y-auto p-6">
        {!providers ? (
          <FullPageSpinner />
        ) : (
          <div className="mx-auto max-w-2xl space-y-4">
            {providers.map((provider) => (
              <ProviderCard key={provider.id} provider={provider} onChange={load} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ProviderCard({ provider, onChange }: { provider: ProviderDto; onChange: () => void }) {
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);

  const save = async () => {
    const trimmed = apiKey.trim();
    if (!trimmed) return;
    setSaving(true);
    const { error } = await api.POST('/provider-keys', {
      body: { providerId: provider.id as ProviderId, apiKey: trimmed },
    });
    setSaving(false);
    if (error) {
      toast.error(`Could not save the ${provider.label} key`);
      return;
    }
    setApiKey('');
    toast.success(`${provider.label} connected`);
    onChange();
  };

  const remove = async () => {
    setRemoving(true);
    const { error } = await api.DELETE('/provider-keys/{providerId}', {
      params: { path: { providerId: provider.id } },
    });
    setRemoving(false);
    if (error) {
      toast.error(`Could not disconnect ${provider.label}`);
      return;
    }
    toast.success(`${provider.label} disconnected`);
    onChange();
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-base">{provider.label}</CardTitle>
          {provider.configured ? (
            <Badge tone="success">
              <CheckCircle2 className="h-3 w-3" aria-hidden />
              Connected
            </Badge>
          ) : (
            <Badge tone="muted">Not connected</Badge>
          )}
        </div>
        <CardDescription>{provider.models.map((model) => model.label).join(' · ')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <Label htmlFor={`key-${provider.id}`}>API key</Label>
        <div className="flex gap-2">
          <Input
            id={`key-${provider.id}`}
            type="password"
            autoComplete="off"
            placeholder={provider.configured ? '•••••••••••• (paste to replace)' : 'Paste your API key'}
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void save();
            }}
          />
          <Button onClick={save} loading={saving} disabled={!apiKey.trim()}>
            Save
          </Button>
          {provider.configured && (
            <Button
              variant="outline"
              onClick={remove}
              loading={removing}
              aria-label={`Disconnect ${provider.label}`}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Stored encrypted with AES-256-GCM. The key is never returned to the browser.
        </p>
      </CardContent>
    </Card>
  );
}
