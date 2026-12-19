# Handover guide

How to give the website and its accounts to the new owner, with an explanation for every step.

- **You** = the person handing over (you built the website).
- **Boss** = the new owner.
- **The Gmail** = the Gmail account made for the website.

**The goal:** at the end, only the boss's phone can open the accounts, and your phone can't any more.

---

## First: how the 6-digit codes work

Some accounts ask for a 6-digit code after the password. The code comes from an **authenticator app** on a phone.

- The code is **not sent** to the phone. The app makes a new code every 30 seconds **by itself**.
- The app learned how to make the codes **once**, when it scanned a **QR code**. That QR code is like a secret key.
- So to move the codes to the boss's phone, you **don't** send anything from your phone. Instead, the old secret key is switched off, and the account shows a **new QR code**. The boss scans it with **the new phone**. Now only the new phone makes codes that work. The codes on your phone become useless, and you just delete them.
- **Your phone never scans anything.**
- Don't use the app's "transfer" option. It copies the old secret key to the new phone, so your phone would still work too.

The Gmail is a bit different: it can also check that it's really you with an "Is it you?" message on the phone, or a code by SMS. Step 1 explains it.

## Before the day

- **Boss:** install **Google Authenticator** or **Microsoft Authenticator** on the new phone (free, in the Play Store or App Store). The website's owner login only accepts codes from an app like this.
- **Both:** meet in person, with the boss's computer, both phones, paper and a pen. It takes about an hour.
- **Never** send a password or a code by WhatsApp, SMS, email or chat. Messages stay in phones and chats, and anyone who sees them later could use them. Say them aloud, or write them on paper. If you can't meet, do it on a phone call and read each code aloud: a code changes every 30 seconds, so it's useless afterwards.
- **Order:** the Gmail first, because whoever controls the Gmail can reset the passwords of all the other accounts. Then GitHub, Supabase and the website.

---

## Step 1. The Gmail

**What this step does:** right now the Gmail trusts **your** phone. Your phone answers "Is it you?", gets the SMS codes, and can recover the account. In this step the boss makes the Gmail trust **their** phone instead, changes the password, and signs your phone out.

The Gmail doesn't need the authenticator app. 2-Step Verification with the boss's phone is enough.

1. **Boss:** on the computer, sign in at **myaccount.google.com** with the Gmail.
   **You:** Google asks your phone "Is it you?" (or asks for a code), because your phone is still the trusted one. Answer yes. It's the last time.
2. **Boss:** open **Security & sign-in** → **2-Step Verification**. This page decides what Google asks for after the password.
   - **Phone number:** change it to the boss's number, so the SMS codes go to the boss.
   - **Authenticator:** if there is one, it's on your phone. Delete it (or change it to the boss's phone), so your phone can't make Gmail codes any more.
   - **Backup codes:** **Get new codes** and write them on the paper. They are for emergencies, if the boss's phone is lost. Getting new ones cancels any old ones.
   - If 2-Step Verification is off, turn it on with the boss's phone number.
3. **Boss:** go back to **Security & sign-in**. These settings decide who can get the account back if the password is forgotten:
   - **Recovery phone:** the boss's number.
   - **Recovery email:** the boss's own email.
   - **Passkeys and security keys:** delete any that are yours. A passkey lets a phone sign in without the password.
   - **Password:** change it, so only the boss knows it.
4. **Boss:** sign in to the Gmail on the new phone (Gmail app), so the "Is it you?" messages come to the boss's phone. (Or skip this: Google can send an SMS code to the boss's number instead.)
5. **Boss:** **Your devices** → **Manage all devices** → tap your phone and your computer → **Sign out**. Your phone may stay signed in even after the password change, so this makes sure it's out.
6. **You:** remove the Gmail from your phone, so nothing of it stays there:
   - **Android:** **Settings** → **Accounts** (or **Passwords & accounts**) → the Gmail → **Remove account**.
   - **iPhone:** Gmail app → profile picture → **Manage accounts on this device** → **Remove from this device**.

Good to know:
- For up to 7 days, Google may still send codes to your old number. Just ignore them.
- If Google says a change isn't allowed yet (it doesn't trust the new computer yet), make that change on your phone while you sit together, or try again a few days later.

## Step 2. GitHub

**What this step does:** GitHub keeps the website's code and publishes the website. The boss takes over the login and moves the 6-digit codes to their phone, with a new QR code.

1. **Boss:** sign in at **github.com**.
   **You:** if it asks for a code, read it from your app. It's the last time.
