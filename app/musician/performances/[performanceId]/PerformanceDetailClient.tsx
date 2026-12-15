"use client";

import { ReassignPerformanceAct } from "@/components/performances/ReassignPerformanceAct";
import { dueDateFor } from "@/lib/utils/prepTasks";
import { PrepChecklist } from "@/components/performances/PrepChecklist";
import { addPrepTaskAction, deletePrepTaskAction, updatePrepTaskDoneAction } from "@/lib/api/prepTasksAction";
import { isReservationOpen, todayJst } from "@/lib/utils/reservations";
import { useSiteOrigin } from "@/lib/hooks/useSiteOrigin";
import { buildBandPageUrl, buildReservationUrl } from "@/lib/utils/publicUrls";
import type { PrepTaskRow } from "@/lib/utils/performance";
import { validatePerformanceForm } from "@/lib/utils/performanceForm";
import { ReservationManager } from "@/components/reservations/ReservationManager";
import type { ReservationRow } from "@/lib/utils/reservations";
import { cancelReservationAction, restoreReservationAction, setReservationEnabledAction, getReservationsForPerformanceAction } from "@/lib/api/reservationsAction";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { PerformanceMemoEditor } from "@/components/performances/PerformanceMemoEditor";
import { CoreInfoEditor } from "@/components/CoreInfoEditor";
import { PersonalPerformanceCoreEditor, type PersonalPerformanceCoreEditorHandle } from "@/components/PersonalPerformanceCoreEditor";
import { SetlistSection } from "@/components/setlist/SetlistSection";

import type { PerformanceRow } from "@/lib/utils/performance";
import type { ActRow, AttachmentRow, DetailsRow, MessageRow } from "@/lib/utils/acts";
import type { RehearsalRow } from "@/lib/utils/rehearsals";
import { formatRehearsalTime } from "@/lib/utils/rehearsals";
import type { SetlistRow, SetlistItemView } from "@/lib/utils/setlist";
import type { SongRow } from "@/lib/db/songs";
import type { EventAttachmentRow, FlyerItem } from "@/lib/utils/eventAttachments";
import { FlyerSection } from "@/components/flyers/FlyerSection";

// ★ server actions
import {
  savePerformanceDetailsFullAction,
  postPerformanceMessageAction,
  deletePerformanceMessageAction,
  updatePerformanceMessageAction,
  uploadPerformanceFlyerAction,
  deletePerformanceAttachmentAction,
  acceptOfferAction,
  withdrawFromEventAction,
  deletePersonalPerformanceAction,
} from "@/lib/api/performancesAction";
import { EventRow } from "@/lib/utils/events";
import { VenueRow } from "@/lib/utils/venues";
import { buildPerformancePost } from "@/lib/utils/buildPerformancePost";
import { buildEventPost } from "@/lib/utils/buildEventPost";
import { SharePostPreview } from "@/components/share/SharePostPreview";

