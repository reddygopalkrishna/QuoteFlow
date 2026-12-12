"use client";

import { CalendarClock, Check, Clock3, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { EmptyState, Filters, Pagination, href, post, type Notice, type Page } from "./DeskUI";
import type { FollowUp, Workspace } from "@/lib/supabase/workspace";
import { date, localDateTime, quoteNumber } from "@/lib/format";

export function FollowUps({ workspace, followUps, page, filter, flash }: {
  workspace: Workspace; followUps: Page<FollowUp>; page: number; filter: string; flash: Notice;
}) {
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selected, setSelected] = useState<FollowUp | null>(null);
  const [scheduleError, setScheduleError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  async function complete(task: FollowUp) {
    setBusyId(task.id);
    try {
      await post(`/api/enquiries/${task.enquiryId}`, { action: "complete" });
      flash("Follow-up completed.");
      refresh(() => router.refresh());
    } catch (error) { flash((error as Error).message, true); }
    finally { setBusyId(null); }
  }

  async function reschedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const localDue = new FormData(event.currentTarget).get("localDue");
    setBusyId(selected.id);
    setScheduleError("");
    try {
      await post(`/api/enquiries/${selected.enquiryId}`, { action: "reschedule", previousDue: selected.dueAt, localDue });
      dialog.current?.close();
      flash("Follow-up rescheduled.");
      refresh(() => router.refresh());
    } catch (error) { setScheduleError((error as Error).message); }
    finally { setBusyId(null); }
  }

  const heading = filter === "completed" ? "Completed follow-ups" : filter === "due" ? "Due follow-ups" : filter === "upcoming" ? "Upcoming follow-ups" : "Open follow-ups";
  return <section className="panel follow-up-list" aria-label={heading}>
    <div className="panel-title"><h2>{heading}</h2><span>{followUps.total}</span></div>
    <Filters view="follow-ups" filters={[["", "All open"], ["due", "Due now"], ["upcoming", "Upcoming"], ["completed", "Completed"]]}
      current={filter} label="Filter follow-ups" />
    {followUps.rows.map((task) => <div className="follow-up" key={task.id}>
      <span className={`follow-up-icon ${task.dueNow ? "follow-up-due" : ""}`} aria-hidden="true">
        {task.status === "done" ? <Check size={18} /> : <Clock3 size={18} />}
      </span>
      <div className="follow-up-info"><Link href={`${href({ enquiry: task.enquiryId })}#quote`}><strong>{task.retailer}</strong></Link>
        <div className="meta-line"><span className="mono">{quoteNumber(task.enquiryId)}</span>
          <time className={task.dueNow ? "due-time" : undefined} dateTime={task.dueAt}>{task.status === "done" ? "Scheduled" : "Due"} {date(task.dueAt, workspace.timezone)}</time>
        </div>
      </div>
      {task.status === "open" && <div className="share-actions">
        <button className="quiet-button" type="button" disabled={busyId !== null || refreshing} onClick={() => {
          setSelected(task); setScheduleError(""); dialog.current?.showModal();
        }}><CalendarClock size={16} aria-hidden="true" /> Reschedule</button>
        <button className="secondary-button" disabled={busyId !== null || refreshing} onClick={() => complete(task)}><Check size={16} aria-hidden="true" /> Mark complete</button>
      </div>}
    </div>)}
    {!followUps.rows.length && <EmptyState icon={<Clock3 size={22} />} title={`No ${filter ? filter : "open"} follow-ups`}
      description={filter ? "Choose another view to see the rest of your reminders." : "Record a quote as shared to start a follow-up."} />}
    <Pagination page={page} total={followUps.total} view="follow-ups" filter={filter} />
    <dialog ref={dialog} aria-label="Reschedule follow-up">
      {selected && <form key={selected.id} className="capture-form" onSubmit={reschedule}>
        <div className="dialog-title"><h2>Reschedule follow-up</h2><button type="button" aria-label="Close reschedule form"
          className="quiet-button icon-button" onClick={() => dialog.current?.close()}><X size={18} /></button></div>
        <p className="muted">{selected.retailer} · {quoteNumber(selected.enquiryId)}</p>
        <label>New due time<input name="localDue" type="datetime-local" required defaultValue={localDateTime(selected.dueAt, workspace.timezone)} />
          <small className="muted">Workspace time zone · {workspace.timezone}</small></label>
        {scheduleError && <p className="form-error" role="alert">{scheduleError}</p>}
        <div className="form-actions"><button type="button" className="secondary-button" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className="primary-button" disabled={busyId !== null}>Save due time</button></div>
      </form>}
    </dialog>
  </section>;
}
