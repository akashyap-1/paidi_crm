import { ArrowLeft, Copy, FileUp, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Shell";
import { cx, EmptyState, ErrorNote, Field, Loading, Sheet, useAction, useToast } from "../components/ui";
import { useCrm, useTable, useWrite } from "../lib/data";
import { dateTime, localInputValue, shortDate } from "../lib/format";
import type { Meeting } from "../lib/types";

const SOURCES = ["Wispr Flow", "Google Meet (Gemini)", "Granola", "Zoom", "Phone call", "In person"];

/** A short piece of the transcript around the first match, for the list. */
function snippet(text: string, term: string): string | null {
  const i = text.toLowerCase().indexOf(term);
  if (i < 0) return null;
  const start = Math.max(0, i - 50);
  return `${start > 0 ? "…" : ""}${text.slice(start, i + term.length + 70).replace(/\s+/g, " ")}…`;
}

/** Wraps every case-insensitive match of `term` in a <mark>. */
function highlight(text: string, term: string): ReactNode {
  if (!term) return text;
  const lower = text.toLowerCase();
  const out: ReactNode[] = [];
  let at = 0;
  for (let i = lower.indexOf(term); i >= 0; i = lower.indexOf(term, i + term.length)) {
    out.push(text.slice(at, i), <mark key={i} className="rounded-[3px] bg-depth-2 text-navy">{text.slice(i, i + term.length)}</mark>);
    at = i + term.length;
  }
  out.push(text.slice(at));
  return out;
}

export function Meetings() {
  const crm = useCrm();
  const meetings = useTable("meetings");
  const write = useWrite();
  const toast = useToast();
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState<{ open: boolean; meeting: Meeting | null }>({ open: false, meeting: null });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const term = query.trim().toLowerCase();

  const list = useMemo(() => meetings.rows
    .map((m) => {
      const company = m.company_id ? crm.company.get(m.company_id)?.name ?? "" : "";
      const haystack = [m.title, company, m.attendees, m.source, m.summary].join(" ").toLowerCase();
      const inMeta = !term || haystack.includes(term);
      const hit = term && !inMeta ? snippet(m.transcript, term) : null;
      return { m, company, show: inMeta || !!hit, hit };
    })
    .filter((r) => r.show)
    .sort((a, b) => b.m.occurred_at.localeCompare(a.m.occurred_at)), [meetings.rows, crm.company, term]);

  const selectedId = params.get("id");
  const selected = meetings.rows.find((m) => m.id === selectedId) ?? null;
  useEffect(() => { setConfirmDelete(false); }, [selectedId]);

  const open = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("id", id); else next.delete("id");
    setParams(next, { replace: !id });
  };

  if (crm.loading || meetings.loading) return <Loading label="Loading meetings" />;
  if (crm.error || meetings.error) return <ErrorNote error={(crm.error ?? meetings.error)!} />;

  const remove = async (m: Meeting) => {
    try {
      await write.remove("meetings", { id: m.id });
      toast("Meeting deleted");
      open(null);
    } catch (e) {
      toast(e instanceof Error ? e.message : "That did not work. Try again.", { tone: "error" });
    }
  };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast("Transcript copied"); }
    catch { toast("Could not copy. Select the text and copy it instead.", { tone: "error" }); }
  };

  return (
    <>
      <PageHeader title="Meetings"
        action={<button className="btn btn-primary" onClick={() => setSheet({ open: true, meeting: null })}><Plus size={16} aria-hidden="true" /> Add meeting</button>}>
        <label className="relative w-full sm:w-[320px]">
          <span className="sr-only">Search meetings and transcripts</span>
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
          <input className="input !h-9 !pl-9 text-[14px]" placeholder="Search titles, people and transcripts"
            value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </PageHeader>

      {meetings.rows.length === 0 ? (
        <EmptyState title="No meetings yet"
          action={<button className="btn btn-primary" onClick={() => setSheet({ open: true, meeting: null })}>Add the first meeting</button>}>
          Paste a transcript or load a .txt file from Wispr Flow, Google Meet or Granola. It stays searchable here and shows on the company's page.
        </EmptyState>
      ) : (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <section aria-label="Meetings" className={cx("min-w-0", selected && "hidden lg:block")}>
            {list.length === 0 ? (
              <p className="card px-4 py-5 text-[13.5px] text-mute">Nothing matches “{query.trim()}”.</p>
            ) : (
              <ul className="card divide-y divide-line overflow-hidden">
                {list.map(({ m, company, hit }) => (
                  <li key={m.id}>
                    <button onClick={() => open(m.id)} aria-current={m.id === selectedId || undefined}
                      className={cx("block w-full px-4 py-3 text-left hover:bg-depth-1", m.id === selectedId && "bg-depth-1")}>
                      <span className="block truncate font-semibold">{m.title}</span>
                      <span className="mt-0.5 block truncate text-[12.5px] text-mute">
                        {shortDate(m.occurred_at)}{company && ` · ${company}`}{m.source && ` · ${m.source}`}
                      </span>
                      {hit && <span className="mt-1 block text-[12.5px] text-navy">{highlight(hit, term)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Meeting" className={cx("min-w-0", !selected && "hidden lg:block")}>
            {!selected ? (
              <p className="card px-5 py-8 text-center text-[13.5px] text-mute">Pick a meeting to read its transcript.</p>
            ) : (
              <article className="card min-w-0 px-4 py-4 sm:px-5">
                <button className="btn btn-ghost btn-sm mb-2 lg:hidden" onClick={() => open(null)}><ArrowLeft size={15} aria-hidden="true" /> All meetings</button>
                <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                  <h2 className="min-w-0 flex-1 text-[20px] font-bold leading-tight">{selected.title}</h2>
                  <div className="flex items-center gap-1.5">
                    <button className="btn btn-sm" onClick={() => setSheet({ open: true, meeting: selected })}><Pencil size={14} aria-hidden="true" /> Edit</button>
                    {isAdmin && (confirmDelete ? (
                      <>
                        <button className="btn btn-sm btn-danger" onClick={() => { void remove(selected); }}>Delete meeting</button>
                        <button className="btn btn-sm btn-ghost" onClick={() => setConfirmDelete(false)}>Keep</button>
                      </>
                    ) : (
                      <button className="btn btn-ghost btn-icon btn-sm btn-danger hover:bg-magenta-tint" onClick={() => setConfirmDelete(true)}
                        aria-label="Delete meeting" title="Delete meeting"><Trash2 size={15} aria-hidden="true" /></button>
                    ))}
                  </div>
                </div>
                <dl className="mt-2 grid gap-x-6 gap-y-1 text-[13.5px] sm:grid-cols-[auto_minmax(0,1fr)]">
                  <dt className="text-mute">When</dt><dd>{dateTime(selected.occurred_at)}</dd>
                  {selected.company_id && crm.company.get(selected.company_id) && (<>
                    <dt className="text-mute">Company</dt>
                    <dd><Link className="link" to={`/company/${selected.company_id}`}>{crm.company.get(selected.company_id)!.name}</Link></dd>
                  </>)}
                  {selected.attendees && (<><dt className="text-mute">People</dt><dd className="break-words">{selected.attendees}</dd></>)}
                  {selected.source && (<><dt className="text-mute">Source</dt><dd>{selected.source}</dd></>)}
                  {selected.created_by && crm.member.get(selected.created_by) && (<>
                    <dt className="text-mute">Added by</dt><dd>{crm.member.get(selected.created_by)!.display_name} on {shortDate(selected.created_at)}</dd>
                  </>)}
                </dl>
                {selected.summary && (
                  <div className="mt-4 rounded-[12px] bg-depth-1 px-4 py-3">
                    <h3 className="text-[13px] font-bold">Summary</h3>
                    <p className="mt-1 whitespace-pre-wrap break-words text-[14px]">{selected.summary}</p>
                  </div>
                )}
                <div className="mt-4 flex items-center gap-2">
                  <h3 className="text-[13.5px] font-bold">Transcript</h3>
                  <span className="text-[12.5px] text-mute">{selected.transcript.split(/\s+/).filter(Boolean).length.toLocaleString()} words</span>
                  {selected.transcript && (
                    <button className="btn btn-ghost btn-sm ml-auto" onClick={() => { void copy(selected.transcript); }}><Copy size={14} aria-hidden="true" /> Copy</button>
                  )}
                </div>
                {selected.transcript ? (
                  <div className="mt-2 max-h-[70vh] overflow-y-auto rounded-[12px] border border-line px-4 py-3">
                    <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed">{highlight(selected.transcript, term)}</p>
                  </div>
                ) : (
                  <p className="mt-2 text-[13.5px] text-mute">No transcript yet. Choose Edit to paste one.</p>
                )}
              </article>
            )}
          </section>
        </div>
      )}

      <MeetingSheet open={sheet.open} meeting={sheet.meeting}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
        onSaved={(id) => open(id)} />
    </>
  );
}

function MeetingSheet({ open, meeting, onClose, onSaved, companyId }: {
  open: boolean; meeting: Meeting | null; onClose: () => void; onSaved?: (id: string) => void; companyId?: string | null;
}) {
  const { companies } = useCrm();
  const write = useWrite();
  const { busy, run } = useAction();
  const blank = { title: "", when: localInputValue(), company: companyId ?? "", attendees: "", source: "", summary: "", transcript: "" };
  const [f, setF] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setError(null);
    setF(meeting ? {
      title: meeting.title, when: localInputValue(new Date(meeting.occurred_at)), company: meeting.company_id ?? "",
      attendees: meeting.attendees ?? "", source: meeting.source ?? "", summary: meeting.summary ?? "", transcript: meeting.transcript,
    } : { ...blank, company: companyId ?? "" });
  }, [open, meeting, companyId]); // eslint-disable-line
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const sorted = useMemo(() => [...companies].sort((a, b) => a.name.localeCompare(b.name)), [companies]);

  const loadFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    setF((p) => ({ ...p, transcript: text, title: p.title || file.name.replace(/\.[^.]+$/, "") }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) { setError("Give the meeting a title."); return; }
    const row = {
      title: f.title.trim(), occurred_at: new Date(f.when || Date.now()).toISOString(), company_id: f.company || null,
      attendees: f.attendees.trim() || null, source: f.source.trim() || null, summary: f.summary.trim() || null,
      transcript: f.transcript,
    };
    run(async () => {
      if (meeting) {
        await write.update("meetings", { id: meeting.id }, row);
        onSaved?.(meeting.id);
      } else {
        const [saved] = await write.insert("meetings", [row]);
        if (saved) onSaved?.(saved.id);
      }
      onClose();
    }, meeting ? "Meeting saved" : "Meeting added");
  };

  return (
    <Sheet open={open} onClose={onClose} title={meeting ? "Edit meeting" : "Add meeting"} wide
      footer={<>
        <button className="btn" type="button" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="meeting-form" disabled={busy}>{busy ? "Saving…" : meeting ? "Save meeting" : "Add meeting"}</button>
      </>}>
      <form id="meeting-form" onSubmit={submit} className="space-y-3.5">
        <Field label="Title" error={error}><input className="input" value={f.title} onChange={set("title")} aria-invalid={!!error} placeholder="e.g. Beschen check-in" /></Field>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="When"><input className="input" type="datetime-local" value={f.when} onChange={set("when")} /></Field>
          <Field label="Company">
            <select className="input" value={f.company} onChange={set("company")}>
              <option value="">None</option>
              {sorted.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="People"><input className="input" value={f.attendees} onChange={set("attendees")} placeholder="Who was on the call" /></Field>
          <Field label="Source">
            <input className="input" list="meeting-sources" value={f.source} onChange={set("source")} placeholder="Wispr Flow, Google Meet…" />
            <datalist id="meeting-sources">{SOURCES.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
        </div>
        <Field label="Summary" hint="A few lines on what was decided. Optional."><textarea className="input" rows={3} value={f.summary} onChange={set("summary")} /></Field>
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="text-[13px] font-semibold">Transcript</span>
            <label className="btn btn-sm btn-ghost ml-auto cursor-pointer">
              <FileUp size={14} aria-hidden="true" /> Load a .txt file
              <input type="file" accept=".txt,.md,.vtt,.srt,text/plain" className="sr-only" onChange={(e) => { void loadFile(e); }} />
            </label>
          </div>
          <textarea className="input font-[inherit] text-[13.5px]" rows={14} value={f.transcript} onChange={set("transcript")}
            aria-label="Transcript" placeholder="Paste the transcript here" />
        </div>
      </form>
    </Sheet>
  );
}

/** Meetings linked to one company, plus an "add meeting" sheet, for its page. */
export function useCompanyMeetings(companyId: string) {
  const meetings = useTable("meetings");
  const rows = useMemo(() => meetings.rows
    .filter((m) => m.company_id === companyId)
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)), [meetings.rows, companyId]);
  const [adding, setAdding] = useState(false);
  return { rows, adding, setAdding, sheet: <MeetingSheet open={adding} meeting={null} companyId={companyId} onClose={() => setAdding(false)} /> };
}
