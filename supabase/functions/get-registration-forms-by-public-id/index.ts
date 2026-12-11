import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type RestrictedForm = {
  id: string;
  title: string;
  description: string | null;
  url: string;
  circular_url: string | null;
  authorization_url: string | null;
  open_date: string | null;
  close_date: string | null;
  access_type: "restricted";
  form_type: "registration" | "payment";
  payment_activities: string[];
  payment_previous_form_id: string | null;
  payment_previous_activities: string[];
  already_answered: boolean;
};

type StudentRow = {
  id: string;
  name: string;
  dni: string;
  gender: string;
  parent_email: string | null;
  school: string;
  birth_date: string | null;
  group_id: string | null;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "method_not_allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const internalEmailSecret = Deno.env.get("INTERNAL_EMAIL_FUNCTION_SECRET");

    if (!supabaseUrl || !serviceRoleKey || !internalEmailSecret) {
      console.error("Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or INTERNAL_EMAIL_FUNCTION_SECRET");
      return jsonResponse({ ok: false, error: "server_configuration_error" }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json().catch(() => null);
    const rawPublicId = body?.public_id;

    if (typeof rawPublicId !== "string") {
      return jsonResponse({ ok: true, status: "not_found", forms: [] }, 200);
    }

    const publicId = rawPublicId.trim().toUpperCase();

    if (!publicId) {
      return jsonResponse({ ok: true, status: "not_found", forms: [] }, 200);
    }

    const { data: accessRow, error: accessError } = await supabase
      .from("student_public_access")
      .select("student_id")
      .eq("public_id", publicId)
      .maybeSingle();

    if (accessError) {
      console.error("Error fetching student_public_access:", accessError);
      return jsonResponse({ ok: false, error: "internal_error" }, 500);
    }

    if (!accessRow?.student_id) {
      return jsonResponse({ ok: true, status: "not_found", forms: [] }, 200);
    }

    const { data: studentRow, error: studentError } = await supabase
      .from("students")
      .select("id, name, dni, gender, parent_email, school, birth_date, group_id")
      .eq("id", accessRow.student_id)
      .maybeSingle<StudentRow>();

    if (studentError) {
      console.error("Error fetching student:", studentError);
      return jsonResponse({ ok: false, error: "internal_error" }, 500);
    }

    if (!studentRow?.group_id) {
      return jsonResponse({ ok: true, status: "not_found", forms: [] }, 200);
    }

    const normalizedEmail = normalizeEmail(studentRow.parent_email);

    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      return jsonResponse(
        {
          ok: true,
          status: "verification_required",
          forms: [],
          message:
            "El correo de contacto asociado a este catecúmeno no es válido. Debes contactar con la parroquia para corregirlo.",
        },
        200
      );
    }

    const { data: verifiedRow, error: verifiedError } = await supabase
      .from("parent_email_verifications")
      .select("id, verified_at")
      .eq("normalized_email", normalizedEmail)
      .maybeSingle();

    if (verifiedError) {
      console.error("Error fetching parent_email_verifications:", verifiedError);
      return jsonResponse({ ok: false, error: "internal_error" }, 500);
    }

    if (!verifiedRow) {
      await ensureVerificationEmailSent({
        supabase,
        supabaseUrl,
        serviceRoleKey,
        internalEmailSecret,
        studentId: studentRow.id,
        publicId,
        email: studentRow.parent_email!,
        normalizedEmail,
        studentName: studentRow.name,
      });

      return jsonResponse(
        {
          ok: true,
          status: "verification_required",
          forms: [],
          message:
            `Te hemos enviado un correo de verificación a ${studentRow.parent_email}. Hasta que no pulses el enlace del email no podrás acceder a los formularios.`,
        },
        200
      );
    }

    const forms = await getRestrictedFormsForStudent(supabase, studentRow, publicId);

    return jsonResponse({ ok: true, status: "verified", forms }, 200);
  } catch (error) {
    console.error("Unhandled error in get-registration-forms-by-public-id:", error);
    return jsonResponse({ ok: false, error: "internal_error" }, 500);
  }
});

