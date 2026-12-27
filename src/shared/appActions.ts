import { z } from 'zod';
import { ALL_LANGUAGE_CODES } from './languages.ts';
import { standardizeFormField } from './canonicalValues.ts';

export const SPEECH_SPEEDS = ['slow', 'normal', 'fast'] as const;
export type SpeechSpeed = (typeof SPEECH_SPEEDS)[number];

export const SPEECH_SPEED_RATE: Record<SpeechSpeed, number> = {
  slow: 0.82,
  normal: 1.0,
  fast: 1.22,
};

export const ACTION_TABS = [
  'home',
  'crop_check',
  'crop_advice',
  'weather',
  'diary',
  'notifications',
  'settings',
  'loss_report',
] as const;
export type ActionTab = (typeof ACTION_TABS)[number];

export const ALLOWED_LANGS = ALL_LANGUAGE_CODES as unknown as readonly [
  'hi', 'en', 'pa', 'bn', 'mr', 'gu', 'ta', 'te', 'kn', 'ml', 'or', 'ur', 'as', 'mai', 'bho', 'bgc'
];
export const ALLOWED_THEMES = ['light', 'dark', 'toggle'] as const;
export const ALLOWED_ADDRESS_TERMS = ['bhai', 'behen', 'kisan_ji'] as const;
export const ALLOWED_SCROLL_DIRS = ['up', 'down', 'top', 'bottom'] as const;
export const ALLOWED_FORMS = [
  'crop_check',
  'crop_advice',
  'weather',
  'loss_report',
  'diary_search',
] as const;
export type ActionFormName = (typeof ALLOWED_FORMS)[number];

// Strict per-form allow-list of fillable fields. NEVER includes pin, password, consent, or safety rules.
export const ALLOWED_FORM_FIELDS: Record<ActionFormName, readonly string[]> = {
  crop_check: ['crop', 'notes'],
  crop_advice: ['location', 'season', 'soilType', 'waterSource', 'landArea', 'previousCrop'],
  weather: ['searchQuery'],
  loss_report: ['crop', 'sownArea', 'areaLost', 'unit', 'cause', 'severity', 'dateOfLoss'],
  diary_search: ['question', 'crop', 'season', 'type'],
};

const FORBIDDEN_FIELD_PATTERN = /(pin|password|passcode|token|auth|consent|safety|rule|system|model|govt|localgovt|role|admin)/i;

// Fixed list of allowed action names for function calling
export const ALLOWED_ACTION_NAMES = [
  'open_tab',
  'go_back',
  'scroll',
  'change_language',
  'change_theme',
  'set_mute',
  'set_speech_speed',
  'set_address_term',
  'fill_field',
  'open_camera_or_upload',
  'replay_answer',
  'read_notifications',
  'dismiss_notification',
  'search_diary',
  'submit_form',
  'logout',
  'undo_last_action',
] as const;
export type AllowedActionName = (typeof ALLOWED_ACTION_NAMES)[number];

export const AppActionSchema = z.discriminatedUnion('name', [
  z.object({
    name: z.literal('open_tab'),
    args: z.object({ tab: z.enum(ACTION_TABS) }),
  }),
  z.object({
    name: z.literal('go_back'),
    args: z.object({}).default({}),
  }),
  z.object({
    name: z.literal('scroll'),
    args: z.object({ direction: z.enum(ALLOWED_SCROLL_DIRS) }),
  }),
  z.object({
    name: z.literal('change_language'),
    args: z.object({ language: z.enum(ALLOWED_LANGS) }),
  }),
  z.object({
    name: z.literal('change_theme'),
    args: z.object({ theme: z.enum(ALLOWED_THEMES) }),
  }),
  z.object({
    name: z.literal('set_mute'),
    args: z.object({ muted: z.boolean() }),
  }),
  z.object({
    name: z.literal('set_speech_speed'),
    args: z.object({ speed: z.enum(SPEECH_SPEEDS) }),
  }),
  z.object({
    name: z.literal('set_address_term'),
    args: z.object({ addressTerm: z.enum(ALLOWED_ADDRESS_TERMS) }),
  }),
  z.object({
    name: z.literal('fill_field'),
    args: z.object({
      form: z.enum(ALLOWED_FORMS),
      field: z.string().min(1).max(40),
      value: z.string().min(1).max(200),
    }),
  }),
  z.object({
    name: z.literal('open_camera_or_upload'),
    args: z.object({ mode: z.enum(['camera', 'upload']) }),
  }),
  z.object({
    name: z.literal('replay_answer'),
    args: z.object({}).default({}),
  }),
  z.object({
    name: z.literal('read_notifications'),
    args: z.object({ filter: z.enum(['unread', 'all']).default('unread') }),
  }),
  z.object({
    name: z.literal('dismiss_notification'),
    args: z.object({ target: z.enum(['popup', 'latest', 'all']).default('popup') }),
  }),
  z.object({
    name: z.literal('search_diary'),
    args: z.object({
      query: z.string().max(160).default(''),
      crop: z.string().max(40).optional(),
      season: z.string().max(40).optional(),
      type: z
        .enum(['all', 'crop_check', 'remedy', 'crop_advice', 'loss_report', 'weather_warning', 'conversation'])
        .optional(),
    }),
  }),
  z.object({
    name: z.literal('submit_form'),
    args: z.object({
      form: z.enum(['crop_check', 'crop_advice', 'weather_search', 'diary_question', 'loss_report']),
    }),
  }),
  z.object({
    name: z.literal('logout'),
    args: z.object({}).default({}),
  }),
  z.object({
    name: z.literal('undo_last_action'),
    args: z.object({}).default({}),
  }),
]);

