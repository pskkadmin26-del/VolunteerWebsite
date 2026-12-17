// =====================================================================
//  SITE SETTINGS: the only file you normally need to edit.
//  Everything here is PUBLIC (anyone can read it on GitHub). That is fine:
//  the publishable key only lets people do what the database rules allow.
//  NEVER put the "secret" or "service_role" key in this file or anywhere
//  in this project.
// =====================================================================
export const CONFIG = {
  // Supabase > Project Settings > API (or "Connect")
  SUPABASE_URL: 'https://takcanvxtpkvehykmztw.supabase.co',
  // The publishable key starts with "sb_publishable_". Older projects can
  // use the "anon" public key instead.
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_6_0zyNo9GV0eGwSLqoKQQw_FfPnRgwp',

  ORG_NAME: '[YOUR ORGANISATION NAME]',

  // Logo: leave as '' to show ORG_NAME as a text logo. To use an image,
  // put the file in the "assets" folder and write e.g. 'assets/logo.png'.
  LOGO_URL: '',

  // Optional CAPTCHA (see SETUP.md, step 4). Only if you turned on
  // Cloudflare Turnstile in Supabase > Authentication > Attack Protection:
  // paste the Turnstile SITE key here (NOT the secret key).
  TURNSTILE_SITE_KEY: '',

  // Optional contact details shown in the footer of every page.
  // Leave as '' to hide them.
  // WhatsApp: full number with country code, digits only, e.g. '60123456789'.
  CONTACT_WHATSAPP: '',
  // Email: shown as plain text, e.g. 'hello@example.org'.
  CONTACT_EMAIL: '',

  // Shown under the registration consent tick box.
  PRIVACY_NOTE:
    'We use your details only to organise volunteer activities and to contact you. ' +
    'Only our admin team can see them. We never sell or share them. ' +
    'Ask the admin at any time to correct or delete your data.',
};