async function getRestrictedFormsForStudent(
  supabase: ReturnType<typeof createClient>,
  studentRow: StudentRow,
  publicId: string
) {
  const { data: groupRow, error: groupError } = await supabase
    .from("groups")
    .select("name")
    .eq("id", studentRow.group_id)
    .maybeSingle();

  if (groupError) {
    console.error("Error fetching group:", groupError);
    throw groupError;
  }

  const groupName = groupRow?.name ?? "";

  const { data: relationRows, error: relationError } = await supabase
    .from("registration_form_groups")
    .select("form_id")
    .eq("group_id", studentRow.group_id);

  if (relationError) {
    console.error("Error fetching registration_form_groups:", relationError);
    throw relationError;
  }

  const formIds = [...new Set((relationRows ?? []).map((row) => row.form_id).filter(Boolean))];

  if (formIds.length === 0) {
    return [];
  }

  const { data: formsData, error: formsError } = await supabase
    .from("registration_forms")
    .select(`
      id,
      title,
      description,
      url,
      circular_url,
      authorization_url,
      active,
      access_type,
      open_date,
      close_date,
      prefill_public_id_entry,
      prefill_name_entry,
      prefill_dni_entry,
      prefill_gender_entry,
      prefill_parent_email_entry,
      prefill_school_entry,
      prefill_birth_date_entry,
      prefill_group_entry,
      form_type,
      payment_activities,
      payment_previous_form_id,
      payment_previous_activities
    `)
    .in("id", formIds)
    .eq("active", true)
    .eq("access_type", "restricted");

  if (formsError) {
    console.error("Error fetching registration_forms:", formsError);
    throw formsError;
  }

  const answeredFormIds = await getAnsweredFormIds(supabase, formIds, publicId);

  const now = Date.now();

  const forms: RestrictedForm[] = (formsData ?? [])
    .filter((form) => {
      if (!form) return false;
      if (form.active !== true) return false;
      if (form.access_type !== "restricted") return false;

      if (form.open_date) {
        const openTime = new Date(form.open_date).getTime();
        if (Number.isNaN(openTime)) return false;
      }

      if (form.close_date) {
        const closeTime = new Date(form.close_date).getTime();
        if (Number.isNaN(closeTime) || now > closeTime) return false;
      }

      return true;
    })
    .map((form) => ({
      id: form.id,
      title: form.title,
      description: form.description,
      // Los formularios de pago no llevan los datos del alumno: se
      // prerrellenan con los participantes que se indican en el portal
      // (payment-form-access).
      url: form.form_type === "payment" ? form.url : buildPrefilledUrl(form.url, {
        [form.prefill_public_id_entry]: publicId,
        [form.prefill_name_entry]: studentRow.name,
        [form.prefill_dni_entry]: studentRow.dni,
        [form.prefill_gender_entry]: mapDatabaseGenderToGoogleForm(studentRow.gender),
        [form.prefill_parent_email_entry]: studentRow.parent_email,
        [form.prefill_school_entry]: studentRow.school,
        [form.prefill_birth_date_entry]: formatBirthDate(studentRow.birth_date),
        [form.prefill_group_entry]: groupName,
      }),
      circular_url: form.circular_url,
      authorization_url: form.authorization_url,
      open_date: form.open_date,
      close_date: form.close_date,
      access_type: "restricted",
      form_type: form.form_type === "payment" ? "payment" : "registration",
      payment_activities: form.payment_activities ?? [],
      payment_previous_form_id: form.payment_previous_form_id ?? null,
      payment_previous_activities: form.payment_previous_activities ?? [],
      already_answered: answeredFormIds.has(form.id),
    }))
    .sort((a, b) => {
      const aTime = a.open_date ? new Date(a.open_date).getTime() : 0;
      const bTime = b.open_date ? new Date(b.open_date).getTime() : 0;
      return bTime - aTime;
    });

  return forms;
}

/**
 * Formularios que esta persona ya ha respondido: los que tienen alguna
 * respuesta validada (validated_ok) en la que una de las respuestas es
 * exactamente su identificador. El ILIKE sobre el texto de `answers` acota en
 * la base de datos; la comprobación exacta evita coincidencias parciales.
 *
 * Es solo un aviso en la portada, así que si la consulta falla se devuelve
 * un conjunto vacío en lugar de romper el acceso a los formularios.
 */
