'use client';

import { type FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { DocumentDto } from '@/lib/api-types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { TagInput } from './tag-input';

export function DocumentEditor({ doc }: { doc?: DocumentDto }) {
  const router = useRouter();
  const isEdit = Boolean(doc);
  const [title, setTitle] = useState(doc?.title ?? '');
  const [content, setContent] = useState(doc?.content ?? '');
  const [tags, setTags] = useState<string[]>(doc?.tags ?? []);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || !content.trim()) {
      toast.error('Title and content are required.');
      return;
    }
    setSaving(true);
    const body = { title: title.trim(), content, tags };
    const { error } = isEdit
      ? await api.PATCH('/documents/{id}', { params: { path: { id: doc!.id } }, body })
      : await api.POST('/documents', { body });
    setSaving(false);
    if (error) {
      toast.error('Could not save the document.');
      return;
    }
    toast.success(isEdit ? 'Document saved.' : 'Document created.');
    router.push('/documents');
    router.refresh();
  }

  async function onDelete() {
    if (!doc) return;
    setDeleting(true);
    const { error } = await api.DELETE('/documents/{id}', { params: { path: { id: doc.id } } });
    setDeleting(false);
    if (error) {
      toast.error('Could not delete the document.');
      return;
    }
    toast.success('Document deleted.');
    router.push('/documents');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex h-screen flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border bg-card px-6 py-3">
        <Link
          href="/documents"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Documents
        </Link>
        <div className="flex items-center gap-2">
          {isEdit && (
            <Button type="button" variant="ghost" size="sm" loading={deleting} onClick={onDelete}>
              <Trash2 className="h-4 w-4" aria-hidden />
              Delete
            </Button>
          )}
          <Button type="submit" size="sm" loading={saving}>
            {isEdit ? 'Save changes' : 'Create document'}
          </Button>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 overflow-y-auto p-6">
        <div className="space-y-1.5">
          <Label htmlFor="title">Title</Label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Untitled document"
            maxLength={500}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tags">Tags</Label>
          <TagInput id="tags" tags={tags} onChange={setTags} />
        </div>

        <div className="flex flex-1 flex-col space-y-1.5">
          <Label htmlFor="content">Content</Label>
          <Textarea
            id="content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste or write the document text. It gets chunked and embedded for retrieval."
            className="min-h-72 flex-1 resize-none font-mono text-[13px] leading-relaxed"
          />
        </div>
      </div>
    </form>
  );
}
