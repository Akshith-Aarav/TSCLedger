"use client";

import { useState } from "react";
import { Pin, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { EmptyState, LoadingBlock, Modal, Spinner, useToast } from "@/components/ui";
import { cls, fmtDateTime } from "@/lib/types";

export default function NoticesPage() {
  const { user } = useAuth();
  const sid = user?.society_id;
  const isCommittee = user?.role === "treasurer" || user?.role === "committee";
  const { show, node } = useToast();
  const { data: notices, loading, refetch } = useData(() => api.listNotices(sid ?? ""), [sid]);

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleAdd() {
    if (!title.trim()) return show("Give the notice a title", "error");
    setBusy(true);
    try {
      await api.createNotice(sid!, { title: title.trim(), body: body.trim(), pinned });
      show("Notice posted ✅");
      setOpen(false);
      setTitle(""); setBody(""); setPinned(false);
      refetch();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not post notice", "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this notice?")) return;
    try {
      await api.deleteNotice(id);
      show("Notice deleted");
      refetch();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not delete", "error");
    }
  }

  if (loading) return <LoadingBlock label="Loading notices…" />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Notices</h1>
          <p className="text-sm text-slate-500">Society-wide announcements.</p>
        </div>
        {isCommittee && (
          <button className="btn-primary btn-sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Post</button>
        )}
      </div>

      {!notices || notices.length === 0 ? (
        <EmptyState title="No notices yet" body={isCommittee ? "Post the first notice for your society." : "Check back later."} />
      ) : (
        <div className="space-y-3">
          {notices.map((n) => (
            <div key={n.id} className={cls("card p-4", n.pinned && "border-emerald-300 bg-emerald-50/40")}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-bold text-slate-900">
                  {n.pinned && <Pin className="mr-1 inline h-4 w-4 text-emerald-600" />}
                  {n.title}
                </p>
                {isCommittee && (
                  <button className="btn-ghost btn-sm !text-slate-400" onClick={() => handleDelete(n.id)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              {n.body && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{n.body}</p>}
              <p className="mt-2 text-xs text-slate-400">{fmtDateTime(n.created_at)}</p>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Post a notice">
        <div className="space-y-3">
          <div>
            <label className="label">Title *</label>
            <input className="input" placeholder="e.g. Water supply interruption on Sunday" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label className="label">Message</label>
            <textarea className="input min-h-28" placeholder="Details…" value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
            <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            <span className="text-sm font-semibold text-slate-700">Pin to top</span>
          </label>
          <button className="btn-primary btn-lg w-full" onClick={handleAdd} disabled={busy}>
            {busy ? <Spinner className="h-5 w-5" /> : "Post notice"}
          </button>
        </div>
      </Modal>
      {node}
    </div>
  );
}
