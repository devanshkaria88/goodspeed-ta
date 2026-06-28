'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import type { DocumentDto } from '@/lib/api-types';
import { DocumentEditor } from '@/components/documents/document-editor';
import { Button } from '@/components/ui/button';
import { FullPageSpinner } from '@/components/ui/spinner';

export default function EditDocumentPage() {
  const { id } = useParams<{ id: string }>();
  const [doc, setDoc] = useState<DocumentDto | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    api.GET('/documents/{id}', { params: { path: { id } } }).then(({ data, error }) => {
      if (error || !data) setMissing(true);
      else setDoc(data);
    });
  }, [id]);

  if (missing) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 text-center">
        <div>
          <h1 className="text-lg font-semibold">Document not found</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            It may have been deleted, or it belongs to someone else.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/documents">Back to documents</Link>
        </Button>
      </div>
    );
  }

  if (!doc) return <FullPageSpinner />;

  return <DocumentEditor doc={doc} />;
}