export type ValidatedAppAction = z.infer<typeof AppActionSchema>;

export interface ClientAppAction {
  action: ValidatedAppAction;
  requiresConfirmation: boolean;
  confirmationPrompt?: string;
}

/**
 * Strictly validates any model-produced function call against the fixed allow-list.
 * Blocks /localGovt, PIN fields, consent toggles, and safety rule edits.
 */
export function validateModelFunctionCall(
  name: string,
  rawArgs: unknown
): { ok: true; value: ClientAppAction } | { ok: false; reason: string } {
  if (!ALLOWED_ACTION_NAMES.includes(name as AllowedActionName)) {
    return { ok: false, reason: 'disallowed_action_name' };
  }

  const safeArgs = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {};

  // Extra defense: block any string containing localgovt anywhere in args
  const serialized = JSON.stringify(safeArgs).toLowerCase();
  if (serialized.includes('localgovt') || serialized.includes('officer_console') || serialized.includes('/localgovt')) {
    return { ok: false, reason: 'forbidden_route' };
  }

  const parsed = AppActionSchema.safeParse({ name, args: safeArgs });
  if (!parsed.success) {
    return { ok: false, reason: 'invalid_action_args' };
  }

  const action = parsed.data;

  if (action.name === 'fill_field') {
    if (FORBIDDEN_FIELD_PATTERN.test(action.args.field)) {
      return { ok: false, reason: 'forbidden_field' };
    }
    const allowedFields = ALLOWED_FORM_FIELDS[action.args.form];
    if (!allowedFields.includes(action.args.field)) {
      return { ok: false, reason: 'unknown_form_field' };
    }
    action.args.value = standardizeFormField(action.args.form, action.args.field, action.args.value);
  }

  // Always require explicit user confirmation before submitting loss report, sending data, or logging out
  let requiresConfirmation = false;
  let confirmationPrompt: string | undefined;

  if (action.name === 'logout') {
    requiresConfirmation = true;
    confirmationPrompt = 'Do you want to sign out of Avni (Kisan Mitra)?';
  } else if (action.name === 'submit_form' && action.args.form === 'loss_report') {
    requiresConfirmation = true;
    confirmationPrompt = 'Please confirm before reviewing and submitting your crop loss report.';
  } else if (action.name === 'submit_form' && action.args.form === 'crop_check') {
    requiresConfirmation = true;
    confirmationPrompt = 'Do you want me to analyze the selected leaf photo now?';
  }

  return {
    ok: true,
    value: {
      action,
      requiresConfirmation,
      confirmationPrompt,
    },
  };
}

/**
 * Gemini Interactions API tool declarations matching our single fixed allow-list.
 */
