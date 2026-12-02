import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isAdminAuthenticated } from "@/lib/auth";

const BUCKET = "popup-media";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ useDirectStorage: false });
  }

  const body = await req.json().catch(() => ({}));
  const ext = String(body.ext || "mp4")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 10) || "mp4";

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Ensure public bucket exists
  const { data: buckets } = await supabase.storage.listBuckets();
  const exists = (buckets || []).some((b) => b.name === BUCKET);
  if (!exists) {
    await supabase.storage.createBucket(BUCKET, {
      public: true,
      fileSizeLimit: 50 * 1024 * 1024, // 50MB
    });
  }

  const filePath = `notice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUploadUrl(filePath);

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Failed to create upload URL" },
      { status: 500 }
    );
  }

  const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(filePath);

  return NextResponse.json({
    useDirectStorage: true,
    signedUrl: data.signedUrl,
    token: data.token,
    path: filePath,
    publicUrl: pub.publicUrl,
  });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: true });
  }

  const body = await req.json().catch(() => ({}));
  const mediaUrl = String(body.url || "");
  if (!mediaUrl.includes(`/${BUCKET}/`)) {
    return NextResponse.json({ ok: true });
  }

  const filePath = mediaUrl.split(`/${BUCKET}/`)[1]?.split("?")[0];
  if (!filePath) {
    return NextResponse.json({ ok: true });
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  await supabase.storage.from(BUCKET).remove([filePath]).catch(() => {});
  return NextResponse.json({ ok: true });
}
