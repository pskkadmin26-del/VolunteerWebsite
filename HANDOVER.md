# Handover guide: giving the website to its new owner

Use this guide when the person who set up the website (**the builder**) hands it over to the person who will be in charge of it (**the new owner**, for example your manager).

When you finish:
- the new owner has every password, and **their phone** makes every 6-digit code;
- the builder's phone has **no codes** for these accounts, is **signed out** of them, and gets **no messages** for them;
- the builder can stay on the website as a helper admin, if the new owner wants.

**The steps:** 1. Gmail · 2. GitHub · 3. Supabase · 4. Website owner login · 5. Check the new codes · 6. Builder clean-up · 7. Finish the setup

---

## What is handed over

1. **The PSKK Gmail**: the email used for all the other accounts. Whoever controls it can reset their passwords, so it goes first.
2. **GitHub** (`pskkadmin26-del`): keeps the website's code and publishes the site.
3. **Supabase**: the database (volunteers, lessons, quizzes) and the logins.
4. **The website's owner login**: the one super admin on the site.

## Rules for the handover

- **Meet in person** and work on the **new owner's computer**. It takes about an hour. (The Supabase SQL Editor in step 4 is hard to use on a phone.)
- **Never send a password or a code** by WhatsApp, SMS, email or chat. Say it aloud, or write it on paper and hand it over.
- Can't meet? Use a phone or video call: the builder reads each 6-digit code aloud while the new owner types it. A code changes every 30 seconds.
- Right now the codes are on the **builder's phone**. The builder uses them **one last time** to let the new owner sign in. Then the new owner moves the codes to **their own phone** straight away.
- The builder deletes nothing from their phone until step 6, when the new owner's own codes are known to work.

## Before you start

New owner:
- [ ] Install an authenticator app on your phone: **Google Authenticator** or **Microsoft Authenticator** (free, in the Play Store or App Store).
- [ ] Choose a new strong password for each account: long, and not used anywhere else.

Builder:
- [ ] Bring your phone. It has the codes.

Both:
- [ ] Paper and a pen for the backup codes. Keep the paper somewhere safe, like a locked drawer, never as a photo on a phone.

---

## Step 1. The PSKK Gmail

On the new owner's computer:

1. Go to **myaccount.google.com** and sign in with the PSKK Gmail and its current password. If Google asks for a code, or shows "Is it you?" on a phone, the **builder** answers it on their phone.
2. Open **Security & sign-in**. If you can't find a setting below, type its name in the search bar at the top.
3. Open **2-Step Verification**:
   - **If it is on:** open **Authenticator** → **Change authenticator app**. Scan the QR code with the **new owner's** authenticator app and type the code it shows. The builder's codes stop working.
     Then, under **Phone number**, replace the builder's number with the new owner's.
   - **If it is off:** turn it on, with the new owner's phone number and authenticator app.
4. Still in 2-Step Verification: **Backup codes** → **Get new codes**. The old codes stop working. Write the new ones on the paper.
5. Back in **Security & sign-in**, under **How you sign in to Google**:
   - **Recovery phone:** change it to the new owner's number.
   - **Recovery email:** change it to the new owner's own email, not the builder's.
   - **Passkeys and security keys:** delete any the builder made. (Passkeys that the builder's Android phone made by itself stop working after you sign that phone out in point 6.)
   - **Password:** change it to the new owner's new password.
6. **Your devices** → **Manage all devices**: tap each device that isn't the new owner's (the builder's phone and computer) → **Sign out**. If the same name shows more than once, sign out of each one.
7. **Builder, on your phone:** remove the PSKK Gmail from the phone.
   - **Android:** Settings → **Accounts** (or **Passwords & accounts**; on Samsung: **Accounts and backup** → **Manage accounts**) → the PSKK Gmail → **Remove account**.
   - **iPhone:** Gmail app → your profile picture → **Manage accounts on this device** → **Remove from this device**.
   - If you signed in to Chrome or any other app with the PSKK Gmail, sign out there too.

Good to know:
- For up to 7 days, Google may still send codes to the old recovery phone or email. Builder: don't use them; tell the new owner.
- If Google says you can't make a change yet (it doesn't trust the new computer yet), make that change on the builder's phone while you sit together, or try again a few days later.

## Step 2. GitHub

On the new owner's computer:

1. Go to **github.com** → **Sign in** with the PSKK GitHub account. If it asks for a two-factor code, the builder reads it from their phone. If GitHub emails a code, it goes to the PSKK Gmail, which the new owner now has.
2. Profile picture (top right) → **Settings** → **Password and authentication**:
   - **Change password.**
   - Under **Two-factor methods**, next to **Authenticator app**, click **Edit**. Scan with the new owner's app, type the code and click **Save**. (The builder's codes keep working until you click Save.)
   - If **SMS/Text message** is there with the builder's number: **Edit** → the new owner's number.
   - If two-factor is **off**: **Enable two-factor authentication** and follow the steps with the new owner's phone.
   - **Recovery codes** → **View** → **Generate new recovery codes**. Download or print them and keep them with the paper. The old ones stop working.
   - **Passkeys** and **Security keys**: delete any the builder made.