async function getAnsweredFormIds(
  supabase: ReturnType<typeof createClient>,
  formIds: string[],
  publicId: string
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("google_form_processed_responses")
    .select("registration_form_id, answers:raw_response->answers")
    .in("registration_form_id", formIds)
    .eq("processing_status", "validated_ok")
    .ilike("raw_response->>answers", `%${publicId}%`);

  if (error) {
    console.error("Error fetching google_form_processed_responses:", error);
    return new Set();
  }

  const answered = new Set<string>();

  for (const row of data ?? []) {
    if (!row.registration_form_id) continue;

    const values = Object.values(row.answers ?? {}).flatMap(
      (answer: any) => answer?.textAnswers?.answers ?? []
    );

    if (values.some((value: any) => String(value?.value ?? "").trim().toUpperCase() === publicId)) {
      answered.add(row.registration_form_id);
    }
  }

  return answered;
}

async function ensureVerificationEmailSent({
  supabase,
  supabaseUrl,
  serviceRoleKey,
  internalEmailSecret,
  studentId,
  publicId,
  email,
  normalizedEmail,
  studentName,
}: {
  supabase: ReturnType<typeof createClient>;
  supabaseUrl: string;
  serviceRoleKey: string;
  internalEmailSecret: string;
  studentId: string;
  publicId: string;
  email: string;
  normalizedEmail: string;
  studentName: string;
}) {
  const now = Date.now();
  const tenMinutesAgoIso = new Date(now - 10 * 60 * 1000).toISOString();

  const { data: recentToken, error: recentTokenError } = await supabase
    .from("parent_email_verification_tokens")
    .select("id, created_at")
    .eq("normalized_email", normalizedEmail)
    .eq("public_id", publicId)
    .is("consumed_at", null)
    .gt("created_at", tenMinutesAgoIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (recentTokenError) {
    console.error("Error checking recent token:", recentTokenError);
    throw recentTokenError;
  }

  if (recentToken) {
    return;
  }

  const rawToken = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
  const tokenHash = await sha256(rawToken);
  const expiresAt = new Date(now + 24 * 60 * 60 * 1000).toISOString();

  const { error: insertError } = await supabase
    .from("parent_email_verification_tokens")
    .insert({
      student_id: studentId,
      public_id: publicId,
      email,
      normalized_email: normalizedEmail,
      token_hash: tokenHash,
      expires_at: expiresAt,
    });

  if (insertError) {
    console.error("Error inserting verification token:", insertError);
    throw insertError;
  }

  const sendResponse = await fetch(
    `${supabaseUrl}/functions/v1/send-parent-verification-email`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "x-internal-function-secret": internalEmailSecret,
      },
      body: JSON.stringify({
        to: email,
        student_name: studentName,
        public_id: publicId,
        token: rawToken,
      }),
    }
  );

  const sendResult = await sendResponse.json().catch(() => null);

  if (!sendResponse.ok || !sendResult?.ok) {
    console.error("Error sending verification email:", sendResult);
    throw new Error("email_send_failed");
  }
}

function mapDatabaseGenderToGoogleForm(value: string | null | undefined): string {
  const normalized = (value ?? '').trim().toLowerCase()

  if (normalized === 'male') return 'MASCULINO'
  if (normalized === 'female') return 'FEMENINO'

  return value ?? ''
}

function normalizeEmail(email: string | null | undefined) {
  return (email ?? "").trim().toLowerCase();
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function sha256(value: string) {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function buildPrefilledUrl(
  baseUrl: string,
  entries: Record<string, string | null | undefined>
) {
  try {
    const url = new URL(baseUrl);

    for (const [entryKey, value] of Object.entries(entries)) {
      if (!entryKey || !value) continue;
      url.searchParams.set(entryKey, value);
    }

    return url.toString();
  } catch {
    return baseUrl;
  }
}

function formatBirthDate(value: string | null) {
  if (!value) return "";
  return value;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}