export default function PerformanceDetailClient(props: {
  myActs?: ActRow[];
  prepTasks?: PrepTaskRow[];
  prepToday?: string;
  reservationSettings: { slug: string | null; enabled: boolean };
  reservations: ReservationRow[];
  performanceId: string;
  currentProfileId: string | null;
  performance: PerformanceRow;
  act: ActRow | null;
  event: EventRow | null;
  venues: VenueRow[];
  details: DetailsRow | null;
  attachments: AttachmentRow[];
  messages: MessageRow[];
  open_time: string | null;
  start_time: string | null;
  setlist: SetlistRow | null;
  setlistItems: SetlistItemView[];
  actSongs: SongRow[];
  eventAttachments: EventAttachmentRow[];
  eventActNames: string[];
  rehearsals: RehearsalRow[];
}) {
  const router = useRouter();
  const origin = useSiteOrigin();
  const today = props.prepToday ?? todayJst();
  const slug = props.reservationSettings.slug ?? "";
  const [prepTasks, setPrepTasks] = useState(props.prepTasks ?? []);
  const [reservationEnabled, setReservationEnabled] = useState(props.reservationSettings.enabled);
  const [reservations, setReservations] = useState(props.reservations);

  const { performanceId, event, venues, currentProfileId } = props;
  const [act, setAct] = useState(props.act);

  const isOrganizer = useMemo(() => {
    return !!event && !!currentProfileId && event.organizer_profile_id === currentProfileId;
  }, [event, currentProfileId]);

  // Client側は編集用のstateだけ持つ（初期値はProps）
  const [details, setDetails] = useState<DetailsRow>(() => {
    return (
      props.details ?? {
        performance_id: performanceId,
        load_in_time: null,
        set_start_time: null,
        set_end_time: null,
        set_minutes: null,
        customer_charge_yen: null,
        one_drink_required: null,
        notes: null,
            open_time: null,
        srart_ttime: null
      }
    );
  });
    const [performance, setPerformance] = useState<PerformanceRow>(() => {
    return (
        props.performance ?? {
            performance_id: performanceId,
            act_id: act?.id,
            open_time: null,
            srart_ttime: null
        }
    );
  });

  const [serverActId, setServerActId] = useState(props.performance.act_id);
  if (serverActId !== props.performance.act_id) {
    setServerActId(props.performance.act_id);
    // 名義変更の refresh では編集中の日時等を保ち、名義に依存する state を同期する。
    setPerformance(p => ({ ...p, act_id: props.performance.act_id }));
    setAct(props.act);
    setPrepTasks(props.prepTasks ?? []);
    setReservationEnabled(props.reservationSettings.enabled);
    setReservations(props.reservations);
  }

  const coreEditorRef = useRef<PersonalPerformanceCoreEditorHandle>(null);

  const [savingDetails, setSavingDetails] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [newMessage, setNewMessage] = useState("");
  const [newMessageSource, setNewMessageSource] = useState("LINE");
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState("");
  const [editingSource, setEditingSource] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);

  const titleLine = useMemo(() => {
    const venue = performance.venue_name ? ` @ ${performance.venue_name}` : "";
    return `${performance.event_date}${venue}`;
  }, [performance]);

  const actLabel = useMemo(() => {
    if (!act) return "出演名義：なし";
    return act.act_type ? `${act.name}（${act.act_type}）` : act.name;
  }, [act]);
  const shareText = useMemo(() => {
    return buildPerformancePost({
      performance,
      act,
      event,
      details,
      attachments: props.attachments,
      publicPageUrl: buildBandPageUrl(origin, slug),
      reservationUrl: isReservationOpen({ ...performance, reservation_enabled: reservationEnabled }, today)
        ? buildReservationUrl(origin, slug, performanceId) : "",
    });
  }, [performance, act, event, details, props.attachments, origin, slug, performanceId, reservationEnabled, today]);

  // 企画告知文（event_idがある場合のみ）
  const eventShareText = useMemo(() => {
    if (!event) return null;
    return buildEventPost({
      event,
      venueName: performance.venue_name ?? "",
      actNames: props.eventActNames,
    });
  }, [event, performance.venue_name, props.eventActNames]);

  const [shareMode, setShareMode] = useState<"individual" | "event">("individual");

  const saveDetails = async () => {
    // DBのtime列は秒付きで返るため、フォームとActionにはHH:MMを渡す。
    const result = validatePerformanceForm({
      ...details, title: performance.event_id ? undefined : performance.title,
      open_time: performance.open_time?.slice(0, 5), start_time: performance.start_time?.slice(0, 5),
      load_in_time: details.load_in_time?.slice(0, 5), set_start_time: details.set_start_time?.slice(0, 5),
      set_end_time: details.set_end_time?.slice(0, 5),
    });
    setValidationErrors(Object.values(result.errors));
    if (!result.valid) return;

    setSavingDetails(true);
    try {
      let coreResult: { eventDate: string; venueId: string | null; venueName: string | null } | undefined;
      if (!performance.event_id && coreEditorRef.current) {
        coreResult = await coreEditorRef.current.save();
        const eventDate = coreResult.eventDate;
        setPrepTasks(prev => prev.map(t => t.offset_days == null ? t : { ...t, due_date: dueDateFor(eventDate, t.offset_days) }));
      }

      await savePerformanceDetailsFullAction({
        performanceId,
        ...result.data,
        title: performance.event_id ? undefined : result.data.title,
        notes: details.notes,
      });

      if (coreResult) {
        const newVenueName = coreResult.venueId
          ? venues.find((v) => v.id === coreResult!.venueId)?.name ?? coreResult.venueName
          : coreResult.venueName;
        setPerformance((p) => ({
          ...p,
          event_date: coreResult!.eventDate,
          venue_id: coreResult!.venueId,
          venue_name: newVenueName,
        }));
      }

      router.refresh();
    } catch (e: unknown) {
      alert((e && typeof e === "object" && "message" in e ? String(e.message) : null) ?? "保存に失敗しました。");
    } finally {
      setSavingDetails(false);
    }
  };

  const onUploadFlyer = async (file: File) => {
    if (!file) return;

    const MILLION = 1024 * 1024;
    if (5 * MILLION < file.size) {
      alert("ファイルサイズが5ＭBを超過しているため、アップロードできません。ファイルサイズを縮小してください。");
      return;
    }

    if (!performance.act_id) {
      alert("このライブに出演名義（act）が設定されていません。共有アップロードできません。");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("performanceId", performanceId);
      fd.set("actId", performance.act_id);
      fd.set("file", file);

      await uploadPerformanceFlyerAction(fd);
      router.refresh();
    } catch (e: unknown) {
      alert((e && typeof e === "object" && "message" in e ? String(e.message) : null) ?? "アップロードに失敗しました。");
    } finally {
      setUploading(false);
    }
  };

  const deleteAttachment = async (att: AttachmentRow) => {
    const ok = window.confirm("この画像を削除しますか？");
    if (!ok) return;

    try {
      await deletePerformanceAttachmentAction({
        performanceId,
        attachmentId: att.id,
      });
      router.refresh();
    } catch (e: unknown) {
      alert((e && typeof e === "object" && "message" in e ? String(e.message) : null) ?? "削除に失敗しました。");
    }
  };

  // フライヤーを統合（performance + event）
  const allFlyers: FlyerItem[] = useMemo(() => {
    const perfFlyers: FlyerItem[] = props.attachments.map((a) => ({
      id: a.id,
      file_url: a.file_url,
      created_at: a.created_at,
      source: "performance" as const,
    }));

    const eventFlyers: FlyerItem[] = props.eventAttachments.map((a) => ({
      id: a.id,
      file_url: a.file_url,
      created_at: a.created_at,
      source: "event" as const,
    }));

    // 作成日時の新しい順にソート
    return [...perfFlyers, ...eventFlyers].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [props.attachments, props.eventAttachments]);

  // FlyerSection用の削除ハンドラ
  const handleDeleteFlyer = async (flyer: FlyerItem) => {
    if (flyer.source === "event") {
      alert("イベントのフライヤーは企画ページから削除できます。");
      return;
    }
    // performance添付の場合
    const att = props.attachments.find((a) => a.id === flyer.id);
    if (att) {
      await deleteAttachment(att);
    }
  };

  const postMessage = async () => {
    if (!newMessage.trim()) return;

    setPosting(true);
    try {
      await postPerformanceMessageAction({
        performanceId,
        body: newMessage.trim(),
        source: newMessageSource || null,
      });
      setNewMessage("");
      router.refresh();
    } catch (e: unknown) {
      alert((e && typeof e === "object" && "message" in e ? String(e.message) : null) ?? "保存に失敗しました（message）。");
    } finally {
      setPosting(false);
    }
  };

  const startEditMessage = (m: { id: string; body: string; source: string | null }) => {
    setEditingMessageId(m.id);
    setEditingBody(m.body);
    setEditingSource(m.source ?? "");
  };

  const saveEditMessage = async () => {
    if (!editingMessageId) return;
    setSavingEdit(true);
    try {
      await updatePerformanceMessageAction({
        messageId: editingMessageId,
        body: editingBody.trim(),
        source: editingSource.trim() || null,
      });
      setEditingMessageId(null);
      router.refresh();
    } catch (e: unknown) {
      alert((e && typeof e === "object" && "message" in e ? String(e.message) : null) ?? "編集に失敗しました。");
    } finally {
      setSavingEdit(false);
    }
  };

  const deleteMessage = async (messageId: string) => {
    const ok = window.confirm("このメッセージを削除しますか？");
    if (!ok) return;
    setDeletingMessageId(messageId);
    try {
      await deletePerformanceMessageAction({ messageId });
      router.refresh();
    } catch (e: unknown) {
      alert((e && typeof e === "object" && "message" in e ? String(e.message) : null) ?? "削除に失敗しました。");
    } finally {
      setDeletingMessageId(null);
    }
  };

  const acceptOffer = async () => {
    if (!performance.event_id) return;
    if (!performance.act_id) {
      alert("出演名義（act）が未設定のため受諾できません。名義を設定してください。");
      return;
    }
    if (performance.status && performance.status !== "offered" && performance.status !== "pending_reconfirm") {
      alert("この出演は受諾できる状態ではありません。");
      return;
    }
    const ok = window.confirm("このオファーを受諾しますか？");
    if (!ok) return;

    setAccepting(true);
    try {
      await acceptOfferAction({
        performanceId,
        eventId: performance.event_id,
        actId: performance.act_id,
      });
      alert("受諾しました。");
      router.refresh();
    } catch (e: unknown) {
      alert((e && typeof e === "object" && "message" in e ? String(e.message) : null) ?? "受諾に失敗しました。");
    } finally {
      setAccepting(false);
    }
  };

  const withdrawFromEvent = async () => {
    if (!performance.event_id) return;
    if (performance.status === "canceled") {
      alert("すでに辞退（キャンセル）済みです。");
      return;
    }
    const ok = window.confirm(
      "この出演を辞退します。\n" +
        "・イベントからの出演枠は解放されます\n" +
        "・元に戻すには、再度応募/オファーなどの手続きが必要になる可能性があります\n\n" +
        "辞退しますか？"
    );
    if (!ok) return;

    setWithdrawing(true);
    try {
      await withdrawFromEventAction({
        performanceId,
        eventId: performance.event_id,
      });
      alert("辞退しました。");
      router.refresh();
    } catch (e: unknown) {
      alert((e && typeof e === "object" && "message" in e ? String(e.message) : null) ?? "辞退に失敗しました。");
    } finally {
      setWithdrawing(false);
    }
  };

  const deletePerformance = async () => {
    if (performance.event_id) {
      alert("この出演はイベントに紐づいているため、この画面から削除できません。辞退/キャンセルの操作を使ってください。");
      return;
    }
    const ok = window.confirm(
      "このライブ（個人登録）を削除します。\n" +
        "・確認事項、コピペ文章、添付フライヤーも一緒に消えます\n" +
        "・元に戻せません\n\n" +
        "本当に削除しますか？"
    );
    if (!ok) return;

    setDeleting(true);
    try {
        await deletePersonalPerformanceAction({ performanceId });
      } catch (e: unknown) {
          // redirect() は内部的に例外を投げるので、ここに来ることがある
          if (e && typeof e === "object" && "digest" in e && typeof e.digest === "string" && e.digest.startsWith("NEXT_REDIRECT")) {
            alert("削除しました。");
            return; // 何もしない
          }
          alert((e && typeof e === "object" && "message" in e ? String(e.message) : null) ?? "削除に失敗しました。");
      } finally {
          setDeleting(false);
      }
  };

  // --- UIは現状ほぼそのまま（props.attachments/messages をそのまま使う） ---
  return (
    <main className="space-y-6">
      <PrepChecklist tasks={prepTasks} today={props.prepToday ?? todayJst()} eventDate={performance.event_date}
        onToggle={async (taskId, nextDone) => {
          const updated = await updatePrepTaskDoneAction({ taskId, nextDone });
          setPrepTasks(prev => prev.map(t => t.id === taskId ? updated : t));
          return updated;
        }}
        onAdd={async (label, dueDate) => {
          const task = await addPrepTaskAction(performanceId, label, dueDate);
          setPrepTasks(prev => [...prev, task]); return task;
        }}
        onDelete={async id => { await deletePrepTaskAction(id); setPrepTasks(prev => prev.filter(t => t.id !== id)); }}
      />
      <ReservationManager
        performanceId={performanceId}
        slug={props.reservationSettings.slug}
        enabled={reservationEnabled}
        canEditEnabled={currentProfileId === props.performance.profile_id}
        reservations={reservations}
        onSetEnabled={async enabled => {
          await setReservationEnabledAction(performanceId, enabled);
          setReservationEnabled(enabled);
        }}
        onSetStatus={async (id, status) => {
          if (status === "active") await restoreReservationAction(id);
          else await cancelReservationAction(id);
          setReservations(await getReservationsForPerformanceAction(performanceId));
        }}
      />
      <section className="rounded-xl border bg-white px-4 py-3 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">{titleLine}</div>
            {act ? (
              <Link
                href={`/musician/acts/${act.id}`}
                className="text-base font-bold hover:underline"
              >
                {actLabel}
              </Link>
            ) : (
              <div className="text-base font-bold">{actLabel}</div>
            )}
            <ReassignPerformanceAct
              performanceId={performanceId} profileId={performance.profile_id}
              currentProfileId={currentProfileId} eventId={performance.event_id}
              actId={performance.act_id} actName={act?.name ?? "なし"} acts={props.myActs ?? []}
              hasSetlistSongs={props.setlistItems.length > 0}
              hasLinkedRehearsals={props.rehearsals.some(r => r.performance_id === performanceId)}
              reservationEnabled={reservationEnabled}
              onSuccess={nextAct => {
                setPerformance(p => ({ ...p, act_id: nextAct.id }));
                setAct(nextAct);
                setPrepTasks(tasks => tasks.map(task => ({ ...task, act_id: nextAct.id })));
                router.refresh();
              }}
            />
          </div>

          <div className="grid gap-2">
            {performance.event_id && performance.status !== "canceled" && (
              <>
                {(performance.status === "offered" || performance.status === "pending_reconfirm") && (
                  <button
                    type="button"
                    onClick={() => void acceptOffer()}
                    disabled={accepting}
                    className="shrink-0 inline-flex items-center rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                  >
                    {accepting ? "受諾中…" : "受諾"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void withdrawFromEvent()}
                  disabled={withdrawing}
                  className="shrink-0 inline-flex items-center rounded border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 disabled:opacity-50"
                >
                  {withdrawing ? "辞退中…" : "辞退"}
                </button>
              </>
            )}

            {!performance.event_id && (
              <button
                type="button"
                onClick={() => void deletePerformance()}
                disabled={deleting}
                className="shrink-0 inline-flex items-center rounded border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 disabled:opacity-50"
              >
                {deleting ? "削除中…" : "削除"}
              </button>
            )}
          </div>
        </div>

        <div className="mt-4">
          {performance.event_id ? (
            isOrganizer && event ? (
              <CoreInfoEditor
                eventId={event.id}
                currentDateISO={event.event_date}
                currentVenueId={event.venue_id}
                venues={venues}
              />
            ) : (
              <div className="rounded-xl border p-4 text-sm text-neutral-700">
                この出演はイベントに紐づいています。日付・会場の変更は主催者のみ可能です。
              </div>
            )
          ) : (
            <PersonalPerformanceCoreEditor
              ref={coreEditorRef}
              performanceId={performance.id}
              eventDate={performance.event_date}
              venueId={performance.venue_id}
              venueName={performance.venue_name}
              venues={venues}
            />
          )}
        </div>

        <label className="block mt-4 text-sm">
          イベント名
          {performance.event_id ? <p className="mt-1">{event?.title ?? performance.event_title ?? ""}</p> : (
            <input className="mt-1 block w-full rounded border px-2 py-1" value={performance.title ?? ""}
              onChange={e => setPerformance(p => ({ ...p, title: e.target.value }))} />
          )}
        </label>
        {/* details UI…（今のUIそのまま） */}
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <div className="grid grid-cols-2 gap-2">
                        <label className="block text-sm">料金（円）
                          <input type="number" inputMode="numeric" min={0} max={1000000}
                            className="mt-1 w-full rounded border px-2 py-1" value={details.customer_charge_yen ?? ""}
                            onChange={e => setDetails(p => ({ ...p, customer_charge_yen: e.target.value === "" ? null : Number(e.target.value) }))} />
                        </label>
                        <label className="flex gap-2 items-center text-sm">
                          <input type="checkbox" checked={details.one_drink_required === true}
                            onChange={e => setDetails(p => ({ ...p, one_drink_required: e.target.checked }))} />ワンドリンク別
                        </label>
                        <label className="block text-sm">出演開始
                          <input type="time" className="mt-1 w-full rounded border px-2 py-1" value={details.set_start_time?.slice(0, 5) ?? ""}
                            onChange={e => setDetails(p => ({ ...p, set_start_time: e.target.value || null }))} />
                        </label>

                        <label className="block">
                            <span className="text-[11px] text-gray-500">開場</span>
                            <input
                                type="time"
                                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                                value={performance.open_time ?? ""}
                                onChange={(e) => setPerformance((p) => ({ ...p, open_time: e.target.value || null }))}
                            />
                        </label>

                        <label className="block">
                            <span className="text-[11px] text-gray-500">開演</span>
                            <input
                                type="time"
                                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                                value={performance.start_time ?? ""}
                                onChange={(e) => setPerformance((p) => ({ ...p, start_time: e.target.value || null }))}
                            />
                        </label>
                        <label className="block">
                            <span className="text-[11px] text-gray-500">入り（任意）</span>
                            <input
                                type="time"
                                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                                value={details.load_in_time ?? ""}
                                onChange={(e) => setDetails((p) => ({ ...p, load_in_time: e.target.value || null }))}
                            />
                        </label>


                        <label className="block">
                            <span className="text-[11px] text-gray-500">持ち時間（分）</span>
                            <input
                                type="number"
                                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                                value={details.set_minutes ?? ""}
                                onChange={(e) =>
                                    setDetails((p) => ({ ...p, set_minutes: e.target.value === "" ? null : Number(e.target.value) }))
                                }
                                min={1}
                                max={600}
                            />
                        </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        {/* バリデーションエラー表示 */}
                        {validationErrors.length > 0 && (
                            <div className="col-span-2 rounded bg-red-50 border border-red-200 px-3 py-2">
                                {validationErrors.map((error, index) => (
                                    <p key={index} className="text-xs text-red-600">{error}</p>
                                ))}
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={saveDetails}
                            disabled={savingDetails}
                            className="col-span-2 inline-flex items-center justify-center rounded bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
                        >
                            {savingDetails ? "保存中…" : "確認事項を保存"}
                        </button>
                    </div>
                </div>
            </section>

<section className="hidden rounded-xl border bg-white px-4 py-3 shadow-sm">
  {/* ヘッダー：情報 / 開場開演 / 操作 */}
{/* ヘッダー：情報 / 開場開演 / 操作（内側は透明） */}
<div className="grid gap-3 md:grid-cols-[1fr,auto,auto] md:items-start">
  {/* 左：日付・会場・名義 */}
  <div className="min-w-0">
    <div className="text-sm font-semibold">{titleLine}</div>
    <div className="mt-0.5 text-base font-bold truncate">{actLabel}</div>
  </div>

  {/* 中央：開場・開演（透明、コンパクト） */}
  <div className="md:pt-0.5">
    <div className="grid grid-cols-2 gap-2">
      <label className="block">
        <span className="text-[11px] text-gray-500">開場</span>
        <input
          type="time"
          className="mt-1 w-full rounded border bg-white px-2 py-1 text-sm disabled:bg-gray-50"
          value={performance.open_time ?? ""}
          disabled={!!performance.event_id} // ←仕様通り：イベント紐づきは編集不可
          onChange={() => {
            // あなたの改修済みロジックに合わせて
          }}
        />
      </label>

      <label className="block">
        <span className="text-[11px] text-gray-500">開演</span>
        <input
          type="time"
          className="mt-1 w-full rounded border bg-white px-2 py-1 text-sm disabled:bg-gray-50"
          value={performance.start_time ?? ""}
          disabled={!!performance.event_id}
          onChange={() => {
            // あなたの改修済みロジックに合わせて
          }}
        />
      </label>
    </div>

    {performance.event_id && (
      <div className="mt-1 text-[11px] text-gray-500">
        ※イベントに紐づく出演のため、時刻は編集できません
      </div>
    )}
  </div>

  {/* 右：操作ボタン（モバイル横 / md縦） */}
  <div className="flex gap-2 md:flex-col md:items-stretch md:gap-2">
    {performance.event_id && performance.status !== "canceled" && (
      <>
        {(performance.status === "offered" || performance.status === "pending_reconfirm") && (
          <button
            type="button"
            onClick={() => void acceptOffer()}
            disabled={accepting}
            className="inline-flex flex-1 items-center justify-center rounded bg-emerald-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50 md:flex-none"
          >
            {accepting ? "受諾中…" : "受諾"}
          </button>
        )}

        <button
          type="button"
          onClick={() => void withdrawFromEvent()}
          disabled={withdrawing}
          className="inline-flex flex-1 items-center justify-center rounded border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-amber-800 disabled:opacity-50 md:flex-none"
        >
          {withdrawing ? "辞退中…" : "辞退"}
        </button>
      </>
    )}

    {!performance.event_id && (
      <button
        type="button"
        onClick={() => void deletePerformance()}
        disabled={deleting}
        className="inline-flex items-center justify-center rounded border border-red-300 bg-white px-3 py-2 text-xs font-medium text-red-700 disabled:opacity-50"
      >
        {deleting ? "削除中…" : "削除"}
      </button>
    )}
  </div>
</div>


  {/* 以降もそのまま */}
</section>

            {/* リハーサル */}
            <section className="rounded-xl border bg-white px-4 py-3 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">リハーサル</h2>
                {props.act && (
                  <Link
                    href={`/musician/rehearsals?actId=${props.act.id}`}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    リハを追加
                  </Link>
                )}
              </div>

              {props.rehearsals.length === 0 ? (
                <div className="rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs text-yellow-800">
                  リハーサル未登録
                </div>
              ) : (
                <>
                  <div className="text-xs text-gray-500">
                    {props.rehearsals.length}件 / 直近：{props.rehearsals[0].rehearsal_date}
                  </div>
                  <div className="space-y-1">
                    {props.rehearsals.map((r) => (
                      <div key={r.id} className="flex gap-2 text-xs text-gray-700">
                        <span className="font-medium">{r.rehearsal_date}</span>
                        {r.studio_name && <span>{r.studio_name}</span>}
                        {formatRehearsalTime(r.start_time, r.end_time) && (
                          <span className="text-gray-500">
                            {formatRehearsalTime(r.start_time, r.end_time)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            {/* setlist */}
            <SetlistSection
              key={props.performance.act_id ?? "no-act"}
              performanceId={performanceId}
              setlist={props.setlist}
              items={props.setlistItems}
              actSongs={props.actSongs}
            />

            {/* flyer */}
            <FlyerSection
              flyers={allFlyers}
              canUpload={!!performance.act_id}
              uploading={uploading}
              onUpload={onUploadFlyer}
              onDelete={handleDeleteFlyer}
              emptyMessage="フライヤー画像を登録しておくと探す手間が省けます。"
            />

            {/* 告知文プレビュー */}
            {eventShareText ? (
              <section className="rounded-xl border bg-white px-4 py-3 shadow-sm space-y-3">
                <h2 className="text-sm font-semibold">SNS告知文</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShareMode("individual")}
                    className={`rounded px-3 py-1 text-xs font-medium ${
                      shareMode === "individual"
                        ? "bg-slate-900 text-white"
                        : "border border-gray-300 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    個別告知文
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareMode("event")}
                    className={`rounded px-3 py-1 text-xs font-medium ${
                      shareMode === "event"
                        ? "bg-slate-900 text-white"
                        : "border border-gray-300 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    企画全体の告知文
                  </button>
                </div>
                <SharePostPreview
                  key={shareMode}
                  text={shareMode === "event" ? eventShareText : shareText}
                  bare
                />
              </section>
            ) : (
              <SharePostPreview text={shareText} title="SNS告知文" />
            )}

            {/* messages */}
            <section className="rounded-xl border bg-white px-4 py-3 shadow-sm space-y-3">
                <h2 className="text-sm font-semibold">主催者からの文章（コピペ）</h2>

                <div className="grid gap-2">
                    <div className="flex gap-2">
                        <input
                            type="text"
                            className="w-28 rounded border px-2 py-1 text-sm"
                            value={newMessageSource}
                            onChange={(e) => setNewMessageSource(e.target.value)}
                            placeholder="LINE"
                        />
                        <button
                            type="button"
                            onClick={postMessage}
                            disabled={posting || !newMessage.trim()}
                            className="rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                        >
                            {posting ? "保存中…" : "保存"}
                        </button>
                    </div>

                    <textarea
                        className="w-full rounded border px-2 py-1 text-sm h-28"
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        placeholder="LINEで届いた案内文を、そのまま貼り付けてください。"
                    />
                </div>

                {props.messages.length === 0 ? (
                    <p className="text-xs text-gray-600">文章で届く案内をここに集約できます。</p>
                ) : (
                    <div className="space-y-2">
                        {props.messages.map((m) => (
                            <div key={m.id} className="rounded border bg-white px-3 py-2">
                                {editingMessageId === m.id ? (
                                    <div className="grid gap-2">
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                className="w-28 rounded border px-2 py-1 text-sm"
                                                value={editingSource}
                                                onChange={(e) => setEditingSource(e.target.value)}
                                                placeholder="LINE"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => void saveEditMessage()}
                                                disabled={savingEdit || !editingBody.trim()}
                                                className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white disabled:opacity-50"
                                            >
                                                {savingEdit ? "保存中…" : "保存"}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingMessageId(null)}
                                                className="rounded border border-gray-300 px-3 py-1 text-xs text-gray-600"
                                            >
                                                キャンセル
                                            </button>
                                        </div>
                                        <textarea
                                            className="w-full rounded border px-2 py-1 text-sm h-28"
                                            value={editingBody}
                                            onChange={(e) => setEditingBody(e.target.value)}
                                        />
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex items-center justify-between mb-1">
                                            <div className="text-[11px] text-gray-500">
                                                {m.source ? `${m.source} / ` : ""}
                                                {new Date(m.created_at).toLocaleString()}
                                            </div>
                                            <div className="flex gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => startEditMessage(m)}
                                                    className="rounded px-2 py-0.5 text-[11px] text-blue-600 border border-blue-200 hover:bg-blue-50"
                                                >
                                                    編集
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => void deleteMessage(m.id)}
                                                    disabled={deletingMessageId === m.id}
                                                    className="rounded px-2 py-0.5 text-[11px] text-red-600 border border-red-200 hover:bg-red-50 disabled:opacity-50"
                                                >
                                                    {deletingMessageId === m.id ? "削除中…" : "削除"}
                                                </button>
                                            </div>
                                        </div>
                                        <div className="text-xs text-gray-800 whitespace-pre-wrap">{m.body}</div>
                                    </>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </section>

            <PerformanceMemoEditor
                performanceId={performance.id}
                eventDate={performance.event_date}
                initialRecordMemo={performance.memo}
                initialPrepNotes={details?.notes ?? null}
            />

            <div className="pt-4">
                <Link href="/musician/performances" className="text-sm text-blue-600 underline">
                    タイムラインへ戻る
                </Link>
            </div>
        </main>
    );
}
