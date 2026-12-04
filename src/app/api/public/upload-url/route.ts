import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient, isSupabaseConfigured } from '@/lib/supabase/admin';

const ipUploadHits = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_UPLOADS = 40;

function checkUploadRate(ip: string): boolean {
  const now = Date.now();
  const entry = ipUploadHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipUploadHits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_UPLOADS) return false;
  entry.count += 1;
  return true;
}

const requestSchema = z.object({
  sessionId: z.string().min(8).max(80),
  photoType: z.enum(['gondola', 'promoter', 'competitor', 'damaged_expired', 'extra']),
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  fileSize: z.number().int().positive().max(5 * 1024 * 1024, 'Arquivo excede o limite de 5 MB.'),
});

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase não configurado.' }, { status: 503 });
  }

  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';

  if (!checkUploadRate(ip)) {
    return NextResponse.json(
      { error: 'Limite temporário de uploads atingido. Aguarde alguns minutos.' },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Parâmetros de upload inválidos.' },
        { status: 400 }
      );
    }

    const { sessionId, photoType, contentType } = parsed.data;
    const extMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/heic': 'heic',
    };
    const ext = extMap[contentType] || 'jpg';
    const safeSession = sessionId.replace(/[^a-zA-Z0-9_-]/g, '');
    const storagePath = `uploads/${safeSession}/${photoType}-${crypto.randomUUID()}.${ext}`;

    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase.storage
      .from('closing-photos')
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      console.error('Erro ao gerar signed upload URL:', error);
      return NextResponse.json(
        { error: 'Não foi possível preparar o envio da foto.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      signedUrl: data.signedUrl,
      token: data.token,
      storagePath,
    });
  } catch (err) {
    console.error('Erro em POST /api/public/upload-url:', err);
    return NextResponse.json({ error: 'Erro interno no upload.' }, { status: 500 });
  }
}