3. **Emails:** the primary email must be the PSKK Gmail. Remove any other email that isn't PSKK's.
4. **Sessions:** revoke every session that isn't this computer. Revoking the builder's **GitHub Mobile** session also stops the GitHub app on their phone from approving sign-ins.
5. **Applications:** if you see **Claude** under **Installed GitHub Apps** or **Authorized GitHub Apps**, that is the AI assistant the builder used to make the website. It lets the builder keep making changes with it. Keep it while the builder still helps. To stop it: Installed GitHub Apps → Claude → **Configure** → **Uninstall**, and Authorized GitHub Apps → Claude → **Revoke**.
6. **SSH and GPG keys**, and **Developer settings** → **Personal access tokens**: delete anything you don't recognise.
7. Open the **VolunteerWebsite** repository → **Settings** → **Collaborators**: only people who should change the website.

## Step 3. Supabase

On the new owner's computer:

1. Go to **supabase.com/dashboard** and sign in the same way the builder always did:
   - **Continue with GitHub**: this uses the GitHub account from step 2;
   - or the PSKK Gmail and its password. If it asks for a code, the builder reads it from their phone.
2. Your profile picture → **Account settings** → **Security**:
   - Under **Sign-in methods**: if **Email** is listed, click **Change password**. If you see **Add a password for email sign-in**, add one: it is a second way in if GitHub ever has a problem.
   - **Two-factor (MFA):** **Add MFA method** → scan with the new owner's app → type the code. Then **remove** the builder's app. (Supabase allows 2 apps. If there are already 2, remove one of the builder's first.)
   - **Recovery codes:** make new ones and write them on the paper. The old ones stop working. **Supabase cannot give the account back if all phones and codes are lost.**
3. **Account settings** → **Access Tokens**: delete any you don't recognise.
4. Open your organization → **Team**: only the right people should be there.
5. Optional: **Reset database password** (in the project's database settings). The website doesn't use this password, so nothing breaks. Keep the new one safe: it is only needed for full backups.

## Step 4. The website's owner login

The owner login should use the **PSKK Gmail**, so it stays with PSKK even when people change. Its codes must come from the new owner's phone.

In Supabase, open **SQL Editor**, click **+** for a new query, paste one block at a time and click **Run**. In every block, replace `pskk@example.com` with the PSKK Gmail address, in small letters.

**4.1 Who is the owner now?**

```sql
select email, role, status
from public.profiles
where role in ('owner', 'admin')
   or email = 'pskk@example.com';
```

**4.2 Is the PSKK Gmail in the list?** If not, the new owner registers on the website with the PSKK Gmail, like a new volunteer. Then run 4.1 again. (If the website says sign-ups are closed, the builder opens them: admin menu → **Settings** → **Sign-ups**.)

**4.3 If the PSKK Gmail is not the owner yet,** move the owner role. Run both parts together, in this order:

```sql
update public.profiles
set role = 'admin', title = 'Admin'
where role = 'owner';

update public.profiles
set role = 'owner', status = 'active'
where email = 'pskk@example.com';
```

The old owner becomes a helper admin. Run 4.1 again: the PSKK Gmail should now say `owner`.

**4.4 Clear the old two-factor codes** (the builder's phone may have them):

```sql
delete from auth.mfa_factors
where user_id = (
  select id from auth.users
  where email = 'pskk@example.com'
);
```

**4.5 New password.** Skip this if the new owner registered in 4.2 and chose the password themselves. On the website: **Log in** → **Forgot your password?** → type the PSKK Gmail. Open the email in the PSKK Gmail and choose a new password. No email? Check Spam, then see "If something goes wrong" at the end.

**4.6 Set up two-factor login on the new owner's phone.** Log in on the website with the PSKK Gmail. The site asks you to set up two-factor login: open the authenticator app, scan the QR code and type the 6-digit code. The admin pages open after this.

**4.7 On the website (admin menu):**
- **Admin team** is there, so you are the owner. The builder shows as a helper admin. To remove them: **Remove admin**.
- **Settings** → **"Need help?" contact**: change the WhatsApp number and email to the new owner's or PSKK's.
- **Links & files**: if a link opens a file in the builder's own Google Drive, move or copy the file to the PSKK Gmail's Drive and change the link.

## Step 5. Check the new owner's codes (together)

- [ ] The new owner signs out and back in to the PSKK Gmail, GitHub, Supabase and the website, using codes from **their own** phone.
- [ ] The new backup codes (Gmail) and recovery codes (GitHub, Supabase) are on paper, in a safe place.

## Step 6. Builder: clean up

Only after step 5 works:

- [ ] In your authenticator app, delete the entries for the PSKK Gmail, GitHub, Supabase and the website.
- [ ] Check that the PSKK Gmail is gone from your phone (step 1, point 7).
- [ ] Sign out of GitHub (the website and the GitHub Mobile app) and Supabase on your phone and computer.
- [ ] Delete saved passwords for these accounts from your phone and browser (for example Google Password Manager, Samsung Pass or iCloud Keychain).
- [ ] Delete old backup codes, recovery codes and any screenshots of them.
- [ ] Delete any volunteer CSV files you downloaded. They hold personal data (PDPA).
- [ ] Last check, together: Google's **Your devices** and GitHub's **Sessions** show only the new owner's devices.

## Step 7. Finish the setup (after the handover)

The new owner can do these later, with the builder's help if needed.

**7.1 Email sending with Gmail.** Without it, volunteers never get the "Forgot password" or "Confirm your email" emails.
1. 2-Step Verification must be on for the PSKK Gmail (step 1).
2. Go to **myaccount.google.com/apppasswords**. App name: `Supabase` → **Create**. Google shows a 16-letter password only **once**.
3. Supabase → **Authentication** → **Emails** → **SMTP Settings** → turn on **Enable custom SMTP**:
   - Sender email: the PSKK Gmail
   - Sender name: `PSKK Volunteer`
   - Host: `smtp.gmail.com`
   - Port: `465`
   - Username: the PSKK Gmail (the full address)
   - Password: the 16-letter app password, without spaces

   Then **Save**.
4. Supabase → **Authentication** → **Rate Limits**: raise the email limit if many volunteers may register on the same day ([SETUP.md](SETUP.md), step 3b).
5. Test it: on the website, **Forgot your password?** with a test account whose email is not the PSKK Gmail. Check Spam too.
6. Turn **Confirm email** back on: **Authentication** → **Sign In / Providers** → **Email** ([SETUP.md](SETUP.md), step 3c).

⚠️ Changing the Gmail password cancels the app password, and the emails stop. After every Gmail password change, make a new app password and paste it into Supabase.

**7.2 CAPTCHA** against robot sign-ups: [SETUP.md](SETUP.md), step 4. Create the Cloudflare account with the PSKK Gmail, and turn on its two-factor login with the new owner's phone.

**7.3 Test** everything with a test account: [SECURITY-CHECKLIST.md](SECURITY-CHECKLIST.md).

**7.4 Delete the test accounts:** Supabase → **Authentication** → **Users** → the test account → **Delete user**.

**7.5 Share the website link** with your volunteers.

**7.6 Keep it running:** read "Keeping it running" in [SETUP.md](SETUP.md). Supabase sends its warnings (for example "your project will be paused") to the PSKK Gmail, so check that inbox every week.

---

## If something goes wrong

- **No "Forgot password" email in step 4.5.** Before step 7.1, Supabase's built-in email may not reach it. That's OK for now: without a code from the new owner's phone, the old password can't open the admin pages. After step 7.1, run 4.4 again, use **Forgot your password?**, then log in and set up two-factor login again (4.6).
- **Google won't allow a change yet:** make it on the builder's phone while you sit together, or try again a few days later.
- **A code is refused:** the phone's clock must be right. Phone **Settings** → **Date & time** → set it automatically.
- **The new owner loses their phone:**
  - Gmail: sign in with a backup code, then **Change authenticator app**.
  - GitHub: sign in with a recovery code, then set up the new phone.
  - Supabase: on the code screen, **Unable to sign in?** → use a recovery code.
  - Website: [SETUP.md](SETUP.md) → "Lost your authenticator phone?".