2. **Boss:** profile picture → **Settings** → **Password and authentication**:
   - **Change password**, so only the boss knows it.
   - **Authenticator app** → **Edit**. GitHub shows a **new QR code**. Scan it with **the new phone**, type the code and click **Save**. From that moment, your phone's GitHub codes stop working. (Until Save, the old codes still work, so nothing breaks halfway.)
   - If two-factor is off: **Enable two-factor authentication** with the boss's phone.
   - **Recovery codes** → **View** → **Generate new recovery codes**, and write them down. They are the emergency way in if the boss's phone is lost. New ones cancel the old ones.
3. **Boss:** **Settings** → **Sessions**: revoke everything except this computer. This signs your phone and computer out of GitHub.
4. **Boss:** **Settings** → **Emails**: only the Gmail should be there, because GitHub sends its codes and warnings to these addresses.
5. **Boss:** **Settings** → **Applications**: **Claude** is the AI assistant you used to build the website. It can still change the website for you. Keep it if you'll keep helping. If not, remove it (then Claude can't change the website any more).
6. **You:** sign out of GitHub on your phone and computer.

Also check (optional): **Passkeys**, **SSH and GPG keys**, **Developer settings** → **Personal access tokens**, and the repository's **Settings** → **Collaborators**. These are other ways into the account or the code. Delete anything you don't know.

## Step 3. Supabase

**What this step does:** Supabase holds the database: the volunteers, lessons and quizzes. Same idea as GitHub: the boss takes over the login and scans a new QR code with their phone.

1. **Boss:** sign in at **supabase.com/dashboard** the way you always do (**Continue with GitHub**, or the Gmail and its password). If you sign in with GitHub, step 2 already protects Supabase too.
   **You:** if it asks for a code, read it from your app.
2. **Boss:** profile picture → **Account settings** → **Security**:
   - **Change password** (only if you sign in with the Gmail and a password).
   - **Add MFA method:** Supabase shows a new QR code. Scan it with **the new phone** and type the code. Then remove yours, so your phone's codes stop working. (Supabase allows 2 apps. If there are already 2, remove yours first.)
   - **Recovery codes:** make new ones and write them down. If the boss's phone and these codes are both lost, **Supabase can't give the account back**.
3. **Boss:** open the organization's **Team** page. Only the right people should be there, because everyone listed can open the database.
4. **You:** sign out of Supabase on your phone and computer.

---

## Step 4. The website's owner login

**What this step does:** the website has one **owner** (the super admin), who must type a 6-digit code at every login. Here you make sure the owner login belongs to the boss, and that its codes come from the boss's phone.

Choose **one** option. Not sure which email is the owner now? In Supabase **SQL Editor**, run:
`select email from public.profiles where role = 'owner';`

### Option A: keep the current email

Use this if the owner login already uses **the Gmail** you're handing over. If it uses your own email, use Option B: the boss can't read your inbox, and you could still reset the password.

The login stays the same. Only the phone with the codes changes.

1. **Boss:** in Supabase, open **SQL Editor** → **+** (new query). Paste this, put the Gmail address in place of `pskk@example.com`, and click **Run**:

   ```sql
   delete from auth.mfa_factors
   where user_id = (
     select id from auth.users
     where email = 'pskk@example.com'
   );
   ```

   **What it does:** it switches off the old secret key, the one your phone scanned. Your phone's website codes stop working at once, and at the next login the website shows a new QR code.
2. **Boss:** on the website: **Log in** → **Forgot your password?** → type the Gmail → open the email → choose a new password. You know the old password; now only the boss knows the new one. (Do this before point 3. No email? See "If something goes wrong".)
3. **Boss:** log in on the website. Because the old key is switched off, the website shows **set up two-factor login** with a new QR code. Scan it with **the new phone** and type the 6-digit code. From now on, only the boss's phone works.
4. **You:** delete the website's entry from your authenticator app. It doesn't work any more anyway.

### Option B: a new email

The boss makes a new login, and you pass the owner role to it.

1. **Boss:** on the website, **Register** with the new email, like a new volunteer. (If sign-ups are closed, open them first: admin menu → **Settings** → **Sign-ups**.)
2. **Boss:** in Supabase, open **SQL Editor** → **+** (new query). Paste this, put the new email in place of `new@example.com`, and click **Run**:

   ```sql
   update public.profiles
   set role = 'admin', title = 'Admin'
   where role = 'owner';

   update public.profiles
   set role = 'owner',
       status = 'active'
   where email = 'new@example.com';
   ```

   **What it does:** the first part turns the old owner (you) into a helper admin. The second part makes the new email the owner. The order matters, because the website allows only one owner.