export const APP_ACTION_TOOLS = [
  {
    type: 'function' as const,
    name: 'open_tab',
    description: 'Open one of the farmer app tabs or drawers: home, crop_check, crop_advice, weather, diary, notifications, settings, loss_report. Never open officer portals.',
    parameters: {
      type: 'object',
      properties: {
        tab: { type: 'string', enum: [...ACTION_TABS] },
      },
      required: ['tab'],
    },
  },
  {
    type: 'function' as const,
    name: 'go_back',
    description: 'Go back to the previous tab or close an open modal/drawer.',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function' as const,
    name: 'scroll',
    description: 'Scroll the current screen up, down, to top, or to bottom.',
    parameters: {
      type: 'object',
      properties: {
        direction: { type: 'string', enum: [...ALLOWED_SCROLL_DIRS] },
      },
      required: ['direction'],
    },
  },
  {
    type: 'function' as const,
    name: 'change_language',
    description: 'Change the saved app language (hi, en, pa, bn, mr, gu, ta, te, kn, ml, or, ur, as, mai, bho, bgc). Only call this when the farmer explicitly asks to change/save their language.',
    parameters: {
      type: 'object',
      properties: {
        language: { type: 'string', enum: [...ALLOWED_LANGS] },
      },
      required: ['language'],
    },
  },
  {
    type: 'function' as const,
    name: 'change_theme',
    description: 'Switch between light and dark theme, or toggle it.',
    parameters: {
      type: 'object',
      properties: {
        theme: { type: 'string', enum: [...ALLOWED_THEMES] },
      },
      required: ['theme'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_mute',
    description: "Mute or unmute Avni's voice output.",
    parameters: {
      type: 'object',
      properties: {
        muted: { type: 'boolean' },
      },
      required: ['muted'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_speech_speed',
    description: "Change Avni's speech playback speed to slow, normal, or fast.",
    parameters: {
      type: 'object',
      properties: {
        speed: { type: 'string', enum: [...SPEECH_SPEEDS] },
      },
      required: ['speed'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_address_term',
    description: 'Change how Avni addresses the farmer among only the three allowed terms: bhai, behen, or kisan_ji.',
    parameters: {
      type: 'object',
      properties: {
        addressTerm: { type: 'string', enum: [...ALLOWED_ADDRESS_TERMS] },
      },
      required: ['addressTerm'],
    },
  },
  {
    type: 'function' as const,
    name: 'fill_field',
    description: 'Fill one allowed non-sensitive form field. Never fill PIN or consent.',
    parameters: {
      type: 'object',
      properties: {
        form: { type: 'string', enum: [...ALLOWED_FORMS] },
        field: { type: 'string', description: 'Allowed field name for that form (never pin or consent).' },
        value: { type: 'string', description: 'The value to place into the field.' },
      },
      required: ['form', 'field', 'value'],
    },
  },
  {
    type: 'function' as const,
    name: 'open_camera_or_upload',
    description: 'Open Crop Check and guide the farmer to tap the camera or photo upload button.',
    parameters: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['camera', 'upload'] },
      },
      required: ['mode'],
    },
  },
  {
    type: 'function' as const,
    name: 'replay_answer',
    description: 'Replay the last spoken answer aloud.',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function' as const,
    name: 'read_notifications',
    description: 'Open notifications and read unread or all notifications aloud.',
    parameters: {
      type: 'object',
      properties: {
        filter: { type: 'string', enum: ['unread', 'all'] },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'dismiss_notification',
    description: 'Dismiss the popup notification, the latest notification, or mark all as read.',
    parameters: {
      type: 'object',
      properties: {
        target: { type: 'string', enum: ['popup', 'latest', 'all'] },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'search_diary',
    description: 'Open My Diary and filter or ask a search question about saved records.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        crop: { type: 'string' },
        season: { type: 'string' },
        type: {
          type: 'string',
          enum: ['all', 'crop_check', 'remedy', 'crop_advice', 'loss_report', 'weather_warning', 'conversation'],
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'submit_form',
    description: 'Trigger submit on a farmer form (crop_check, crop_advice, weather_search, diary_question, loss_report). Loss reports and crop check analysis always ask confirmation first.',
    parameters: {
      type: 'object',
      properties: {
        form: { type: 'string', enum: ['crop_check', 'crop_advice', 'weather_search', 'diary_question', 'loss_report'] },
      },
      required: ['form'],
    },
  },
  {
    type: 'function' as const,
    name: 'logout',
    description: 'Ask confirmation and then sign out the farmer.',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function' as const,
    name: 'undo_last_action',
    description: 'Undo the last simple reversible app action (such as tab change, theme, language, mute, speech speed, scroll, or filled field).',
    parameters: { type: 'object', properties: {} },
  },
];

export function isUndoCommand(text: string): boolean {
  const cleaned = text.trim().toLowerCase();
  return /^(undo|undo that|undo last|revert|पहिले जैसा|पहले जैसा|वापस करो|अनडू|ਪਹਿਲਾਂ ਵਰਗਾ|ਅੰਡੂ|پہلے جیسا|আগের মতো|पूर्वीसारखे|પહેલાં જેવું)[\s.!।۔]*$/i.test(cleaned);
}
