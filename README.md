# My Helper- Solution to an Everyday Problem 
A simulation of a service that lets you control your forgotten or missplaced phone with one text message from any other phone. 

# Purpose 
MyHelper addresses the everyday problem of losing or misplacing your phone. If you leave it at home or it's stuck on silent, you can find it, ring it, lock it, or look up a contact's number, without needing internet on your phone.

# Features
Texts use the format `[password] [command]`, sent to your own number. Commands are not case-sensitive, but the password is.

- `LOCATE`: replies with the phone's live location, or its last known location if it is off
- `SOUND ON`: switches the phone from silent to normal so you can call it and hear it ring
- `LOCK`: locks the phone remotely (your usual PIN unlocks it)
- `CONTACT <name>`: replies with the contact's number (up to 3 matches)

Other features:
- Registration with a password, plus a "Fill sample" shortcut for Owner and Admin logins
- A reply SMS for every request, sent to the phone you texted from
- A generic "Invalid details" reply for a wrong password or unknown command, with failed attempts logged in History
- A daily request limit per phone to prevent abuse

# How to try it 
Open the cite link " https://cynthiacgr.github.io/my-helper/ "
2. Go to **Register**, click the sample button, then confirm and create the account. (The account isn't created until you submit the form.)
3. Log in as the Owner or Admin.
4. Open the **Simulator**. Keep the owner's registered phone in **To** and enter a different fictional number in **From** to model a borrowed phone.
5. Send `Helper#2026 LOCATE` (or another command) and read the reply in the conversation panel.
6. Use the demo controls to move the phone, set it back to silent, or reset the daily request count.

# Data and Simulations 
- Everything runs in the browser. Phones, places, contacts and locations are fictional.
- Messages and account data stay in your browser. Nothing is sent to a server.
- No real SMS is sent, and the site never accesses a real phone's GPS, ringer or lock screen.
- The demo controls only change the simulated phone, so you can test cases like a moved phone or a reached daily limit.
- The **Account** tab (Owner) and the **Dashboard** tab (Admin) store the demo data.

# Limitations
- This is a simulation, not a working product. It can't locate, ring or lock a real phone.
- The service would need to be installed and registered on a phone before it goes missing.
- Data is stored only in your browser, so clearing site data removes the account.
- SMS delivery issues (wrong number, undelivered message) are not simulated beyond what the Commands page describes.

# Admin Page
MyHelper also has an Admin login with its own Home,Commands, and Dashboard tabs. If an owner forgets their password or needs account information, an administrator can help from the Dashboard. As with the rest of the demo, all admin data is fictional and stays in your browser.
