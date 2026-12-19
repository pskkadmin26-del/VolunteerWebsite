// =====================================================================
//  SITE SETTINGS: the only file you normally need to edit.
//  Everything here is PUBLIC (anyone can read it on GitHub). That is fine:
//  the publishable key only lets people do what the database rules allow.
//  NEVER put the "secret" or "service_role" key in this file or anywhere
//  in this project.
// =====================================================================
export const CONFIG = {
  // Supabase > Project Settings > API (or "Connect")
  SUPABASE_URL: 'https://rffudtprqrxzqnwlybgl.supabase.co',
  // The publishable key starts with "sb_publishable_". Older projects can
  // use the "anon" public key instead.
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_qILJQV-AZZhFgz3pwKIjJw_rBZq9Quc',

  // The website's name: top bar, footer, browser tab. (The tab title and
  // the phone app name are also in index.html and manifest.webmanifest:
  // see CHANGE-NAME-AND-LOGO.md.)
  ORG_NAME: 'PSKK Volunteer',

  // The word for the people who sign up, shown all over the website.
  // Write it in small letters: capitals are added where needed
  // (e.g. 'volunteer' shows as "Volunteer" at the start of a sentence).
  PERSON: 'volunteer',     // one person
  PEOPLE: 'volunteers',    // more than one

  // Logo, shown in the small white square next to the name. Leave as ''
  // to show a heart. To use your logo, put a square picture in the
  // "assets" folder and write e.g. 'assets/logo.png'.
  LOGO_URL: '',

  // Optional CAPTCHA (see SETUP.md, step 4). Only if you turned on
  // Cloudflare Turnstile in Supabase > Authentication > Attack Protection:
  // paste the Turnstile SITE key here (NOT the secret key).
  TURNSTILE_SITE_KEY: '',

  // (The "Need help?" WhatsApp number and email are set on the website:
  // admin menu > Settings.)

  // Shown under the registration consent tick box.
  PRIVACY_NOTE:
    'We use your details only to organise our activities and to contact you. ' +
    'Only our admin team can see them. We never sell or share them. ' +
    'Ask the admin at any time to correct or delete your data.',
};
