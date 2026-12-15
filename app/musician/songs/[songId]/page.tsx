// app/musician/songs/[songId]/page.tsx
import { getSongById } from "@/lib/api/songs";
import SongDetailClient from "./SongDetailClient";
import { notFound } from "next/navigation";
import { getMyActs } from "@/lib/api/acts";

export default async function SongDetailPage({ params }: { params: Promise<{ songId: string }> }) {
  const { songId } = await params;
  const song = await getSongById(songId);
  if (!song) notFound();
  const act = (await getMyActs()).find(a => a.id === song.act_id);
  return <SongDetailClient songId={songId} song={song} act={act} />;
}
