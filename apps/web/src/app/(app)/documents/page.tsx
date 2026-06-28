'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FileText, Plus, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { uploadDocument } from '@/lib/upload';
import type { DocumentDto } from '@/lib/api-types';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { FullPageSpinner } from '@/components/ui/spinner';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentDto[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await api.GET('/documents');
    if (error || !data) setFailed(true);
    else {
      setFailed(false);
      setDocuments(data);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex h-screen flex-col">
      <PageHeader
        title="Documents"
        description="Your knowledge base. Each document is chunked and embedded for retrieval."
        action={
          <div className="flex items-center gap-2">
            <UploadButton onUploaded={load} />
            <Button asChild>
              <Link href="/documents/new">
                <Plus className="h-4 w-4" aria-hidden />
                New document
              </Link>
            </Button>
          </div>
        }
      />

      <div className="flex-1 overflow-y-auto p-6">
        {failed ? (
          <p className="text-sm text-destructive">Could not load documents. Is the API running?</p>
        ) : documents === null ? (
          <FullPageSpinner />
        ) : documents.length === 0 ? (
          <EmptyState onUploaded={load} />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {documents.map((doc) => (
              <li key={doc.id}>
                <Link
                  href={`/documents/${doc.id}`}
                  className="block h-full rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/40"
                >
                  <h3 className="truncate font-medium">{doc.title}</h3>
                  <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{doc.content}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {doc.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">Updated {formatDate(doc.updatedAt)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function UploadButton({ onUploaded }: { onUploaded: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const onChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const doc = await uploadDocument(file);
      toast.success(`Uploaded and indexed "${doc.title}"`);
      onUploaded();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.txt,.md,application/pdf,text/plain"
        className="hidden"
        onChange={onChange}
      />
      <Button variant="outline" loading={uploading} onClick={() => inputRef.current?.click()}>
        <Upload className="h-4 w-4" aria-hidden />
        Upload
      </Button>
    </>
  );
}

function EmptyState({ onUploaded }: { onUploaded: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-20 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <FileText className="h-6 w-6 text-muted-foreground" aria-hidden />
      </span>
      <h3 className="mt-4 font-medium">No documents yet</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Create a document or upload a PDF/TXT to start building a knowledge base you can ask
        questions about.
      </p>
      <div className="mt-5 flex items-center gap-2">
        <UploadButton onUploaded={onUploaded} />
        <Button asChild>
          <Link href="/documents/new">
            <Plus className="h-4 w-4" aria-hidden />
            New document
          </Link>
        </Button>
      </div>
    </div>
  );
}
