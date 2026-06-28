'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, Server, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { ProviderDto, ProviderId } from '@/lib/api-types';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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

  const builtins = providers?.filter((provider) => !provider.isCustom) ?? [];
  const customs = providers?.filter((provider) => provider.isCustom) ?? [];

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
          <div className="mx-auto max-w-2xl space-y-10">
            <section className="space-y-4">
              <SectionHeader
                title="AI providers"
                description="Paste a key to enable a provider for chat."
              />
              {builtins.map((provider) => (
                <ProviderCard key={provider.id} provider={provider} onChange={load} />
              ))}
            </section>

            <section className="space-y-4">
              <SectionHeader
                title="Custom providers"
                description="Add any OpenAI-compatible endpoint by base URL: a local Ollama, vLLM, a gateway, or another hosted service. Only endpoints that follow the OpenAI chat API will work."
              />
              {customs.map((provider) => (
                <CustomProviderCard key={provider.id} provider={provider} onChange={load} />
              ))}
              <AddCustomProvider onAdded={load} />
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

/** Pull a readable message out of a NestJS error body, falling back to a default. */
function apiErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { message?: unknown } | undefined)?.message;
  if (Array.isArray(message) && message.length > 0) return String(message[0]);
  if (typeof message === 'string' && message.length > 0) return message;
  return fallback;
}

function SectionHeader({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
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

function CustomProviderCard({ provider, onChange }: { provider: ProviderDto; onChange: () => void }) {
  const [removing, setRemoving] = useState(false);

  const remove = async () => {
    setRemoving(true);
    const { error } = await api.DELETE('/custom-providers/{providerId}', {
      params: { path: { providerId: provider.id } },
    });
    setRemoving(false);
    if (error) {
      toast.error(`Could not remove ${provider.label}`);
      return;
    }
    toast.success(`${provider.label} removed`);
    onChange();
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Server className="h-4 w-4 text-muted-foreground" aria-hidden />
            {provider.label}
          </CardTitle>
          <Button variant="outline" onClick={remove} loading={removing} aria-label={`Remove ${provider.label}`}>
            <Trash2 className="h-4 w-4" aria-hidden />
          </Button>
        </div>
        <CardDescription className="font-mono text-xs">{provider.baseUrl}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5">
          {provider.models.map((model) => (
            <span
              key={model.id}
              className="rounded bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground"
            >
              {model.label}
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function AddCustomProvider({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [modelsText, setModelsText] = useState('');
  const [contextWindow, setContextWindow] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setLabel('');
    setBaseUrl('');
    setModelsText('');
    setContextWindow('');
    setApiKey('');
    setOpen(false);
  };

  const submit = async () => {
    const ctx = contextWindow.trim() ? Number(contextWindow.trim()) : undefined;
    const models = modelsText
      .split(/[\n,]/)
      .map((id) => id.trim())
      .filter(Boolean)
      .map((id) => ({ id, contextWindow: ctx }));

    if (!label.trim() || !baseUrl.trim() || models.length === 0) {
      toast.error('Add a name, base URL, and at least one model');
      return;
    }

    setSaving(true);
    const { error } = await api.POST('/custom-providers', {
      body: {
        label: label.trim(),
        baseUrl: baseUrl.trim(),
        models,
        apiKey: apiKey.trim() || undefined,
      },
    });
    setSaving(false);
    if (error) {
      toast.error(apiErrorMessage(error, 'Could not add the provider. Check the base URL and try again.'));
      return;
    }
    toast.success(`${label.trim()} added`);
    reset();
    onAdded();
  };

  if (!open) {
    return (
      <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden />
        Add custom provider
      </Button>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">New custom provider</CardTitle>
        <CardDescription>An OpenAI-compatible chat endpoint.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="cp-label">Name</Label>
          <Input
            id="cp-label"
            placeholder="My Ollama"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cp-url">Base URL</Label>
          <Input
            id="cp-url"
            placeholder="http://localhost:11434/v1"
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cp-models">Models</Label>
          <Textarea
            id="cp-models"
            rows={3}
            placeholder={'llama3.2\nqwen2.5'}
            value={modelsText}
            onChange={(event) => setModelsText(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">One model id per line.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="cp-ctx">Context window</Label>
            <Input
              id="cp-ctx"
              type="number"
              placeholder="128000"
              value={contextWindow}
              onChange={(event) => setContextWindow(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cp-key">API key (optional)</Label>
            <Input
              id="cp-key"
              type="password"
              autoComplete="off"
              placeholder="Leave blank if keyless"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={reset} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving}>
            Add provider
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          The key is stored encrypted with AES-256-GCM and never returned to the browser.
        </p>
      </CardContent>
    </Card>
  );
}