3. **Boss:** log in on the website with the new email. The new owner has no codes yet, so the website shows **set up two-factor login** with a QR code. Scan it with **the new phone** and type the 6-digit code.
4. Your old login is now a helper admin, so you can still help. If you stop helping, the boss removes it: admin menu → **Admin team** → **Remove admin**.

### After either option

- **Boss:** the admin menu now shows **Admin team**. Only the owner sees it, so this proves it worked.
- **Boss:** admin menu → **Settings** → **"Need help?" contact**: put the boss's or PSKK's WhatsApp number and email. Volunteers see it on every page.
- **Boss:** admin menu → **Links & files**: if a link opens a file in your own Google Drive, move the file to the Gmail's Drive and change the link. Otherwise the file still belongs to you.

---

## Step 5. Check together

**What this step does:** it proves the boss can get in alone, before you delete anything.

1. **Boss:** sign out and back in to the Gmail, GitHub, Supabase and the website, using **only the boss's phone**.
2. **Boss:** keep the paper with the backup and recovery codes somewhere safe, like a locked drawer. Not as a photo on the phone: if the phone is lost, the codes would be lost with it.

## Step 6. You: clean up

**What this step does:** it removes the accounts from your phone and computer. Only do it after step 5 works.

1. Delete the Gmail, GitHub, Supabase and website entries from your authenticator app. They don't work any more.
2. Make sure the Gmail is gone from your phone.
3. Delete saved passwords for these accounts (Google Password Manager, Samsung Pass or iCloud Keychain).
4. Delete old codes and any screenshots of them.
5. Delete any volunteer CSV files you downloaded. They hold personal data (PDPA).

---

## Step 7. After the handover: finish the setup

The boss can do these later, with your help.

1. **Email sending with Gmail.** Right now, Supabase's own email only reaches the Supabase team, so volunteers would never get the "Forgot password" or "Confirm your email" emails. Connecting the Gmail fixes this.
   1. Go to **myaccount.google.com/apppasswords** → name it `Supabase` → **Create**. Copy the 16-letter password: Google shows it only once. This is a special password just for Supabase, so Supabase never needs the real Gmail password. It only works while 2-Step Verification is on (step 1).
   2. Supabase → **Authentication** → **Emails** → **SMTP Settings** → turn on **Enable custom SMTP**:
      - Sender email: the Gmail
      - Sender name: `PSKK Volunteer`
      - Host: `smtp.gmail.com`
      - Port: `465`
      - Username: the Gmail
      - Password: the 16-letter password, without spaces

      Then **Save**.
   3. Test it: on the website, **Forgot your password?** with a test account. Check Spam too.
   4. Turn **Confirm email** back on: **Authentication** → **Sign In / Providers** → **Email**. It makes every volunteer prove their email is real.

   ⚠️ If the Gmail password changes, Google cancels the app password and the emails stop. Make a new app password and paste it into Supabase again.
2. **CAPTCHA:** it stops robots from creating fake accounts. Follow [SETUP.md](SETUP.md), step 4, and make the Cloudflare account with the Gmail.
3. **Test** everything with a test account: [SECURITY-CHECKLIST.md](SECURITY-CHECKLIST.md).
4. **Delete the test accounts,** so only real people are left: Supabase → **Authentication** → **Users** → the account → **Delete user**.
5. **Share the website link** with your volunteers.
6. **Check the Gmail every week.** Supabase sends its warnings there, for example "your project will be paused" after a week with no activity. See "Keeping it running" in [SETUP.md](SETUP.md).

---

## If something goes wrong

- **No "Forgot password" email (Option A, point 2):** carry on with the rest. Without the boss's phone, the old password can't open the admin pages. After email sending works (step 7), run the Option A line again, use **Forgot your password?**, then log in and scan the new QR code.
- **A code is refused:** the codes depend on the time, so the phone's clock must be right. **Settings** → **Date & time** → set it automatically.
- **Google won't allow a change yet:** make it on your phone while you sit together, or try again a few days later.
- **The boss loses their phone:**
  - Gmail, GitHub, Supabase: sign in with a backup or recovery code from the paper, then set up the new phone.
  - Website: run the Option A line with the owner's email, then log in and scan the new QR code.
