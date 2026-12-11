import React, { useState, useEffect, useMemo } from 'react';
import type { User } from '@supabase/supabase-js';
import { motion } from 'motion/react';
import {
  Plus,
  Trash2,
  Power,
  PowerOff,
  XCircle,
  Search,
  RefreshCcw,
  Copy,
  KeyRound,
  Settings,
  AlertCircle,
  Mail,
  Receipt,
  ClipboardList,
  MapPin
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

import Login from './Login';
import DniAddressComparisonsModal from './DniAddressComparisonsModal';
import AccessLinksTab from './AccessLinksTab';
import { supabase } from '../lib/supabaseClient';
import {
  DEFAULT_SIBLING_DISCOUNTS,
  PAYMENT_ACTIVITIES,
  parsePaymentPrefillEntries,
} from '../../supabase/functions/_shared/paymentActivities';
import {
  RegistrationForm,
  GroupOption,
  StudentAccessRow,
  EditingForm,
  PaymentActivityKey,
  toDatetimeLocalValue,
  fromDatetimeLocalValue,
  normalizeSearchText,
  isValidGoogleEntryKey,
  parseDecimalInput
} from '../types';

const PAYMENT_DISCOUNT_FIELDS = [
  { field: 'payment_sibling_discount_pair', label: '2 hermanos (parejas)' },
  { field: 'payment_sibling_discount_trio', label: '3 hermanos (tríos)' },
  { field: 'payment_sibling_discount_four_plus', label: '4 o más hermanos' },
] as const;

const formatDecimalForInput = (value: number | null | undefined) => {
  if (value === null || value === undefined) return '';
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace('.', ',');
};

const formatPricesForInput = (
  prices: Partial<Record<PaymentActivityKey, number | undefined>> | null | undefined
): Partial<Record<PaymentActivityKey, string>> =>
  Object.fromEntries(
    Object.entries(prices ?? {}).map(([key, price]) => [key, formatDecimalForInput(price)])
  );

// Descuentos con los que se rellena la configuración de un formulario de pago.
const defaultDiscountInputs = {
  payment_sibling_discount_pair: formatDecimalForInput(DEFAULT_SIBLING_DISCOUNTS.pair),
  payment_sibling_discount_trio: formatDecimalForInput(DEFAULT_SIBLING_DISCOUNTS.trio),
  payment_sibling_discount_four_plus: formatDecimalForInput(DEFAULT_SIBLING_DISCOUNTS.fourPlus),
};

export default function AdminPanel({
  user,
  isCoordinator,
  authLoading,
  onLogin,
  onLogout,
}: {
  user: User | null;
  isCoordinator: boolean;
  authLoading: boolean;
  onLogin: (email: string, password: string) => Promise<void>;
  onLogout: () => Promise<void>;
}) {

  const [activeTab, setActiveTab] = useState<'forms' | 'access' | 'links'>('forms');

  const [forms, setForms] = useState<RegistrationForm[]>([]);
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [loadingForms, setLoadingForms] = useState(true);

  const [accessRows, setAccessRows] = useState<StudentAccessRow[]>([]);
  const [loadingAccess, setLoadingAccess] = useState(true);
  const [accessSearch, setAccessSearch] = useState('');
  const [selectedAccessGroupId, setSelectedAccessGroupId] = useState<'all' | string>('all');
  const [regeneratingStudentId, setRegeneratingStudentId] = useState<string | null>(null);

  const [remindersModalOpen, setRemindersModalOpen] = useState(false);
  const [sendingReminders, setSendingReminders] = useState(false);
  const [retryingReminders, setRetryingReminders] = useState(false);
  const [remindersError, setRemindersError] = useState('');
  const [remindersResult, setRemindersResult] = useState<{
    sent: number;
    failed: number;
    skippedStudents: number;
    retried: number;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingForm, setEditingForm] = useState<EditingForm | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [formModalError, setFormModalError] = useState<string | null>(null);
  const [syncingWatch, setSyncingWatch] = useState(false);
  const [copySourceSelectorOpen, setCopySourceSelectorOpen] = useState(false);
  const [addressComparisonsForm, setAddressComparisonsForm] = useState<RegistrationForm | null>(null);

  const blockedFormIds = [
    '1688ad22-3c20-4474-97d1-8e65b7cd2c5b',
    '53352ca6-2dc6-45d0-9f07-cc3d170e5736',
    '5d0b4e27-ba69-416c-af3f-7a29c72219d2',
    'c1c11f45-99b0-4d0d-95bc-02b2c6192437',
    '147418ab-9758-4062-8aca-714d65aef2a7',
    '5ce1a334-29b8-46e5-b5c9-3a233ea65309',
    '57c22a7c-3514-4895-b7cf-234f27905a07',
    'a223b6b3-616e-41b0-9cf5-455ce0f64145',
    '66d61b52-87f9-45a5-9ad8-478ebb660d6c', // PLANTILLA PAGO
    'a1a18e23-51c8-4841-8ddc-39e7d30361e9', // PLANTILLA EXPOJOVE
  ];


  const loadFormsData = async () => {
    setLoadingForms(true);
    setError('');

    const [{ data: formsData, error: formsError }, { data: groupsData, error: groupsError }] =
      await Promise.all([
        supabase
          .from('registration_forms')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('groups')
          .select('id, name')
          .order('name', { ascending: true }),
      ]);

    if (formsError) {
      console.error(formsError);
      setError('Error al cargar los formularios.');
      setLoadingForms(false);
      return;
    }

    if (groupsError) {
      console.error(groupsError);
      setError('Error al cargar los grupos.');
      setLoadingForms(false);
      return;
    }

    const formIds = (formsData ?? []).map((f) => f.id);

    let relationsMap = new Map<string, string[]>();

    if (formIds.length > 0) {
      const { data: relData, error: relError } = await supabase
        .from('registration_form_groups')
        .select('form_id, group_id')
        .in('form_id', formIds);

      if (relError) {
        console.error(relError);
        setError('Error al cargar las relaciones de formularios con grupos.');
        setLoadingForms(false);
        return;
      }

      for (const row of relData ?? []) {
        const current = relationsMap.get(row.form_id) ?? [];
        current.push(row.group_id);
        relationsMap.set(row.form_id, current);
      }
    }

    const normalizedForms: RegistrationForm[] = (formsData ?? []).map((f) => ({
      ...f,
      group_ids: relationsMap.get(f.id) ?? [],
    })) as RegistrationForm[];

    setForms(normalizedForms);
    setGroups((groupsData ?? []) as GroupOption[]);
    setLoadingForms(false);
  };

  const loadAccessData = async () => {
    setLoadingAccess(true);
    setError('');

    const [{ data: studentsData, error: studentsError }, { data: groupsData, error: groupsError }, { data: accessData, error: accessError }] =
      await Promise.all([
        supabase
          .from('students')
          .select('id, name, dni, gender, email, parent_email, school, group_id')
          .order('name', { ascending: true }),
        supabase
          .from('groups')
          .select('id, name'),
        supabase
          .from('student_public_access')
          .select('student_id, public_id'),
      ]);

    if (studentsError) {
      console.error(studentsError);
      setError('Error al cargar los catecúmenos.');
      setLoadingAccess(false);
      return;
    }

    if (groupsError) {
      console.error(groupsError);
      setError('Error al cargar los grupos de los catecúmenos.');
      setLoadingAccess(false);
      return;
    }

    if (accessError) {
      console.error(accessError);
      setError('Error al cargar los identificadores públicos.');
      setLoadingAccess(false);
      return;
    }

    const groupsMap = new Map((groupsData ?? []).map((g) => [g.id, g.name]));
    const accessMap = new Map((accessData ?? []).map((a) => [a.student_id, a.public_id]));

    const rows: StudentAccessRow[] = (studentsData ?? []).map((student) => ({
      id: student.id,
      name: student.name,
      email: student.email,
      parent_email: student.parent_email,
      school: student.school,
      group_id: student.group_id,
      group_name: groupsMap.get(student.group_id) ?? 'Sin grupo',
      public_id: accessMap.get(student.id) ?? null,
    }));

    setAccessRows(rows);
    setLoadingAccess(false);
  };

  useEffect(() => {
    if (user && isCoordinator) {
      loadFormsData();
      loadAccessData();
    }
  }, [user?.id, isCoordinator]);

  const parseGoogleFormRespondentUrl = (rawUrl: string) => {
    const trimmed = rawUrl.trim();

    if (!trimmed) {
      return {
        isValid: false,
        normalizedUrl: '',
        error: 'La URL de encuestado del formulario de Google es obligatoria.',
      };
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(trimmed);
    } catch {
      return {
        isValid: false,
        normalizedUrl: '',
        error: 'La URL de encuestado del formulario de Google no es válida.',
      };
    }

    if (parsedUrl.protocol !== 'https:') {
      return {
        isValid: false,
        normalizedUrl: '',
        error: 'La URL de encuestado debe usar https.',
      };
    }

    if (parsedUrl.hostname !== 'docs.google.com') {
      return {
        isValid: false,
        normalizedUrl: '',
        error: 'La URL de encuestado debe pertenecer a docs.google.com.',
      };
    }

    const isValidPath =
      /^\/forms\/d\/e\/[^/]+\/viewform\/?$/.test(parsedUrl.pathname) ||
      /^\/forms\/d\/[^/]+\/viewform\/?$/.test(parsedUrl.pathname);

    if (!isValidPath) {
      return {
        isValid: false,
        normalizedUrl: '',
        error:
          'La URL debe ser una URL válida de encuestado de Google Forms y terminar en /viewform.',
      };
    }

    if (parsedUrl.searchParams.has('usp') && parsedUrl.searchParams.get('usp') !== 'header') {
      parsedUrl.searchParams.set('usp', 'header');
    }

    return {
      isValid: true,
      normalizedUrl: parsedUrl.toString(),
      error: '',
    };
  };

  const parseGoogleFormEditUrl = (rawUrl: string) => {
    const trimmed = rawUrl.trim();

    if (!trimmed) {
      return {
        isValid: false,
        formId: '',
        error: 'La URL de edición del formulario de Google es obligatoria.',
      };
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(trimmed);
    } catch {
      return {
        isValid: false,
        formId: '',
        error: 'La URL de edición del formulario de Google no es válida.',
      };
    }

    // Validar protocolo
    if (parsedUrl.protocol !== 'https:') {
      return {
        isValid: false,
        formId: '',
        error: 'La URL debe usar https.',
      };
    }

    // Validar dominio
    if (parsedUrl.hostname !== 'docs.google.com') {
      return {
        isValid: false,
        formId: '',
        error: 'La URL de edición debe pertenecer a docs.google.com.',
      };
    }

    // Validar path
    const match = parsedUrl.pathname.match(/^\/forms\/d\/([^/]+)\/edit\/?$/);

    if (!match) {
      return {
        isValid: false,
        formId: '',
        error:
          'La URL debe ser una URL de edición válida de Google Forms y terminar en /edit.',
      };
    }

    return {
      isValid: true,
      formId: match[1],
      error: '',
    };
  };



  const openCreateForm = () => {
    setEditingForm({
      title: '',
      description: '',
      url: '',
      circular_url: '',
      authorization_url: '',
      active: true,
      access_type: 'restricted',
      open_date: '',
      close_date: '',
      group_ids: [],
      prefill_public_id_entry: '',
      prefill_name_entry: '',
      prefill_dni_entry: '',
      prefill_gender_entry: '',
      prefill_parent_email_entry: '',
      prefill_school_entry: '',
      prefill_birth_date_entry: '',
      prefill_group_entry: '',
      prefill_address_entry: '',
      prefill_postal_code_entry: '',
      prefill_course_entry: '',
      prefill_preconfirmation_first_course_option: '',
      prefill_preconfirmation_second_course_option: '',
      prefill_confirmation_first_course_option: '',
      prefill_confirmation_second_course_option: '',
      prefill_underage: '',
      prefill_underage_enabled: false,
      prefill_underage_reference_date: '',
      dni_verification_enabled: false,
      google_form_id: '',
      google_form_edit_url: '',
      google_form_watch_enabled: true,
      response_public_id_question_id: '',
      response_name_question_id: '',
      response_dni_question_id: '',
      response_gender_question_id: '',
      response_parent_email_question_id: '',
      response_school_question_id: '',
      response_birth_date_question_id: '',
      response_group_question_id: '',
      response_address_question_id: '',
      response_postal_code_question_id: '',
      form_type: 'registration',
      payment_activities: [],
      payment_activity_prices: {},
      payment_prefill_entries: {},
      ...defaultDiscountInputs,
      payment_previous_form_id: '',
      payment_previous_activities: [],
      payment_previous_activity_prices: {},
    });
    setFormModalError(null);
    setCopySourceSelectorOpen(false);
  };

  const openEditForm = async (form: RegistrationForm) => {
    setFormModalError(null);
    setCopySourceSelectorOpen(false);
    const { data: relData, error: relError } = await supabase
      .from('registration_form_groups')
      .select('group_id')
      .eq('form_id', form.id);

    if (relError) {
      console.error(relError);
      setError('Error al cargar los grupos del formulario.');
      return;
    }

    setEditingForm({
      id: form.id,
      title: form.title,
      description: form.description ?? '',
      url: form.url,
      circular_url: form.circular_url ?? '',
      authorization_url: form.authorization_url ?? '',
      active: form.active,
      access_type: form.access_type,
      open_date: toDatetimeLocalValue(form.open_date),
      close_date: toDatetimeLocalValue(form.close_date),
      group_ids: (relData ?? []).map((r) => r.group_id),
      prefill_public_id_entry: form.prefill_public_id_entry ?? '',
      prefill_name_entry: form.prefill_name_entry ?? '',
      prefill_dni_entry: form.prefill_dni_entry ?? '',
      prefill_gender_entry: form.prefill_gender_entry ?? '',
      prefill_parent_email_entry: form.prefill_parent_email_entry ?? '',
      prefill_school_entry: form.prefill_school_entry ?? '',
      prefill_birth_date_entry: form.prefill_birth_date_entry ?? '',
      prefill_group_entry: form.prefill_group_entry ?? '',
      prefill_address_entry: form.prefill_address_entry ?? '',
      prefill_postal_code_entry: form.prefill_postal_code_entry ?? '',
      prefill_course_entry: form.prefill_course_entry ?? '',
      prefill_preconfirmation_first_course_option:
        form.prefill_preconfirmation_first_course_option ?? '',
      prefill_preconfirmation_second_course_option:
        form.prefill_preconfirmation_second_course_option ?? '',
      prefill_confirmation_first_course_option:
        form.prefill_confirmation_first_course_option ?? '',
      prefill_confirmation_second_course_option:
        form.prefill_confirmation_second_course_option ?? '',
      prefill_underage: form.prefill_underage ?? '',
      prefill_underage_enabled: form.prefill_underage_enabled ?? false,
      prefill_underage_reference_date: form.prefill_underage_reference_date ?? '',
      dni_verification_enabled: form.dni_verification_enabled ?? false,
      google_form_id: form.google_form_id ?? '',
      google_form_edit_url: form.google_form_id
        ? `https://docs.google.com/forms/d/${form.google_form_id}/edit`
        : '',
      google_form_watch_enabled: form.google_form_watch_enabled ?? false,
      response_public_id_question_id: form.response_public_id_question_id ?? '',
      response_name_question_id: form.response_name_question_id ?? '',
      response_dni_question_id: form.response_dni_question_id ?? '',
      response_gender_question_id: form.response_gender_question_id ?? '',
      response_parent_email_question_id: form.response_parent_email_question_id ?? '',
      response_school_question_id: form.response_school_question_id ?? '',
      response_birth_date_question_id: form.response_birth_date_question_id ?? '',
      response_group_question_id: form.response_group_question_id ?? '',
      response_address_question_id: form.response_address_question_id ?? '',
      response_postal_code_question_id: form.response_postal_code_question_id ?? '',
      form_type: form.form_type ?? 'registration',
      payment_activities: form.payment_activities ?? [],
      payment_prefill_entries: parsePaymentPrefillEntries(form.payment_prefill_entries),
      payment_activity_prices: formatPricesForInput(form.payment_activity_prices),
      payment_sibling_discount_pair: formatDecimalForInput(form.payment_sibling_discount_pair),
      payment_sibling_discount_trio: formatDecimalForInput(form.payment_sibling_discount_trio),
      payment_sibling_discount_four_plus: formatDecimalForInput(
        form.payment_sibling_discount_four_plus
      ),
      payment_previous_form_id: form.payment_previous_form_id ?? '',
      payment_previous_activities: form.payment_previous_activities ?? [],
      payment_previous_activity_prices: formatPricesForInput(form.payment_previous_activity_prices),
    });
  };

  /** Formularios de pago que pueden ser el plazo anterior del que se edita. */
  const getPreviousInstallmentCandidates = (currentForm: EditingForm) =>
    forms.filter(
      (form) =>
        form.form_type === 'payment' &&
        !blockedFormIds.includes(form.id) &&
        form.id !== currentForm.id
    );

  /**
   * Al elegir el plazo anterior se copian sus actividades (y las de sus
   * plazos anteriores, si también era un segundo plazo) con sus precios y sus
   * descuentos, que tienen que ser los mismos para que la diferencia cuadre.
   * Se pueden retocar después.
   */
  const selectPreviousInstallment = (previousFormId: string) => {
    if (!editingForm) return;

    const source = forms.find((form) => form.id === previousFormId);

    if (!source) {
      setEditingForm({
        ...editingForm,
        payment_previous_form_id: '',
        payment_previous_activities: [],
        payment_previous_activity_prices: {},
      });
      return;
    }

    const sourcePrices = {
      ...(source.payment_previous_activity_prices ?? {}),
      ...(source.payment_activity_prices ?? {}),
    };
    const previousActivities = PAYMENT_ACTIVITIES.map((activity) => activity.key).filter(
      (key) =>
        ((source.payment_activities ?? []).includes(key) ||
          (source.payment_previous_activities ?? []).includes(key)) &&
        !editingForm.payment_activities.includes(key)
    );

    setEditingForm({
      ...editingForm,
      payment_previous_form_id: source.id,
      payment_previous_activities: previousActivities,
      payment_previous_activity_prices: formatPricesForInput(
        Object.fromEntries(previousActivities.map((key) => [key, sourcePrices[key]]))
      ),
      payment_sibling_discount_pair: formatDecimalForInput(source.payment_sibling_discount_pair),
      payment_sibling_discount_trio: formatDecimalForInput(source.payment_sibling_discount_trio),
      payment_sibling_discount_four_plus: formatDecimalForInput(
        source.payment_sibling_discount_four_plus
      ),
    });
  };

  const syncGoogleFormWatch = async (registrationFormId: string) => {
    setSyncingWatch(true);

    try {
      const { data, error } = await supabase.functions.invoke('google-forms-watch-sync', {
        body: {
          registration_form_id: registrationFormId,
        },
      });

      if (error) {
        console.error(error);
        throw new Error('No se pudo sincronizar el watch del formulario.');
      }

      if (data?.ok === false) {
        console.error(data);
        throw new Error(
          typeof data?.error === 'string'
            ? data.error
            : 'La sincronización del watch devolvió un error.'
        );
      }
    } finally {
      setSyncingWatch(false);
    }
  };

  const getCompatibleFormsForCopy = (currentForm: EditingForm) => {
    return forms.filter((form) => {
      // Verificar si el formulario está en la lista de formularios bloqueados
      if (!blockedFormIds.includes(form.id)) return false;

      // Solo plantillas del mismo tipo de formulario (inscripción o pago)
      if ((form.form_type ?? 'registration') !== currentForm.form_type) return false;

      // En los de inscripción, además, del mismo tipo de acceso. Las preguntas
      // de los de pago son las mismas sean públicos o privados.
      if (currentForm.form_type === 'registration' && form.access_type !== currentForm.access_type) {
        return false;
      }

      // Asegurarse de que no se copie el formulario actual
      if (currentForm.id && form.id === currentForm.id) return false;

      if (currentForm.google_form_watch_enabled && !form.google_form_watch_enabled) {
        return false;
      }

      return true;
    });
  };

  const copyIdentifiersFromForm = (sourceForm: RegistrationForm) => {
    if (!editingForm) return;

    const nextForm: EditingForm = {
      ...editingForm,
    };

    if (editingForm.form_type === 'payment') {
      nextForm.payment_prefill_entries = parsePaymentPrefillEntries(sourceForm.payment_prefill_entries);

      setEditingForm(nextForm);
      setCopySourceSelectorOpen(false);
      setFormModalError(null);
      return;
    }

    if (editingForm.access_type === 'public') {
      nextForm.prefill_parent_email_entry = sourceForm.prefill_parent_email_entry ?? '';

      if (editingForm.dni_verification_enabled) {
        nextForm.prefill_dni_entry = sourceForm.prefill_dni_entry ?? '';
        nextForm.prefill_name_entry = sourceForm.prefill_name_entry ?? '';
        nextForm.prefill_address_entry = sourceForm.prefill_address_entry ?? '';
        nextForm.prefill_postal_code_entry = sourceForm.prefill_postal_code_entry ?? '';
        nextForm.prefill_gender_entry = sourceForm.prefill_gender_entry ?? '';
        nextForm.prefill_birth_date_entry = sourceForm.prefill_birth_date_entry ?? '';
        nextForm.prefill_course_entry = sourceForm.prefill_course_entry ?? '';
        nextForm.prefill_preconfirmation_first_course_option =
          sourceForm.prefill_preconfirmation_first_course_option ?? '';
        nextForm.prefill_preconfirmation_second_course_option =
          sourceForm.prefill_preconfirmation_second_course_option ?? '';
        nextForm.prefill_confirmation_first_course_option =
          sourceForm.prefill_confirmation_first_course_option ?? '';
        nextForm.prefill_confirmation_second_course_option =
          sourceForm.prefill_confirmation_second_course_option ?? '';
        nextForm.prefill_underage = sourceForm.prefill_underage ?? '';
        nextForm.prefill_underage_enabled = sourceForm.prefill_underage_enabled ?? false;
        nextForm.prefill_underage_reference_date = sourceForm.prefill_underage_reference_date ?? '';
      }

      if (editingForm.google_form_watch_enabled) {
        nextForm.response_parent_email_question_id =
          sourceForm.response_parent_email_question_id ?? '';

        if (editingForm.dni_verification_enabled) {
          nextForm.response_address_question_id = sourceForm.response_address_question_id ?? '';
          nextForm.response_postal_code_question_id =
            sourceForm.response_postal_code_question_id ?? '';
        }
      }
    }

    if (editingForm.access_type === 'restricted') {
      nextForm.prefill_public_id_entry = sourceForm.prefill_public_id_entry ?? '';
      nextForm.prefill_name_entry = sourceForm.prefill_name_entry ?? '';
      nextForm.prefill_dni_entry = sourceForm.prefill_dni_entry ?? '';
      nextForm.prefill_gender_entry = sourceForm.prefill_gender_entry ?? '';
      nextForm.prefill_parent_email_entry = sourceForm.prefill_parent_email_entry ?? '';
      nextForm.prefill_school_entry = sourceForm.prefill_school_entry ?? '';
      nextForm.prefill_birth_date_entry = sourceForm.prefill_birth_date_entry ?? '';
      nextForm.prefill_group_entry = sourceForm.prefill_group_entry ?? '';

      if (editingForm.google_form_watch_enabled) {
        nextForm.response_public_id_question_id =
          sourceForm.response_public_id_question_id ?? '';
        nextForm.response_name_question_id =
          sourceForm.response_name_question_id ?? '';
        nextForm.response_dni_question_id =
          sourceForm.response_dni_question_id ?? '';
        nextForm.response_gender_question_id =
          sourceForm.response_gender_question_id ?? '';
        nextForm.response_parent_email_question_id =
          sourceForm.response_parent_email_question_id ?? '';
        nextForm.response_school_question_id =
          sourceForm.response_school_question_id ?? '';
        nextForm.response_birth_date_question_id =
          sourceForm.response_birth_date_question_id ?? '';
        nextForm.response_group_question_id =
          sourceForm.response_group_question_id ?? '';
      }
    }

    setEditingForm(nextForm);
    setCopySourceSelectorOpen(false);
    setFormModalError(null);
  };

  const saveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormModalError(null);

    if (!editingForm) return;

    setError('');

    if (!editingForm.title.trim() || !editingForm.url.trim()) {
      setFormModalError('El título y la URL son obligatorios.');
      return;
    }

    const parsedRespondentUrl = parseGoogleFormRespondentUrl(editingForm.url);

    if (!parsedRespondentUrl.isValid) {
      setFormModalError(parsedRespondentUrl.error);
      return;
    }
    const parsedEditUrl = editingForm.google_form_watch_enabled
      ? parseGoogleFormEditUrl(editingForm.google_form_edit_url)
      : null;

    if (editingForm.google_form_watch_enabled && (!parsedEditUrl || !parsedEditUrl.isValid)) {
      setFormModalError(
        parsedEditUrl?.error ||
        'La URL de edición del formulario de Google no es válida.'
      );
      return;
    }

    if (
      editingForm.open_date &&
      editingForm.close_date &&
      new Date(editingForm.close_date).getTime() <= new Date(editingForm.open_date).getTime()
    ) {
      setFormModalError('La fecha de cierre debe ser posterior a la fecha de apertura.');
      return;
    }

    const isPaymentForm = editingForm.form_type === 'payment';

    // Precios y descuentos de los formularios de pago, ya convertidos a número.
    const paymentActivityPrices: Partial<Record<PaymentActivityKey, number>> = {};
    const paymentDiscounts = {
      payment_sibling_discount_pair: null as number | null,
      payment_sibling_discount_trio: null as number | null,
      payment_sibling_discount_four_plus: null as number | null,
    };
    const paymentPreviousActivityPrices: Partial<Record<PaymentActivityKey, number>> = {};

    if (isPaymentForm) {
      if (editingForm.payment_activities.length === 0) {
        setFormModalError('Marca al menos una actividad que se pague con este formulario.');
        return;
      }

      // Los dos identificadores de cada actividad marcada son obligatorios; los
      // de las demás son opcionales (sirven para marcar 0 en su fila).
      for (const activity of PAYMENT_ACTIVITIES) {
        const activityEntries = editingForm.payment_prefill_entries[activity.key];
        const required = editingForm.payment_activities.includes(activity.key);

        for (const [value, question] of [
          [activityEntries?.names ?? '', 'nombres'],
          [activityEntries?.grid ?? '', 'fila de la cuadrícula'],
        ] as const) {
          if (required && !value.trim()) {
            setFormModalError(
              `El identificador de Google Forms de "${activity.label}" (${question}) es obligatorio porque la actividad está marcada.`
            );
            return;
          }

          if (!isValidGoogleEntryKey(value)) {
            setFormModalError(
              `El identificador de Google Forms de "${activity.label}" (${question}) no es válido. Debe tener formato entry.123456789.`
            );
            return;
          }
        }
      }

      for (const activity of PAYMENT_ACTIVITIES) {
        if (!editingForm.payment_activities.includes(activity.key)) continue;

        const price = parseDecimalInput(editingForm.payment_activity_prices[activity.key] ?? '');

        if (price === null) continue;

        if (Number.isNaN(price)) {
          setFormModalError(
            `El precio de "${activity.label}" no es válido. Escribe un importe como 120 o 120,50.`
          );
          return;
        }

        paymentActivityPrices[activity.key] = price;
      }

      for (const { field, label } of PAYMENT_DISCOUNT_FIELDS) {
        const discount = parseDecimalInput(editingForm[field]);

        if (discount !== null && (Number.isNaN(discount) || discount > 100)) {
          setFormModalError(
            `El descuento para ${label} no es válido. Debe ser un porcentaje entre 0 y 100.`
          );
          return;
        }

        paymentDiscounts[field] = discount;
      }

      // Segundo plazo: las actividades ya pagadas necesitan su precio para
      // poder calcular la diferencia.
      if (editingForm.payment_previous_form_id) {
        if (editingForm.payment_previous_activities.length === 0) {
          setFormModalError(
            'Marca al menos una actividad ya pagada en el plazo anterior, o indica que no es un segundo plazo.'
          );
          return;
        }

        for (const activity of PAYMENT_ACTIVITIES) {
          if (!editingForm.payment_previous_activities.includes(activity.key)) continue;

          if (editingForm.payment_activities.includes(activity.key)) {
            setFormModalError(
              `"${activity.label}" no puede estar a la vez entre las que se pagan ahora y las ya pagadas en el plazo anterior.`
            );
            return;
          }

          const price = parseDecimalInput(
            editingForm.payment_previous_activity_prices[activity.key] ?? ''
          );

          if (price === null || Number.isNaN(price)) {
            setFormModalError(
              `Indica el precio de "${activity.label}" en el plazo anterior (un importe como 85 o 85,50).`
            );
            return;
          }

          paymentPreviousActivityPrices[activity.key] = price;
        }
      }
    }

    if (!isPaymentForm && editingForm.access_type === 'restricted') {
      const requiredRestrictedFields: Array<{ label: string; value: string }> = [
        { label: 'IDENTIFICADOR', value: editingForm.prefill_public_id_entry },
        { label: 'NOMBRE COMPLETO', value: editingForm.prefill_name_entry },
        { label: 'DNI', value: editingForm.prefill_dni_entry },
        { label: 'GÉNERO', value: editingForm.prefill_gender_entry },
        { label: 'EMAIL DE CONTACTO', value: editingForm.prefill_parent_email_entry },
        { label: 'COLEGIO', value: editingForm.prefill_school_entry },
        { label: 'FECHA DE NACIMIENTO', value: editingForm.prefill_birth_date_entry },
        { label: 'GRUPO', value: editingForm.prefill_group_entry },
      ];

      const missingField = requiredRestrictedFields.find((field) => !field.value.trim());
      if (missingField) {
        setFormModalError(`El identificador de Google Forms para "${missingField.label}" es obligatorio.`);
        return;
      }

      const invalidField = requiredRestrictedFields.find((field) => !isValidGoogleEntryKey(field.value));
      if (invalidField) {
        setFormModalError(`El identificador de Google Forms para "${invalidField.label}" no es válido. Debe tener formato entry.123456789.`);
        return;
      }

      if (editingForm.google_form_watch_enabled) {
        const requiredRestrictedResponseFields: Array<{ label: string; value: string }> = [
          { label: 'IDENTIFICADOR', value: editingForm.response_public_id_question_id },
          { label: 'NOMBRE COMPLETO', value: editingForm.response_name_question_id },
          { label: 'DNI', value: editingForm.response_dni_question_id },
          { label: 'GÉNERO', value: editingForm.response_gender_question_id },
          { label: 'EMAIL DE CONTACTO', value: editingForm.response_parent_email_question_id },
          { label: 'COLEGIO', value: editingForm.response_school_question_id },
          { label: 'FECHA DE NACIMIENTO', value: editingForm.response_birth_date_question_id },
          { label: 'GRUPO', value: editingForm.response_group_question_id },
        ];

        const missingRestrictedResponseField = requiredRestrictedResponseFields.find(
          (field) => !field.value.trim()
        );

        if (missingRestrictedResponseField) {
          setFormModalError(
            `El identificador de respuesta de Google Forms para "${missingRestrictedResponseField.label}" es obligatorio si se activa el seguimiento.`
          );
          return;
        }
      }
    }

    if (!isPaymentForm && editingForm.access_type === 'public') {
      if (!editingForm.prefill_parent_email_entry.trim()) {
        setFormModalError('El identificador de Google Forms para "EMAIL DE CONTACTO" es obligatorio.');
        return;
      }
      if (editingForm.google_form_watch_enabled && !editingForm.response_parent_email_question_id.trim()) {
        setFormModalError('El identificador de respuesta de Google Forms para "EMAIL DE CONTACTO" es obligatorio si se activa el seguimiento.');
        return;
      }

      if (!isValidGoogleEntryKey(editingForm.prefill_parent_email_entry)) {
        setFormModalError('El identificador de Google Forms para "EMAIL DE CONTACTO" no es válido. Debe tener formato entry.123456789.');
        return;
      }

      if (editingForm.dni_verification_enabled) {
        const requiredDniFields: Array<{ label: string; value: string }> = [
          { label: 'DNI', value: editingForm.prefill_dni_entry },
          { label: 'NOMBRE COMPLETO', value: editingForm.prefill_name_entry },
        ];

        const missingDniField = requiredDniFields.find((field) => !field.value.trim());
        if (missingDniField) {
          setFormModalError(
            `El identificador de Google Forms para "${missingDniField.label}" es obligatorio si activas la verificación de DNI.`
          );
          return;
        }

        const invalidDniField = requiredDniFields.find(
          (field) => !isValidGoogleEntryKey(field.value)
        );

        if (invalidDniField) {
          setFormModalError(
            `El identificador de Google Forms para "${invalidDniField.label}" no es válido. Debe tener formato entry.123456789.`
          );
          return;
        }

        // La dirección, el código postal, el género y la fecha de nacimiento
        // son opcionales (no todos los formularios tienen esas preguntas),
        // pero si se rellenan deben tener formato válido.
        const optionalDniFields: Array<{ label: string; value: string }> = [
          { label: 'DIRECCIÓN DE LA RESIDENCIA HABITUAL', value: editingForm.prefill_address_entry },
          { label: 'CÓDIGO POSTAL', value: editingForm.prefill_postal_code_entry },
          { label: 'GÉNERO', value: editingForm.prefill_gender_entry },
          { label: 'FECHA DE NACIMIENTO', value: editingForm.prefill_birth_date_entry },
          { label: 'CURSO AL QUE ENTRA', value: editingForm.prefill_course_entry },
        ];

        const invalidOptionalField = optionalDniFields.find(
          (field) => field.value.trim() && !isValidGoogleEntryKey(field.value)
        );

        if (invalidOptionalField) {
          setFormModalError(
            `El identificador de Google Forms para "${invalidOptionalField.label}" no es válido. Debe tener formato entry.123456789.`
          );
          return;
        }

        // El identificador de "CURSO AL QUE ENTRA" no sirve de nada sin las
        // cuatro plantillas de opción (es lo que permite marcar una), así
        // que si se rellena uno de los cinco campos, se exigen los cinco.
        const cursoFields = [
          editingForm.prefill_course_entry,
          editingForm.prefill_preconfirmation_first_course_option,
          editingForm.prefill_preconfirmation_second_course_option,
          editingForm.prefill_confirmation_first_course_option,
          editingForm.prefill_confirmation_second_course_option,
        ];

        if (cursoFields.some((v) => v.trim()) && cursoFields.some((v) => !v.trim())) {
          setFormModalError(
            'Para prerrellenar "CURSO AL QUE ENTRA" hacen falta los cinco campos: el identificador y las cuatro plantillas de opción.'
          );
          return;
        }

        // El año de nacimiento admitido en cada opción cambia cada curso
        // escolar: sin el marcador {ANIO} la plantilla se mandaría tal cual,
        // con el texto de un año concreto que dejaría de ser válido.
        const cursoTemplateFields: Array<{ label: string; value: string }> = [
          {
            label: 'PRECONFIRMACIÓN PRIMER CURSO',
            value: editingForm.prefill_preconfirmation_first_course_option,
          },
          {
            label: 'PRECONFIRMACIÓN SEGUNDO CURSO',
            value: editingForm.prefill_preconfirmation_second_course_option,
          },
          {
            label: 'CONFIRMACIÓN PRIMER CURSO',
            value: editingForm.prefill_confirmation_first_course_option,
          },
          {
            label: 'CONFIRMACIÓN SEGUNDO CURSO',
            value: editingForm.prefill_confirmation_second_course_option,
          },
        ];

        const templateWithoutPlaceholder = cursoTemplateFields.find(
          (field) => field.value.trim() && !field.value.includes('{ANIO}')
        );

        if (templateWithoutPlaceholder) {
          setFormModalError(
            `El texto de la opción "${templateWithoutPlaceholder.label}" tiene que incluir el marcador {ANIO} en el punto donde va el año de nacimiento.`
          );
          return;
        }

        if (editingForm.prefill_underage_enabled) {
          if (
            !editingForm.prefill_underage.trim() ||
            !editingForm.prefill_underage_reference_date.trim()
          ) {
            setFormModalError(
              'El identificador de Google Forms y el primer día del fin de semana son obligatorios si activas "Monitores menores".'
            );
            return;
          }

          if (!isValidGoogleEntryKey(editingForm.prefill_underage)) {
            setFormModalError(
              'El identificador de Google Forms para "¿ES MENOR DE EDAD?" no es válido. Debe tener formato entry.123456789.'
            );
            return;
          }
        }
      }
    }

    setSaving(true);

    const payload = {
      title: editingForm.title.trim(),
      description: editingForm.description.trim() || null,
      url: parsedRespondentUrl.normalizedUrl,
      circular_url: editingForm.circular_url.trim() || null,
      authorization_url: editingForm.authorization_url.trim() || null,
      active: editingForm.active,
      access_type: editingForm.access_type,
      open_date: fromDatetimeLocalValue(editingForm.open_date),
      close_date: fromDatetimeLocalValue(editingForm.close_date),
      prefill_public_id_entry:
        editingForm.access_type === 'restricted' && editingForm.prefill_public_id_entry.trim()
          ? editingForm.prefill_public_id_entry.trim()
          : null,
      prefill_name_entry:
        (editingForm.access_type === 'restricted' ||
          (editingForm.access_type === 'public' && editingForm.dni_verification_enabled)) &&
          editingForm.prefill_name_entry.trim()
          ? editingForm.prefill_name_entry.trim()
          : null,
      prefill_dni_entry:
        (editingForm.access_type === 'restricted' ||
          (editingForm.access_type === 'public' && editingForm.dni_verification_enabled)) &&
          editingForm.prefill_dni_entry.trim()
          ? editingForm.prefill_dni_entry.trim()
          : null,
      prefill_address_entry:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.prefill_address_entry.trim()
          ? editingForm.prefill_address_entry.trim()
          : null,
      prefill_postal_code_entry:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.prefill_postal_code_entry.trim()
          ? editingForm.prefill_postal_code_entry.trim()
          : null,
      prefill_course_entry:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.prefill_course_entry.trim()
          ? editingForm.prefill_course_entry.trim()
          : null,
      prefill_preconfirmation_first_course_option:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.prefill_preconfirmation_first_course_option.trim()
          ? editingForm.prefill_preconfirmation_first_course_option.trim()
          : null,
      prefill_preconfirmation_second_course_option:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.prefill_preconfirmation_second_course_option.trim()
          ? editingForm.prefill_preconfirmation_second_course_option.trim()
          : null,
      prefill_confirmation_first_course_option:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.prefill_confirmation_first_course_option.trim()
          ? editingForm.prefill_confirmation_first_course_option.trim()
          : null,
      prefill_confirmation_second_course_option:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.prefill_confirmation_second_course_option.trim()
          ? editingForm.prefill_confirmation_second_course_option.trim()
          : null,
      prefill_underage:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.prefill_underage_enabled &&
          editingForm.prefill_underage.trim()
          ? editingForm.prefill_underage.trim()
          : null,
      prefill_underage_enabled:
        editingForm.access_type === 'public' &&
        editingForm.dni_verification_enabled &&
        editingForm.prefill_underage_enabled,
      prefill_underage_reference_date:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.prefill_underage_enabled &&
          editingForm.prefill_underage_reference_date.trim()
          ? editingForm.prefill_underage_reference_date.trim()
          : null,
      dni_verification_enabled:
        editingForm.access_type === 'public' && editingForm.dni_verification_enabled,
      prefill_gender_entry:
        (editingForm.access_type === 'restricted' ||
          (editingForm.access_type === 'public' && editingForm.dni_verification_enabled)) &&
          editingForm.prefill_gender_entry.trim()
          ? editingForm.prefill_gender_entry.trim()
          : null,
      prefill_parent_email_entry:
        editingForm.prefill_parent_email_entry.trim()
          ? editingForm.prefill_parent_email_entry.trim()
          : null,
      prefill_school_entry:
        editingForm.access_type === 'restricted' && editingForm.prefill_school_entry.trim()
          ? editingForm.prefill_school_entry.trim()
          : null,
      prefill_birth_date_entry:
        (editingForm.access_type === 'restricted' ||
          (editingForm.access_type === 'public' && editingForm.dni_verification_enabled)) &&
          editingForm.prefill_birth_date_entry.trim()
          ? editingForm.prefill_birth_date_entry.trim()
          : null,
      prefill_group_entry:
        editingForm.access_type === 'restricted' && editingForm.prefill_group_entry.trim()
          ? editingForm.prefill_group_entry.trim()
          : null,
      google_form_id:
        editingForm.google_form_watch_enabled && parsedEditUrl?.isValid
          ? parsedEditUrl.formId
          : null,
      google_form_watch_enabled: editingForm.google_form_watch_enabled,

      response_public_id_question_id:
        editingForm.access_type === 'restricted' && editingForm.response_public_id_question_id.trim()
          ? editingForm.response_public_id_question_id.trim()
          : null,

      response_name_question_id:
        editingForm.access_type === 'restricted' && editingForm.response_name_question_id.trim()
          ? editingForm.response_name_question_id.trim()
          : null,

      response_dni_question_id:
        editingForm.access_type === 'restricted' && editingForm.response_dni_question_id.trim()
          ? editingForm.response_dni_question_id.trim()
          : null,

      response_gender_question_id:
        editingForm.access_type === 'restricted' && editingForm.response_gender_question_id.trim()
          ? editingForm.response_gender_question_id.trim()
          : null,

      response_parent_email_question_id:
        editingForm.response_parent_email_question_id.trim()
          ? editingForm.response_parent_email_question_id.trim()
          : null,

      response_school_question_id:
        editingForm.access_type === 'restricted' && editingForm.response_school_question_id.trim()
          ? editingForm.response_school_question_id.trim()
          : null,

      response_birth_date_question_id:
        editingForm.access_type === 'restricted' && editingForm.response_birth_date_question_id.trim()
          ? editingForm.response_birth_date_question_id.trim()
          : null,

      response_group_question_id:
        editingForm.access_type === 'restricted' && editingForm.response_group_question_id.trim()
          ? editingForm.response_group_question_id.trim()
          : null,

      response_address_question_id:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.google_form_watch_enabled &&
          editingForm.response_address_question_id.trim()
          ? editingForm.response_address_question_id.trim()
          : null,

      response_postal_code_question_id:
        editingForm.access_type === 'public' &&
          editingForm.dni_verification_enabled &&
          editingForm.google_form_watch_enabled &&
          editingForm.response_postal_code_question_id.trim()
          ? editingForm.response_postal_code_question_id.trim()
          : null,

      form_type: editingForm.form_type,
      payment_activities: isPaymentForm
        ? PAYMENT_ACTIVITIES.map((activity) => activity.key).filter((key) =>
          editingForm.payment_activities.includes(key)
        )
        : [],
      payment_activity_prices: paymentActivityPrices,
      payment_prefill_entries: isPaymentForm
        ? Object.fromEntries(
          PAYMENT_ACTIVITIES.flatMap((activity) => {
            const names = editingForm.payment_prefill_entries[activity.key]?.names.trim() ?? '';
            const grid = editingForm.payment_prefill_entries[activity.key]?.grid.trim() ?? '';
            return names || grid ? [[activity.key, { names, grid }]] : [];
          })
        )
        : {},
      ...paymentDiscounts,
      payment_previous_form_id:
        isPaymentForm && editingForm.payment_previous_form_id
          ? editingForm.payment_previous_form_id
          : null,
      payment_previous_activities:
        isPaymentForm && editingForm.payment_previous_form_id
          ? PAYMENT_ACTIVITIES.map((activity) => activity.key).filter((key) =>
            editingForm.payment_previous_activities.includes(key)
          )
          : [],
      payment_previous_activity_prices:
        isPaymentForm && editingForm.payment_previous_form_id ? paymentPreviousActivityPrices : {},
    };

    // Los formularios de pago no usan los campos de prerrelleno de
    // inscripción (sus preguntas son fijas), ni seguimiento, ni DNI.
    if (isPaymentForm) {
      for (const key of Object.keys(payload) as Array<keyof typeof payload>) {
        if (key.startsWith('prefill_') || key.startsWith('response_')) {
          (payload as Record<string, unknown>)[key] = null;
        }
      }

      Object.assign(payload, {
        prefill_underage_enabled: false,
        dni_verification_enabled: false,
        google_form_id: null,
        google_form_watch_enabled: false,
      });
    }

    let formId = editingForm.id;

    if (editingForm.id) {
      const { error: updateError } = await supabase
        .from('registration_forms')
        .update(payload)
        .eq('id', editingForm.id);

      if (updateError) {
        console.error(updateError);
        setFormModalError('Error al actualizar el formulario.');
        setSaving(false);
        return;
      }
    } else {
      const { data: inserted, error: insertError } = await supabase
        .from('registration_forms')
        .insert(payload)
        .select('id')
        .single();

      if (insertError || !inserted) {
        console.error(insertError);
        setFormModalError('Error al crear el formulario.');
        setSaving(false);
        return;
      }

      formId = inserted.id;
    }

    const { error: deleteRelationsError } = await supabase
      .from('registration_form_groups')
      .delete()
      .eq('form_id', formId!);

    if (deleteRelationsError) {
      console.error(deleteRelationsError);
      setFormModalError('Error al actualizar los grupos del formulario.');
      setSaving(false);
      return;
    }

    if (editingForm.access_type === 'restricted' && editingForm.group_ids.length > 0) {
      const relationRows = editingForm.group_ids.map((groupId) => ({
        form_id: formId!,
        group_id: groupId,
      }));

      const { error: insertRelationsError } = await supabase
        .from('registration_form_groups')
        .insert(relationRows);

      if (insertRelationsError) {
        console.error(insertRelationsError);
        setFormModalError('Error al guardar los grupos del formulario.');
        setSaving(false);
        return;
      }
    }
    if (
      editingForm.google_form_watch_enabled &&
      parsedEditUrl?.isValid &&
      formId
    ) {
      try {
        setSaving(false);
        await syncGoogleFormWatch(formId);
      } catch (err) {
        console.error(err);
        setFormModalError(
          err instanceof Error
            ? err.message
            : 'El formulario se ha guardado, pero no se ha podido sincronizar el watch de Google Forms.'
        );
        setSaving(false);
        return;
      }
    }

    setEditingForm(null);
    setSaving(false);
    loadFormsData();
  };

  const deleteForm = async (id: string) => {
    if (!confirm('¿Estás seguro de que quieres eliminar este formulario?')) return;

    const { error } = await supabase
      .from('registration_forms')
      .delete()
      .eq('id', id);

    if (error) {
      console.error(error);
      setError('Error al eliminar el formulario.');
      return;
    }

    loadFormsData();
  };

  const toggleFormActive = async (form: RegistrationForm) => {
    const { error } = await supabase
      .from('registration_forms')
      .update({ active: !form.active })
      .eq('id', form.id);

    if (error) {
      console.error(error);
      setError('Error al cambiar el estado del formulario.');
      return;
    }

    loadFormsData();
  };

  const regeneratePublicId = async (studentId: string) => {
    const confirmed = confirm('¿Seguro que quieres regenerar el identificador público de este catecúmeno? El código anterior dejará de servir.');
    if (!confirmed) return;

    setRegeneratingStudentId(studentId);
    setError('');

    const { error } = await supabase.rpc('regenerate_student_public_id', {
      p_student_id: studentId,
    });

    if (error) {
      console.error(error);
      setError('Error al regenerar el identificador público.');
      setRegeneratingStudentId(null);
      return;
    }

    await loadAccessData();
    setRegeneratingStudentId(null);
  };

  // Resumen mostrado en la confirmación previa al envío masivo de identificadores.
  // La edge function recalcula estos mismos criterios en el servidor.
  const remindersSummary = useMemo(() => {
    const emails = new Set<string>();
    const skipped: { id: string; name: string; group_name: string; reason: string }[] = [];
    let includedStudents = 0;

    for (const row of accessRows) {
      const email = (row.parent_email ?? '').trim().toLowerCase();
      const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

      if (!row.public_id || !isValidEmail) {
        const reasons: string[] = [];
        if (!row.public_id) reasons.push('sin identificador');
        if (!isValidEmail) reasons.push(email ? 'email no válido' : 'sin email');

        skipped.push({
          id: row.id,
          name: row.name,
          group_name: row.group_name,
          reason: reasons.join(' y '),
        });
        continue;
      }

      emails.add(email);
      includedStudents++;
    }

    return {
      recipients: emails.size,
      includedStudents,
      skipped,
    };
  }, [accessRows]);

  const sendPublicIdReminders = async () => {
    setSendingReminders(true);
    setRetryingReminders(false);
    setRemindersError('');
    setRemindersResult(null);

    // Envía a `emails` (o a todos si se omite), paginando con next_offset
    // hasta que la función confirma que no queda nada pendiente.
    const runReminderPass = async (emails?: string[]) => {
      let offset = 0;
      let sent = 0;
      let failed = 0;
      let skippedStudents = 0;
      const failedEmails: string[] = [];

      while (true) {
        const { data, error } = await supabase.functions.invoke('send-public-id-reminders', {
          body: emails ? { offset, emails } : { offset },
        });

        if (error) {
          console.error(error);
          throw new Error('No se pudo completar el envío de identificadores.');
        }

        if (!data?.ok) {
          console.error(data);
          throw new Error(
            data?.error === 'forbidden'
              ? 'No tienes permisos para enviar los identificadores.'
              : 'No se pudo completar el envío de identificadores.'
          );
        }

        sent += data.sent ?? 0;
        failed += data.failed ?? 0;
        skippedStudents = (data.skipped_no_public_id ?? 0) + (data.skipped_invalid_email ?? 0);
        if (Array.isArray(data.failed_emails)) failedEmails.push(...data.failed_emails);

        const nextOffset = data.next_offset;

        if (typeof nextOffset !== 'number' || nextOffset <= offset) break;

        offset = nextOffset;
      }

      return { sent, failed, skippedStudents, failedEmails };
    };

    try {
      const first = await runReminderPass();

      let sent = first.sent;
      let failed = first.failed;
      let retried = 0;

      // Si algún correo falla (p. ej. un fallo de red puntual), se reintenta
      // automáticamente una vez más solo para esos destinatarios: no hace
      // falta revisar logs ni relanzar nada a mano.
      if (first.failedEmails.length > 0) {
        setRetryingReminders(true);
        const retry = await runReminderPass(first.failedEmails);
        sent += retry.sent;
        failed = retry.failed;
        retried = retry.sent;
      }

      setRemindersResult({ sent, failed, skippedStudents: first.skippedStudents, retried });
      setRemindersModalOpen(false);
    } catch (err) {
      console.error(err);
      setRemindersError(
        err instanceof Error ? err.message : 'No se pudo completar el envío de identificadores.'
      );
    } finally {
      setSendingReminders(false);
      setRetryingReminders(false);
    }
  };

  const copyToClipboard = async (text: string, rowId: string) => {
    try {
      await navigator.clipboard.writeText(text);

      setCopiedId(rowId);

      setTimeout(() => {
        setCopiedId((current) => (current === rowId ? null : current));
      }, 2000);
    } catch (err) {
      console.error('No se pudo copiar al portapapeles:', err);
      setError('No se pudo copiar el identificador.');
    }
  };

  const filteredAccessRows = accessRows.filter((row) => {
    const matchesGroup =
      selectedAccessGroupId === 'all' || row.group_id === selectedAccessGroupId;

    if (!matchesGroup) return false;

    const term = normalizeSearchText(accessSearch);
    if (!term) return true;

    return (
      normalizeSearchText(row.name).includes(term) ||
      normalizeSearchText(row.email).includes(term) ||
      normalizeSearchText(row.parent_email).includes(term) ||
      normalizeSearchText(row.school).includes(term) ||
      normalizeSearchText(row.public_id).includes(term)
    );
  });

  const googleFormEditUrlValidation =
    editingForm && editingForm.google_form_watch_enabled
      ? parseGoogleFormEditUrl(editingForm.google_form_edit_url)
      : null;

  const googleFormRespondentUrlValidation = editingForm
    ? parseGoogleFormRespondentUrl(editingForm.url)
    : null;

  const isSaveDisabled = !!editingForm && (
    !editingForm.title.trim() ||
    !editingForm.url.trim() ||
    !googleFormRespondentUrlValidation ||
    !googleFormRespondentUrlValidation.isValid ||
    (
      editingForm.google_form_watch_enabled &&
      (!editingForm.google_form_edit_url.trim() ||
        !googleFormEditUrlValidation ||
        !googleFormEditUrlValidation.isValid)
    ) ||
    (
      editingForm.form_type === 'payment'
        ? editingForm.payment_activities.length === 0 ||
        editingForm.payment_activities.some(
          (key) =>
            !editingForm.payment_prefill_entries[key]?.names.trim() ||
            !editingForm.payment_prefill_entries[key]?.grid.trim()
        )
        : (
          (
            editingForm.access_type === 'public' &&
            !editingForm.prefill_parent_email_entry.trim()
          ) ||
          (
            editingForm.access_type === 'public' && editingForm.google_form_watch_enabled &&
            !editingForm.response_parent_email_question_id.trim()
          ) ||
          (
            editingForm.access_type === 'public' && editingForm.dni_verification_enabled &&
            (
              !editingForm.prefill_dni_entry.trim() ||
              !editingForm.prefill_name_entry.trim()
            )
          ) ||
          (
            editingForm.access_type === 'public' && editingForm.dni_verification_enabled &&
            editingForm.prefill_underage_enabled &&
            (
              !editingForm.prefill_underage.trim() ||
              !editingForm.prefill_underage_reference_date.trim()
            )
          ) ||

          (
            editingForm.access_type === 'restricted' &&
            (
              !editingForm.prefill_public_id_entry.trim() ||
              !editingForm.prefill_name_entry.trim() ||
              !editingForm.prefill_dni_entry.trim() ||
              !editingForm.prefill_gender_entry.trim() ||
              !editingForm.prefill_parent_email_entry.trim() ||
              !editingForm.prefill_school_entry.trim() ||
              !editingForm.prefill_birth_date_entry.trim() ||
              !editingForm.prefill_group_entry.trim()
            )
          ) ||
          (
            editingForm.access_type === 'restricted' && editingForm.google_form_watch_enabled &&
            (
              !editingForm.response_public_id_question_id.trim() ||
              !editingForm.response_name_question_id.trim() ||
              !editingForm.response_dni_question_id.trim() ||
              !editingForm.response_gender_question_id.trim() ||
              !editingForm.response_parent_email_question_id.trim() ||
              !editingForm.response_school_question_id.trim() ||
              !editingForm.response_birth_date_question_id.trim() ||
              !editingForm.response_group_question_id.trim()
            )
          )
        )
    )
  );

  if (authLoading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-6">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 font-medium">Comprobando acceso...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={onLogin} />;
  }

  if (!isCoordinator) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-8 rounded-3xl shadow-xl border border-slate-200 max-w-md w-full"
        >
          <div className="bg-red-100 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
          <h2 className="text-2xl font-bold text-center text-slate-800 mb-2">
            Sin permisos
          </h2>
          <p className="text-slate-500 text-center mb-8">
            Has iniciado sesión correctamente, pero tu perfil no tiene rol de coordinator.
          </p>
          <button
            onClick={onLogout}
            className="w-full bg-slate-800 text-white py-3 rounded-xl font-bold hover:bg-slate-900 transition-all"
          >
            Cerrar sesión
          </button>
        </motion.div>
      </div>
    );
  }

  const compatibleFormsForCopy = editingForm
    ? getCompatibleFormsForCopy(editingForm)
    : [];

  return (
    <div className="max-w-6xl mx-auto px-6 py-12">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight mb-2">
            Panel de Administración
          </h1>
          <p className="text-slate-500">
            Gestiona formularios, accesos públicos de los catecúmenos y enlaces de acceso.
          </p>
        </div>
      </div>

      <div className="flex bg-slate-100 p-1 rounded-xl w-fit mb-8">
        <button
          onClick={() => setActiveTab('forms')}
          className={`px-6 py-2 rounded-lg font-bold transition-all ${activeTab === 'forms'
            ? 'bg-white text-indigo-600 shadow-sm'
            : 'text-slate-500 hover:text-slate-700'
            }`}
        >
          Formularios
        </button>
        <button
          onClick={() => setActiveTab('access')}
          className={`px-6 py-2 rounded-lg font-bold transition-all ${activeTab === 'access'
            ? 'bg-white text-indigo-600 shadow-sm'
            : 'text-slate-500 hover:text-slate-700'
            }`}
        >
          Accesos
        </button>
        <button
          onClick={() => setActiveTab('links')}
          className={`px-6 py-2 rounded-lg font-bold transition-all ${activeTab === 'links'
            ? 'bg-white text-indigo-600 shadow-sm'
            : 'text-slate-500 hover:text-slate-700'
            }`}
        >
          Enlaces
        </button>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4">
          {error}
        </div>
      )}

      {activeTab === 'forms' && (
        <>
          <div className="flex justify-end mb-6">
            <button
              onClick={openCreateForm}
              className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center gap-2 shadow-lg shadow-indigo-100"
            >
              <Plus className="w-4 h-4" />
              Nuevo Formulario
            </button>
          </div>

          {loadingForms ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center">
              <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
              <p className="text-slate-500">Cargando formularios...</p>
            </div>
          ) : forms.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center">
              <p className="text-slate-500">Todavía no hay formularios creados.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {forms.map((form) => (
                <div
                  key={form.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-1 flex-wrap">
                      <h3 className="font-bold text-slate-800 text-lg">{form.title}</h3>

                      {form.active ? (
                        <span className="bg-green-100 text-green-700 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                          Activo
                        </span>
                      ) : (
                        <span className="bg-slate-100 text-slate-500 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                          Inactivo
                        </span>
                      )}

                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${form.access_type === 'public'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-indigo-100 text-indigo-700'
                          }`}
                      >
                        {form.access_type === 'public' ? 'Acceso libre' : 'Acceso limitado'}
                      </span>

                      {form.dni_verification_enabled && (
                        <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                          Verificación de DNI
                        </span>
                      )}

                      {form.form_type === 'payment' && (
                        <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                          Pago
                        </span>
                      )}
                    </div>

                    <p className="text-slate-500 text-sm break-all mb-2">{form.url}</p>

                    {form.form_type === 'payment' && (
                      <p className="text-sm text-slate-500 mb-2">
                        <span className="font-semibold text-slate-600">Actividades:</span>{' '}
                        {PAYMENT_ACTIVITIES.filter((activity) =>
                          form.payment_activities?.includes(activity.key)
                        )
                          .map((activity) => activity.label)
                          .join(', ') || '—'}
                      </p>
                    )}

                    {form.form_type === 'payment' && form.payment_previous_form_id && (
                      <p className="text-sm text-sky-700 mb-2">
                        <span className="font-semibold">2º plazo de:</span>{' '}
                        {forms.find((other) => other.id === form.payment_previous_form_id)?.title ??
                          'formulario eliminado'}
                        {' · ya pagadas: '}
                        {PAYMENT_ACTIVITIES.filter((activity) =>
                          form.payment_previous_activities?.includes(activity.key)
                        )
                          .map((activity) => activity.label)
                          .join(', ') || '—'}
                      </p>
                    )}

                    <div className="text-sm text-slate-500 space-y-1">
                      <p>
                        Apertura:{' '}
                        {form.open_date ? format(parseISO(form.open_date), 'PPP p', { locale: es }) : 'Sin fecha'}
                      </p>
                      <p>
                        Cierre:{' '}
                        {form.close_date ? format(parseISO(form.close_date), 'PPP p', { locale: es }) : 'Sin fecha'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
                    {form.dni_verification_enabled && (
                      <button
                        onClick={() => setAddressComparisonsForm(form)}
                        className="p-2 bg-amber-50 text-amber-700 rounded-xl hover:bg-amber-100 transition-all"
                        title="Domicilio: DNI vs. respuesta"
                      >
                        <MapPin className="w-5 h-5" />
                      </button>
                    )}

                    {/* Verificar si el formulario está bloqueado */}
                    {blockedFormIds.includes(form.id) ? (
                      <p className="text-red-500 font-semibold">Este formulario está bloqueado para edición y eliminación.</p>
                    ) : (
                      <>
                        <button
                          onClick={() => toggleFormActive(form)}
                          className={`p-2 rounded-xl transition-all ${form.active
                            ? 'bg-green-50 text-green-600 hover:bg-green-100'
                            : 'bg-slate-50 text-slate-400 hover:bg-slate-100'
                            }`}
                          title={form.active ? 'Desactivar' : 'Activar'}
                        >
                          {form.active ? <Power className="w-5 h-5" /> : <PowerOff className="w-5 h-5" />}
                        </button>

                        <button
                          onClick={() => openEditForm(form)}
                          className="p-2 bg-slate-50 text-slate-600 rounded-xl hover:bg-slate-100 transition-all"
                          title="Editar"
                        >
                          <Settings className="w-5 h-5" />
                        </button>

                        <button
                          onClick={() => deleteForm(form.id)}
                          className="p-2 bg-red-50 text-red-600 rounded-xl hover:bg-red-100 transition-all"
                          title="Eliminar"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === 'access' && (
        <>
          <div className="flex justify-end mb-6">
            <button
              onClick={() => {
                setRemindersError('');
                setRemindersResult(null);
                setRemindersModalOpen(true);
              }}
              disabled={loadingAccess || sendingReminders}
              className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold hover:bg-indigo-700 disabled:opacity-60 transition-all flex items-center gap-2 shadow-lg shadow-indigo-100"
            >
              <Mail className="w-4 h-4" />
              {sendingReminders
                ? retryingReminders
                  ? 'Reintentando pendientes...'
                  : 'Enviando correos...'
                : 'Recordar identificadores'}
            </button>
          </div>

          {remindersError && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4">
              {remindersError}
            </div>
          )}

          {remindersResult && (
            <div className="mb-6 bg-green-50 border border-green-200 text-green-800 rounded-2xl p-4">
              <p className="font-bold mb-1">Envío completado</p>
              <p className="text-sm">
                Correos enviados: {remindersResult.sent}
                {remindersResult.retried > 0 &&
                  ` (${remindersResult.retried} reintentados automáticamente con éxito)`}
                {remindersResult.failed > 0 && ` · Fallidos definitivamente: ${remindersResult.failed}`}
                {remindersResult.skippedStudents > 0 &&
                  ` · Catecúmenos omitidos (sin identificador o sin email válido): ${remindersResult.skippedStudents}`}
              </p>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-3xl p-5 mb-6">
            <div className="flex flex-col lg:flex-row gap-4 lg:items-center">
              <div className="relative flex-1 min-w-0">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Search className="w-5 h-5 text-slate-400" />
                </div>
                <input
                  type="text"
                  value={accessSearch}
                  onChange={(e) => setAccessSearch(e.target.value)}
                  placeholder="Buscar por nombre, email, email del padre, colegio o identificador."
                  className="w-full pl-12 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                />
              </div>

              <div className="lg:w-[320px] shrink-0">
                <div className="flex items-center gap-3 px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus-within:ring-4 focus-within:ring-indigo-100 focus-within:border-indigo-500 transition-all">
                  <span className="text-sm font-semibold text-slate-600 whitespace-nowrap">
                    Grupo
                  </span>

                  <select
                    value={selectedAccessGroupId}
                    onChange={(e) => setSelectedAccessGroupId(e.target.value)}
                    className="w-full bg-transparent text-slate-700 outline-none border-0 pr-8"
                  >
                    <option value="all">Todos los grupos</option>
                    {groups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {loadingAccess ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center">
              <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
              <p className="text-slate-500">Cargando accesos...</p>
            </div>
          ) : filteredAccessRows.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center">
              <p className="text-slate-500">No se han encontrado catecúmenos con ese criterio.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredAccessRows.map((row) => (
                <div
                  key={row.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-5"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2 flex-wrap">
                      <h3 className="font-bold text-slate-800 text-lg">{row.name}</h3>
                      <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                        {row.group_name}
                      </span>
                    </div>

                    <div className="text-sm text-slate-500 space-y-1">
                      <p><span className="font-semibold text-slate-600">Email:</span> {row.email || '—'}</p>
                      <p><span className="font-semibold text-slate-600">Email padre/madre:</span> {row.parent_email}</p>
                      <p><span className="font-semibold text-slate-600">Colegio:</span> {row.school}</p>
                    </div>
                  </div>

                  <div className="w-full xl:w-auto xl:min-w-[320px]">
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <KeyRound className="w-4 h-4 text-indigo-600" />
                        <span className="text-sm font-bold text-slate-700">Identificador público</span>
                      </div>

                      <div className="font-mono text-lg font-bold text-indigo-700 break-all mb-3">
                        {row.public_id || 'Sin identificador'}
                      </div>

                      <div className="flex gap-2">
                        <button
                          onClick={() => row.public_id && copyToClipboard(row.public_id, row.id)}
                          disabled={!row.public_id}
                          className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                        >
                          <Copy className="w-4 h-4" />
                          {copiedId === row.id ? 'Copiado' : 'Copiar'}
                        </button>

                        <button
                          onClick={() => regeneratePublicId(row.id)}
                          disabled={regeneratingStudentId === row.id}
                          className="flex-1 px-3 py-2 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 transition-all flex items-center justify-center gap-2"
                        >
                          <RefreshCcw className="w-4 h-4" />
                          {regeneratingStudentId === row.id ? 'Regenerando...' : 'Regenerar'}
                        </button>
                      </div>
                      {copiedId === row.id && (
                        <p className="mt-2 text-sm font-medium text-green-600">
                          Se ha copiado correctamente
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === 'links' && (
        // Los formularios bloqueados son las plantillas: no tiene sentido enviarlas.
        <AccessLinksTab
          forms={forms.filter((form) => !blockedFormIds.includes(form.id))}
          loadingForms={loadingForms}
        />
      )}

      {remindersModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-2xl font-bold text-slate-800">Recordar identificadores</h3>
              <button
                onClick={() => setRemindersModalOpen(false)}
                disabled={sendingReminders}
                className="text-slate-400 hover:text-slate-600 disabled:opacity-50 transition-colors"
              >
                <XCircle className="w-8 h-8" />
              </button>
            </div>

            <div className="p-8 space-y-4 max-h-[70vh] overflow-y-auto">
              <p className="text-slate-600">
                Se enviará un correo electrónico a cada dirección de email de padre/madre registrada,
                con el nombre de su hijo/a (o hijos/as) y el identificador de acceso al portal de cada uno.
              </p>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-600 space-y-1">
                <p>
                  <span className="font-bold text-slate-700">Correos a enviar:</span>{' '}
                  {remindersSummary.recipients}
                </p>
                <p>
                  <span className="font-bold text-slate-700">Catecúmenos incluidos:</span>{' '}
                  {remindersSummary.includedStudents}
                </p>
                <p>
                  <span className="font-bold text-slate-700">Catecúmenos omitidos:</span>{' '}
                  {remindersSummary.skipped.length} (sin identificador o sin email válido)
                </p>
              </div>

              {remindersSummary.skipped.length > 0 && (
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                    <p className="text-sm font-bold text-slate-700">
                      Catecúmenos que no recibirán identificador
                    </p>
                  </div>

                  <ul className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                    {remindersSummary.skipped.map((student) => (
                      <li
                        key={student.id}
                        className="px-4 py-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"
                      >
                        <span className="text-sm font-semibold text-slate-700">
                          {student.name}
                          <span className="ml-2 font-normal text-slate-400">{student.group_name}</span>
                        </span>
                        <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
                          {student.reason}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-2xl p-4">
                Esta acción no se puede deshacer: los correos se envían de inmediato. No cierres esta
                página hasta que finalice el proceso.
              </p>

              {remindersError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {remindersError}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setRemindersModalOpen(false)}
                  disabled={sendingReminders}
                  className="flex-1 px-4 py-3 bg-white border border-slate-200 rounded-xl font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={sendPublicIdReminders}
                  disabled={sendingReminders || remindersSummary.recipients === 0}
                  className="flex-1 px-4 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 disabled:opacity-60 transition-all flex items-center justify-center gap-2"
                >
                  <Mail className="w-4 h-4" />
                  {sendingReminders
                    ? retryingReminders
                      ? 'Reintentando...'
                      : 'Enviando...'
                    : 'Enviar correos'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {addressComparisonsForm && (
        <DniAddressComparisonsModal
          form={addressComparisonsForm}
          userId={user.id}
          onClose={() => setAddressComparisonsForm(null)}
        />
      )}

      {editingForm && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden"
          >
            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-2xl font-bold text-slate-800">
                {editingForm.id ? 'Editar Formulario' : 'Nuevo Formulario'}
              </h3>
              <button
                onClick={() => {
                  setEditingForm(null);
                  setFormModalError(null);
                  setCopySourceSelectorOpen(false);
                }}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <XCircle className="w-8 h-8" />
              </button>
            </div>

            <form onSubmit={saveForm} className="p-8 space-y-6 max-h-[80vh] overflow-y-auto">
              {formModalError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {formModalError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    Título del Formulario
                  </label>
                  <input
                    required
                    type="text"
                    value={editingForm.title}
                    onChange={(e) => setEditingForm({ ...editingForm, title: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-slate-700 mb-4">
                    Tipo de formulario
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-all ${editingForm.form_type === 'registration'
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                    >
                      <input
                        type="radio"
                        name="form_type"
                        checked={editingForm.form_type === 'registration'}
                        onChange={() => {
                          setCopySourceSelectorOpen(false);
                          setEditingForm({ ...editingForm, form_type: 'registration' });
                        }}
                        className="w-5 h-5"
                      />
                      <ClipboardList className="w-5 h-5 flex-shrink-0" />
                      <div>
                        <div className="font-bold text-sm">INSCRIPCIÓN</div>
                        <div className="text-xs opacity-80">
                          Formulario de inscripción con prerrelleno y seguimiento.
                        </div>
                      </div>
                    </label>

                    <label
                      className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-all ${editingForm.form_type === 'payment'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                    >
                      <input
                        type="radio"
                        name="form_type"
                        checked={editingForm.form_type === 'payment'}
                        onChange={() => {
                          setCopySourceSelectorOpen(false);
                          setEditingForm({
                            ...editingForm,
                            form_type: 'payment',
                            // Los formularios de pago no tienen seguimiento ni DNI.
                            google_form_watch_enabled: false,
                            dni_verification_enabled: false,
                            prefill_underage_enabled: false,
                            // Si todavía no tiene descuentos, se proponen los de siempre.
                            ...(PAYMENT_DISCOUNT_FIELDS.every(({ field }) => !editingForm[field].trim())
                              ? defaultDiscountInputs
                              : {}),
                          });
                        }}
                        className="w-5 h-5"
                      />
                      <Receipt className="w-5 h-5 flex-shrink-0" />
                      <div>
                        <div className="font-bold text-sm">PAGO</div>
                        <div className="text-xs opacity-80">
                          Participantes por actividad y justificante de pago.
                        </div>
                      </div>
                    </label>
                  </div>

                  {editingForm.form_type === 'payment' && (
                    <p className="mt-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                      Antes de abrir el formulario se pedirán los participantes de cada actividad
                      marcada más abajo, y con ellos se rellenarán las preguntas de nombres y la tabla
                      "INDIQUE LAS ACTIVIDADES PAGADAS". Los identificadores de esas preguntas se
                      configuran más abajo o se copian desde la plantilla de pago. No lleva
                      seguimiento de respuestas.
                    </p>
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    URL de <strong>encuestado</strong> de Google Forms
                  </label>
                  <input
                    required
                    type="url"
                    value={editingForm.url}
                    onChange={(e) => setEditingForm({ ...editingForm, url: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                  />
                  <p className="mt-2 text-sm text-slate-500">
                    Debe ser una URL válida de encuestado de Google Forms. Si incluye un parámetro <span className="font-mono">usp</span> distinto de <span className="font-mono">header</span>, se corregirá automáticamente al guardar.
                  </p>

                  {googleFormRespondentUrlValidation && !googleFormRespondentUrlValidation.isValid && (
                    <p className="mt-2 text-sm text-red-600">
                      {googleFormRespondentUrlValidation.error}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    Enlace a circular
                  </label>
                  <input
                    type="url"
                    value={editingForm.circular_url}
                    onChange={(e) =>
                      setEditingForm({ ...editingForm, circular_url: e.target.value })
                    }
                    placeholder="https://..."
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    Enlace a autorización
                  </label>
                  <input
                    type="url"
                    value={editingForm.authorization_url}
                    onChange={(e) =>
                      setEditingForm({ ...editingForm, authorization_url: e.target.value })
                    }
                    placeholder="https://..."
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                  />
                </div>

                {editingForm.form_type === 'registration' && (
                  <div className="md:col-span-2">
                    <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingForm.google_form_watch_enabled}
                        onChange={(e) => {
                          setCopySourceSelectorOpen(false);
                          setEditingForm({
                            ...editingForm,
                            google_form_watch_enabled: e.target.checked,
                          });
                        }}
                        className="mt-1 w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="font-bold text-sm text-slate-700">
                          Activar seguimiento automático de respuestas
                        </div>
                        <div className="text-sm text-slate-500">
                          Si está activado, este formulario quedará incluido en la sincronización de watches de Google Forms y se revisará de forma automática que los datos introducidos por los usuarios son correctos,
                          además de comprobarse también que ningún usuario externo envía el formulario.
                        </div>
                      </div>
                    </label>
                  </div>
                )}
                {editingForm.google_form_watch_enabled && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-2">
                      URL de <strong>edición</strong> del formulario de Google
                    </label>
                    <input
                      type="url"
                      value={editingForm.google_form_edit_url}
                      onChange={(e) =>
                        setEditingForm({
                          ...editingForm,
                          google_form_edit_url: e.target.value,
                        })
                      }
                      placeholder="https://docs.google.com/forms/d/XXXXXXXXXXXX/edit"
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                    />
                    <p className="mt-2 text-sm text-slate-500">
                      Debe ser una URL de edición válida de Google Forms. A partir de ella se extraerá automáticamente el ID interno del formulario.
                    </p>

                    {googleFormEditUrlValidation && !googleFormEditUrlValidation.isValid && (
                      <p className="mt-2 text-sm text-red-600">
                        {googleFormEditUrlValidation.error}
                      </p>
                    )}
                  </div>
                )}

                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    Descripción
                  </label>
                  <textarea
                    value={editingForm.description}
                    onChange={(e) => setEditingForm({ ...editingForm, description: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all h-24 resize-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-slate-700 mb-4">
                    Tipo de acceso
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-all ${editingForm.access_type === 'public'
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                    >
                      <input
                        type="radio"
                        name="access_type"
                        checked={editingForm.access_type === 'public'}
                        onChange={() => {
                          setCopySourceSelectorOpen(false);
                          setEditingForm({
                            ...editingForm,
                            access_type: 'public',
                            group_ids: [],
                            prefill_public_id_entry: '',
                            prefill_name_entry: '',
                            prefill_dni_entry: '',
                            prefill_gender_entry: '',
                            prefill_school_entry: '',
                            prefill_birth_date_entry: '',
                            prefill_group_entry: '',
                            response_public_id_question_id: '',
                            response_name_question_id: '',
                            response_dni_question_id: '',
                            response_gender_question_id: '',
                            response_school_question_id: '',
                            response_birth_date_question_id: '',
                            response_group_question_id: '',
                          });
                        }}
                        className="w-5 h-5"
                      />
                      <div>
                        <div className="font-bold text-sm">ACCESO LIBRE</div>
                        <div className="text-xs opacity-80">
                          Cualquiera puede ver y abrir este formulario.
                        </div>
                      </div>
                    </label>

                    <label
                      className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-all ${editingForm.access_type === 'restricted'
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                    >
                      <input
                        type="radio"
                        name="access_type"
                        checked={editingForm.access_type === 'restricted'}
                        onChange={() => {
                          setCopySourceSelectorOpen(false);
                          setEditingForm({
                            ...editingForm,
                            access_type: 'restricted',
                            // La verificación de DNI solo existe en acceso libre.
                            dni_verification_enabled: false,
                            prefill_address_entry: '',
                            prefill_postal_code_entry: '',
                            prefill_course_entry: '',
                            prefill_preconfirmation_first_course_option: '',
                            prefill_preconfirmation_second_course_option: '',
                            prefill_confirmation_first_course_option: '',
                            prefill_confirmation_second_course_option: '',
                          })
                        }}
                        className="w-5 h-5"
                      />
                      <div>
                        <div className="font-bold text-sm">ACCESO LIMITADO</div>
                        <div className="text-xs opacity-80">
                          Solo lo verán los catecúmenos de los grupos seleccionados.
                        </div>
                      </div>
                    </label>
                  </div>
                </div>

                {editingForm.form_type === 'registration' && editingForm.access_type === 'public' && (
                  <div className="md:col-span-2">
                    <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingForm.dni_verification_enabled}
                        onChange={(e) => {
                          setCopySourceSelectorOpen(false);
                          setEditingForm({
                            ...editingForm,
                            dni_verification_enabled: e.target.checked,
                            ...(e.target.checked
                              ? {}
                              : {
                                prefill_dni_entry: '',
                                prefill_name_entry: '',
                                prefill_address_entry: '',
                                prefill_postal_code_entry: '',
                                prefill_gender_entry: '',
                                prefill_birth_date_entry: '',
                                prefill_course_entry: '',
                                prefill_preconfirmation_first_course_option: '',
                                prefill_preconfirmation_second_course_option: '',
                                prefill_confirmation_first_course_option: '',
                                prefill_confirmation_second_course_option: '',
                                prefill_underage: '',
                                prefill_underage_enabled: false,
                                prefill_underage_reference_date: '',
                              }),
                          });
                        }}
                        className="mt-1 w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="font-bold text-sm text-slate-700">
                          Verificación de DNI
                        </div>
                        <div className="text-sm text-slate-500">
                          Si está activada, antes de abrir el formulario habrá que fotografiar el DNI del menor
                          con el móvil (o el de un progenitor, si el menor tiene menos de 14 años y no dispone de DNI).
                          El DNI, el nombre y el domicilio detectados se prerrellenan en el formulario.
                          Las fotos se borran en cuanto se confirman los datos.
                        </div>
                      </div>
                    </label>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    Fecha de Apertura
                  </label>
                  <input
                    type="datetime-local"
                    value={editingForm.open_date}
                    onChange={(e) => setEditingForm({ ...editingForm, open_date: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    Fecha de Cierre
                  </label>
                  <input
                    type="datetime-local"
                    value={editingForm.close_date}
                    onChange={(e) => setEditingForm({ ...editingForm, close_date: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                  />
                </div>

                {editingForm && (
                  <div className="md:col-span-2">
                    <div className="bg-green-50 border border-green-200 rounded-2xl p-4">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                          <div className="text-sm font-bold text-green-800">
                            Reutilizar identificadores desde otro formulario
                          </div>
                          <div className="text-sm text-green-600">
                            {editingForm.form_type === 'payment'
                              ? 'Solo se muestran plantillas de formularios de pago.'
                              : `Solo se muestran plantillas de formularios del mismo tipo de acceso${editingForm.google_form_watch_enabled
                                ? ' y con seguimiento automático activado'
                                : ''
                              }.`}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setCopySourceSelectorOpen((prev) => !prev)}
                          className="px-4 py-2 bg-white border border-green-200 rounded-xl text-sm font-semibold text-green-700 hover:bg-green-100 transition-all flex items-center justify-center gap-2"
                        >
                          <Copy className="w-4 h-4" />
                          {editingForm.google_form_watch_enabled
                            ? 'Copiar identificadores prefill y de seguimiento de otro formulario'
                            : 'Copiar identificadores prefill de otro formulario'}
                        </button>
                      </div>

                      {copySourceSelectorOpen && (
                        <div className="mt-4 border-t border-slate-200 pt-4">
                          {compatibleFormsForCopy.length === 0 ? (
                            <p className="text-sm text-slate-500">
                              No hay otros formularios compatibles desde los que copiar.
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 gap-2">
                              {compatibleFormsForCopy.map((form) => (
                                <button
                                  key={form.id}
                                  type="button"
                                  onClick={() => copyIdentifiersFromForm(form)}
                                  className="w-full text-left px-4 py-3 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-all"
                                >
                                  <div className="font-semibold text-slate-800">
                                    {form.title}
                                  </div>
                                  <div className="text-sm text-slate-500 break-all">
                                    {form.url}
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {editingForm.access_type === 'restricted' && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-4">
                      Grupos con acceso
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {groups.map((group) => (
                        <label
                          key={group.id}
                          className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${editingForm.group_ids.includes(group.id)
                            ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                            }`}
                        >
                          <input
                            type="checkbox"
                            checked={editingForm.group_ids.includes(group.id)}
                            onChange={(e) => {
                              const current = editingForm.group_ids;
                              if (e.target.checked) {
                                setEditingForm({
                                  ...editingForm,
                                  group_ids: [...current, group.id],
                                });
                              } else {
                                setEditingForm({
                                  ...editingForm,
                                  group_ids: current.filter((id) => id !== group.id),
                                });
                              }
                            }}
                            className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className="font-medium text-sm truncate">{group.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                {editingForm.form_type === 'payment' && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-2">
                      Actividades que se pagan con este formulario
                    </label>
                    <p className="text-sm text-slate-500 mb-4">
                      Solo las actividades marcadas aparecerán en la pantalla de participantes. En
                      las demás se marcará 0 automáticamente en la tabla de actividades pagadas.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                      {PAYMENT_ACTIVITIES.map((activity) => {
                        const checked = editingForm.payment_activities.includes(activity.key);

                        return (
                          <div
                            key={activity.key}
                            className={`rounded-xl border transition-all ${checked
                              ? 'bg-emerald-50 border-emerald-200'
                              : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                              }`}
                          >
                            <label className="flex items-start gap-3 p-3 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setEditingForm({
                                    ...editingForm,
                                    payment_activities: e.target.checked
                                      ? [...editingForm.payment_activities, activity.key]
                                      : editingForm.payment_activities.filter(
                                        (key) => key !== activity.key
                                      ),
                                    // Si se paga ahora, ya no puede contar como pagada antes.
                                    payment_previous_activities: e.target.checked
                                      ? editingForm.payment_previous_activities.filter(
                                        (key) => key !== activity.key
                                      )
                                      : editingForm.payment_previous_activities,
                                  })
                                }
                                className="mt-0.5 w-5 h-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                              />
                              <div className="min-w-0">
                                <div className={`font-bold text-sm ${checked ? 'text-emerald-800' : 'text-slate-700'}`}>
                                  {activity.label}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {activity.participantInput === 'public_id'
                                    ? 'Se pide el identificador de cada participante'
                                    : 'Se pide el nombre de cada participante'}
                                </div>
                              </div>
                            </label>

                            {checked && (
                              <div className="px-3 pb-3">
                                <label className="block text-xs font-semibold text-slate-600 mb-1">
                                  Precio de la actividad <span className="font-normal text-slate-400">(opcional)</span>
                                </label>
                                <div className="relative">
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={editingForm.payment_activity_prices[activity.key] ?? ''}
                                    onChange={(e) =>
                                      setEditingForm({
                                        ...editingForm,
                                        payment_activity_prices: {
                                          ...editingForm.payment_activity_prices,
                                          [activity.key]: e.target.value,
                                        },
                                      })
                                    }
                                    placeholder="120,00"
                                    className="w-full pl-3 pr-9 py-2 bg-white border border-slate-200 rounded-lg focus:ring-4 focus:ring-emerald-100 focus:border-emerald-500 outline-none transition-all"
                                  />
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                                    €
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {editingForm.payment_activities.length > 0 && (
                      <div className="mt-6">
                        <label className="block text-sm font-bold text-slate-700 mb-2">
                          Descuentos por hermanos <span className="font-normal text-slate-400">(opcional)</span>
                        </label>
                        <p className="text-sm text-slate-500 mb-4">
                          Porcentaje de descuento según cuántos hermanos participan en total en las
                          actividades marcadas de este formulario (aunque sean actividades distintas).
                          Se aplica sobre el importe de todas ellas y se usa en la calculadora de pagos.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          {PAYMENT_DISCOUNT_FIELDS.map(({ field, label }) => (
                            <div key={field}>
                              <label className="block text-sm font-semibold text-slate-600 mb-2">
                                {label}
                              </label>
                              <div className="relative">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={editingForm[field]}
                                  onChange={(e) =>
                                    setEditingForm({ ...editingForm, [field]: e.target.value })
                                  }
                                  placeholder="0"
                                  className="w-full pl-4 pr-10 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                                />
                                <span className="absolute right-4 top-1/2 -translate-y-1/2 font-semibold text-slate-400">
                                  %
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-6">
                      <label className="block text-sm font-bold text-slate-700 mb-2">
                        Segundo plazo de otro pago <span className="font-normal text-slate-400">(opcional)</span>
                      </label>
                      <p className="text-sm text-slate-500 mb-4">
                        Úsalo cuando unas actividades comparten descuento por hermanos pero se pagan en
                        momentos distintos (por ejemplo, la acampada de preconfirmación de abril respecto
                        a las de febrero). Las actividades ya pagadas en el plazo anterior cuentan para el
                        descuento, pero no se vuelven a cobrar: en este formulario se paga solo la
                        diferencia hasta el nuevo total. Al elegir el plazo anterior se copian sus
                        actividades, sus precios y sus descuentos.
                      </p>

                      <select
                        value={editingForm.payment_previous_form_id}
                        onChange={(e) => selectPreviousInstallment(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                      >
                        <option value="">No es un segundo plazo (pago normal)</option>
                        {getPreviousInstallmentCandidates(editingForm).map((form) => (
                          <option key={form.id} value={form.id}>
                            {form.title}
                            {form.open_date
                              ? ` · abre el ${format(parseISO(form.open_date), 'P', { locale: es })}`
                              : ''}
                          </option>
                        ))}
                      </select>

                      {editingForm.payment_previous_form_id && (
                        <div className="mt-4">
                          <p className="text-sm font-semibold text-slate-600 mb-3">
                            Actividades ya pagadas en el plazo anterior y su precio
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                            {PAYMENT_ACTIVITIES.filter(
                              (activity) => !editingForm.payment_activities.includes(activity.key)
                            ).map((activity) => {
                              const checked = editingForm.payment_previous_activities.includes(
                                activity.key
                              );

                              return (
                                <div
                                  key={activity.key}
                                  className={`rounded-xl border transition-all ${checked
                                    ? 'bg-sky-50 border-sky-200'
                                    : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                  <label className="flex items-start gap-3 p-3 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        setEditingForm({
                                          ...editingForm,
                                          payment_previous_activities: e.target.checked
                                            ? [...editingForm.payment_previous_activities, activity.key]
                                            : editingForm.payment_previous_activities.filter(
                                              (key) => key !== activity.key
                                            ),
                                        })
                                      }
                                      className="mt-0.5 w-5 h-5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                                    />
                                    <div
                                      className={`font-bold text-sm min-w-0 ${checked ? 'text-sky-800' : 'text-slate-700'}`}
                                    >
                                      {activity.label}
                                    </div>
                                  </label>

                                  {checked && (
                                    <div className="px-3 pb-3">
                                      <div className="relative">
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          value={
                                            editingForm.payment_previous_activity_prices[activity.key] ?? ''
                                          }
                                          onChange={(e) =>
                                            setEditingForm({
                                              ...editingForm,
                                              payment_previous_activity_prices: {
                                                ...editingForm.payment_previous_activity_prices,
                                                [activity.key]: e.target.value,
                                              },
                                            })
                                          }
                                          placeholder="85,00"
                                          aria-label={`Precio de ${activity.label} en el plazo anterior`}
                                          className="w-full pl-3 pr-9 py-2 bg-white border border-slate-200 rounded-lg focus:ring-4 focus:ring-sky-100 focus:border-sky-500 outline-none transition-all"
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                                          €
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          <p className="text-xs text-slate-500 mt-3">
                            Los descuentos por hermanos de arriba deben ser los mismos que los del plazo
                            anterior para que la diferencia cuadre.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {editingForm.form_type === 'payment' && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-4">
                      Campos de prerrelleno del formulario de pago
                    </label>
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-4">
                      <p className="text-sm text-amber-800">
                        Introduce los identificadores <span className="font-mono font-bold">entry.XXXXXXXXX</span> de
                        las dos preguntas de cada actividad: la de los <span className="font-semibold">nombres</span> de
                        los participantes y su <span className="font-semibold">fila</span> en la cuadrícula
                        "INDIQUE LAS ACTIVIDADES PAGADAS". Son obligatorios en las actividades marcadas; en las
                        demás sirven para marcar 0 en su fila.
                      </p>
                    </div>

                    <div className="space-y-3">
                      {PAYMENT_ACTIVITIES.map((activity) => {
                        const required = editingForm.payment_activities.includes(activity.key);
                        const activityEntries = editingForm.payment_prefill_entries[activity.key] ?? {
                          names: '',
                          grid: '',
                        };

                        const setEntry = (question: 'names' | 'grid', value: string) =>
                          setEditingForm({
                            ...editingForm,
                            payment_prefill_entries: {
                              ...editingForm.payment_prefill_entries,
                              [activity.key]: { ...activityEntries, [question]: value },
                            },
                          });

                        return (
                          <div
                            key={activity.key}
                            className={`rounded-xl border p-3 ${required ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200'}`}
                          >
                            <p className="text-sm font-bold text-slate-700 mb-2">
                              {activity.label}{' '}
                              <span className="font-normal text-slate-400">
                                {required ? '(obligatorio)' : '(opcional)'}
                              </span>
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">
                                  Nombres de los participantes
                                </label>
                                <input
                                  type="text"
                                  value={activityEntries.names}
                                  onChange={(e) => setEntry('names', e.target.value)}
                                  placeholder="entry.123456789"
                                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono text-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">
                                  Fila "{activity.gridRowLabel}" de la cuadrícula
                                </label>
                                <input
                                  type="text"
                                  value={activityEntries.grid}
                                  onChange={(e) => setEntry('grid', e.target.value)}
                                  placeholder="entry.123456789"
                                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono text-sm"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {editingForm.form_type === 'registration' && editingForm.access_type === 'restricted' && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-4">
                      Campos de prerrelleno de Google Forms
                    </label>
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-4">
                      <p className="text-sm text-amber-800">
                        Introduce aquí los identificadores <span className="font-mono font-bold">entry.XXXXXXXXX</span> de Google Forms.
                        En los formularios de acceso limitado, todos estos identificadores son obligatorios para poder validar
                        correctamente las respuestas recibidas.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          IDENTIFICADOR
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_public_id_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_public_id_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          NOMBRE COMPLETO
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_name_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_name_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          DNI
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_dni_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_dni_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          GÉNERO
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_gender_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_gender_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          EMAIL DE CONTACTO
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_parent_email_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_parent_email_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          COLEGIO
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_school_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_school_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          FECHA DE NACIMIENTO
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_birth_date_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_birth_date_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          GRUPO
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_group_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_group_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {editingForm.access_type === 'restricted' && editingForm.google_form_watch_enabled && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-4">
                      Campos de seguimiento de preguntas
                    </label>
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-4">
                      <p className="text-sm text-amber-800">
                        Introduce aquí los identificadores de respuesta que devuelve la API de Google Forms para cada pregunta.
                        Estos identificadores no tienen formato <span className="font-mono font-bold">entry.XXXXXXXXX</span>,
                        sino valores como <span className="font-mono font-bold">617c86bb</span>.
                        Se utilizan para leer y validar las respuestas enviadas.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          QUESTION ID DEL IDENTIFICADOR
                        </label>
                        <input
                          type="text"
                          value={editingForm.response_public_id_question_id}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, response_public_id_question_id: e.target.value })
                          }
                          placeholder="012ad74c"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          QUESTION ID DEL NOMBRE COMPLETO
                        </label>
                        <input
                          type="text"
                          value={editingForm.response_name_question_id}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, response_name_question_id: e.target.value })
                          }
                          placeholder="012ad74c"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          QUESTION ID DEL DNI
                        </label>
                        <input
                          type="text"
                          value={editingForm.response_dni_question_id}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, response_dni_question_id: e.target.value })
                          }
                          placeholder="012ad74c"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          QUESTION ID DEL GÉNERO
                        </label>
                        <input
                          type="text"
                          value={editingForm.response_gender_question_id}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, response_gender_question_id: e.target.value })
                          }
                          placeholder="012ad74c"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          QUESTION ID DEL EMAIL DE CONTACTO
                        </label>
                        <input
                          type="text"
                          value={editingForm.response_parent_email_question_id}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, response_parent_email_question_id: e.target.value })
                          }
                          placeholder="012ad74c"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          QUESTION ID DEL COLEGIO
                        </label>
                        <input
                          type="text"
                          value={editingForm.response_school_question_id}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, response_school_question_id: e.target.value })
                          }
                          placeholder="012ad74c"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          QUESTION ID DEL FECHA DE NACIMIENTO
                        </label>
                        <input
                          type="text"
                          value={editingForm.response_birth_date_question_id}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, response_birth_date_question_id: e.target.value })
                          }
                          placeholder="012ad74c"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          QUESTION ID DEL GRUPO
                        </label>
                        <input
                          type="text"
                          value={editingForm.response_group_question_id}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, response_group_question_id: e.target.value })
                          }
                          placeholder="012ad74c"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {editingForm.form_type === 'registration' && editingForm.access_type === 'public' && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-4">
                      Campos de prerrelleno para acceso libre
                    </label>
                    <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 mb-4">
                      <p className="text-sm text-blue-800">
                        Introduce aquí el identificador <span className="font-mono font-bold">entry.XXXXXXXXX</span> del campo
                        <span className="font-semibold"> EMAIL DE CONTACTO</span> de Google Forms.
                        Este identificador es obligatorio para poder validar las respuestas del formulario.
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-600 mb-2">
                        EMAIL DE CONTACTO
                      </label>
                      <input
                        type="text"
                        value={editingForm.prefill_parent_email_entry}
                        onChange={(e) =>
                          setEditingForm({ ...editingForm, prefill_parent_email_entry: e.target.value })
                        }
                        placeholder="entry.123456789"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                      />
                    </div>
                  </div>
                )}

                {editingForm.access_type === 'public' && editingForm.dni_verification_enabled && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-4">
                      Campos de prerrelleno de la verificación de DNI
                    </label>

                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-4">
                      <p className="text-sm text-amber-900">
                        Introduce los identificadores <span className="font-mono font-bold">entry.XXXXXXXXX</span> de las
                        preguntas que se rellenarán con los datos leídos del documento. El DNI y el nombre
                        son obligatorios. El resto de campos de aquí abajo son opcionales.
                        Si el menor no dispone de DNI y se verifica el de un progenitor, el
                        <span className="font-semibold"> NOMBRE COMPLETO</span>, el <span className="font-semibold">GÉNERO</span>,
                        la <span className="font-semibold">FECHA DE NACIMIENTO</span> y el <span className="font-semibold">CURSO AL QUE ENTRA</span> se
                        dejan en blanco a propósito: son los datos del progenitor, no los del menor.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          DNI
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_dni_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_dni_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          NOMBRE COMPLETO
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_name_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_name_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          DIRECCIÓN DE LA RESIDENCIA HABITUAL <span className="font-normal text-slate-400">(opcional)</span>
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_address_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_address_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          CÓDIGO POSTAL <span className="font-normal text-slate-400">(opcional)</span>
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_postal_code_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_postal_code_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          GÉNERO <span className="font-normal text-slate-400">(opcional)</span>
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_gender_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_gender_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                        <p className="text-xs text-slate-400 mt-1">
                          Pregunta de opción única con las opciones MASCULINO / FEMENINO.
                        </p>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-sm font-semibold text-slate-600 mb-2">
                          FECHA DE NACIMIENTO <span className="font-normal text-slate-400">(opcional)</span>
                        </label>
                        <input
                          type="text"
                          value={editingForm.prefill_birth_date_entry}
                          onChange={(e) =>
                            setEditingForm({ ...editingForm, prefill_birth_date_entry: e.target.value })
                          }
                          placeholder="entry.123456789"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                        />
                        <p className="text-xs text-slate-400 mt-1">
                          Pregunta de tipo "Fecha" nativa de Google Forms. Basta con el
                          identificador base: día, mes y año se rellenan solos a partir de él.
                        </p>
                      </div>

                      <div className="md:col-span-2 border-t border-slate-200 pt-4 mt-2">
                        <p className="text-sm font-semibold text-slate-600 mb-3">
                          CURSO AL QUE ENTRA <span className="font-normal text-slate-400">(opcional)</span>
                        </p>
                        <p className="text-xs text-slate-400 mb-3">
                          Se calcula solo a partir de la fecha de nacimiento leída (años cumplidos
                          y si estamos en la primera o la segunda mitad del curso escolar). Como
                          Google Forms necesita el texto exacto de la opción para marcarla, copia
                          aquí el texto completo de cada una tal cual aparece en tu formulario,
                          escribiendo <span className="font-mono font-bold">{'{ANIO}'}</span> en el
                          punto donde va el año de nacimiento — ese año cambia cada curso escolar,
                          así que no puede escribirse fijo. Por ejemplo, si la opción de este año
                          es "PRECONFIRMACIÓN PRIMER CURSO (NACIDOS EN EL 2013)", escribe
                          "PRECONFIRMACIÓN PRIMER CURSO (NACIDOS EN EL {'{ANIO}'})". O se rellenan
                          los cinco campos, o se dejan los cinco en blanco.
                        </p>

                        <div className="mb-4">
                          <label className="block text-sm font-semibold text-slate-600 mb-2">
                            Identificador de la pregunta
                          </label>
                          <input
                            type="text"
                            value={editingForm.prefill_course_entry}
                            onChange={(e) =>
                              setEditingForm({ ...editingForm, prefill_course_entry: e.target.value })
                            }
                            placeholder="entry.123456789"
                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-slate-600 mb-2">
                              Plantilla: Preconfirmación primer curso
                            </label>
                            <input
                              type="text"
                              value={editingForm.prefill_preconfirmation_first_course_option}
                              onChange={(e) =>
                                setEditingForm({
                                  ...editingForm,
                                  prefill_preconfirmation_first_course_option: e.target.value,
                                })
                              }
                              placeholder="PRECONFIRMACIÓN PRIMER CURSO (NACIDOS EN EL {ANIO})"
                              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-slate-600 mb-2">
                              Plantilla: Preconfirmación segundo curso
                            </label>
                            <input
                              type="text"
                              value={editingForm.prefill_preconfirmation_second_course_option}
                              onChange={(e) =>
                                setEditingForm({
                                  ...editingForm,
                                  prefill_preconfirmation_second_course_option: e.target.value,
                                })
                              }
                              placeholder="PRECONFIRMACIÓN SEGUNDO CURSO (NACIDOS EN EL {ANIO})"
                              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-slate-600 mb-2">
                              Plantilla: Confirmación primer curso
                            </label>
                            <input
                              type="text"
                              value={editingForm.prefill_confirmation_first_course_option}
                              onChange={(e) =>
                                setEditingForm({
                                  ...editingForm,
                                  prefill_confirmation_first_course_option: e.target.value,
                                })
                              }
                              placeholder="CONFIRMACIÓN PRIMER CURSO (NACIDOS EN EL {ANIO})"
                              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-slate-600 mb-2">
                              Plantilla: Confirmación segundo curso
                            </label>
                            <input
                              type="text"
                              value={editingForm.prefill_confirmation_second_course_option}
                              onChange={(e) =>
                                setEditingForm({
                                  ...editingForm,
                                  prefill_confirmation_second_course_option: e.target.value,
                                })
                              }
                              placeholder="CONFIRMACIÓN SEGUNDO CURSO (NACIDOS EN EL {ANIO})"
                              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="md:col-span-2 border-t border-slate-200 pt-4 mt-2">
                        <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer mb-3">
                          <input
                            type="checkbox"
                            checked={editingForm.prefill_underage_enabled}
                            onChange={(e) =>
                              setEditingForm({
                                ...editingForm,
                                prefill_underage_enabled: e.target.checked,
                                ...(e.target.checked
                                  ? {}
                                  : {
                                    prefill_underage: '',
                                    prefill_underage_reference_date: '',
                                  }),
                              })
                            }
                            className="mt-1 w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <div>
                            <div className="font-bold text-sm text-slate-700">
                              Monitores menores
                            </div>
                            <div className="text-sm text-slate-500">
                              Si está activado, se compara el primer día del fin de semana con la fecha
                              de nacimiento leída del DNI y se marca automáticamente "Sí" o "No" en la
                              pregunta de si la persona es menor de edad.
                            </div>
                          </div>
                        </label>

                        {editingForm.prefill_underage_enabled && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm font-semibold text-slate-600 mb-2">
                                Identificador de "¿ES MENOR DE EDAD?"
                              </label>
                              <input
                                type="text"
                                value={editingForm.prefill_underage}
                                onChange={(e) =>
                                  setEditingForm({ ...editingForm, prefill_underage: e.target.value })
                                }
                                placeholder="entry.123456789"
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                              />
                              <p className="text-xs text-slate-400 mt-1">
                                Pregunta de opción única con las respuestas literales "Sí" / "No".
                              </p>
                            </div>

                            <div>
                              <label className="block text-sm font-semibold text-slate-600 mb-2">
                                Primer día del fin de semana
                              </label>
                              <input
                                type="date"
                                value={editingForm.prefill_underage_reference_date}
                                onChange={(e) =>
                                  setEditingForm({
                                    ...editingForm,
                                    prefill_underage_reference_date: e.target.value,
                                  })
                                }
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {editingForm.access_type === 'public' && editingForm.google_form_watch_enabled && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-4">
                      Campos de seguimiento de preguntas para acceso libre
                    </label>
                    <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 mb-4">
                      <p className="text-sm text-blue-800">
                        Introduce aquí el identificador de la pregunta
                        <span className="font-semibold"> EMAIL DE CONTACTO</span> de Google Forms.
                        Este identificador es obligatorio para poder hacer un seguimiento de las respuestas del formulario.
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-600 mb-2">
                        QUESTION ID DEL EMAIL DE CONTACTO
                      </label>
                      <input
                        type="text"
                        value={editingForm.response_parent_email_question_id}
                        onChange={(e) =>
                          setEditingForm({ ...editingForm, response_parent_email_question_id: e.target.value })
                        }
                        placeholder="617c86bb"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                      />
                    </div>

                    {editingForm.dni_verification_enabled && (
                      <>
                        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mt-6 mb-4">
                          <p className="text-sm text-amber-800">
                            Opcional. Si los rellenas, cada respuesta se compara con la
                            <span className="font-semibold"> dirección</span> y el
                            <span className="font-semibold"> código postal</span> prerrellenados a partir del DNI.
                            Si no coinciden, la respuesta se mantiene, pero se avisa por correo a administración
                            y al email de contacto de que se revisará manualmente.
                          </p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-slate-600 mb-2">
                              QUESTION ID DE LA DIRECCIÓN
                            </label>
                            <input
                              type="text"
                              value={editingForm.response_address_question_id}
                              onChange={(e) =>
                                setEditingForm({ ...editingForm, response_address_question_id: e.target.value })
                              }
                              placeholder="29bd3893"
                              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-slate-600 mb-2">
                              QUESTION ID DEL CÓDIGO POSTAL
                            </label>
                            <input
                              type="text"
                              value={editingForm.response_postal_code_question_id}
                              onChange={(e) =>
                                setEditingForm({ ...editingForm, response_postal_code_question_id: e.target.value })
                              }
                              placeholder="5affe64e"
                              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 outline-none transition-all font-mono"
                            />
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setEditingForm(null);
                    setFormModalError(null);
                    setCopySourceSelectorOpen(false);
                  }}
                  className="px-6 py-3 text-slate-600 font-bold hover:bg-slate-100 rounded-xl transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || syncingWatch || isSaveDisabled}
                  className="px-8 py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {syncingWatch ? 'Sincronizando watch...' : saving ? 'Guardando...' : 'Guardar Formulario'}
                </button>
              </div>

              {isSaveDisabled && (
                <p className="text-sm text-amber-700">
                  Completa todos los campos obligatorios y corrige los errores antes de guardar.
                </p>
              )}
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
};
