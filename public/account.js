const trigger = document.querySelector("[data-account-trigger]");
const avatar = trigger.querySelector("img");
const triggerLabel = trigger.querySelector("span");
const dialog = document.createElement("dialog");
dialog.className = "account-dialog";
dialog.id = "account-dialog";
dialog.setAttribute("aria-labelledby", "account-title");
dialog.innerHTML = `
  <button type="button" class="account-close" aria-label="Close account">×</button>
  <img class="account-image" src="/assets/app-icon.svg" alt="" width="52" height="52">
  <h2 id="account-title" tabindex="-1">Sign in to syntaX</h2>
  <p class="account-description">Sign in with Google or keep using the workspace as a guest.</p>
  <p class="account-email" hidden></p>
  <a class="account-projects" href="/projects" hidden>My Projects</a>
  <button class="account-action" type="button" disabled>Continue with Google</button>
  <p class="account-status" role="status"></p>
`;
document.body.append(dialog);
trigger.setAttribute("aria-controls", dialog.id);

const title = dialog.querySelector("h2");
const profile = dialog.querySelector(".account-image");
const description = dialog.querySelector(".account-description");
const email = dialog.querySelector(".account-email");
const action = dialog.querySelector(".account-action");
const status = dialog.querySelector(".account-status");
let auth;
let sdk;
let user;
let busy = false;
let ready = false;

function renderAccount() {
  const name = user?.displayName || user?.email || "Signed-in user";
  const photo = user?.photoURL?.startsWith("https://") ? user.photoURL : "";
  if (photo) avatar.src = photo;
  else avatar.removeAttribute("src");
  avatar.hidden = !user;
  if (user && !photo) avatar.src = "/assets/app-icon.svg";
  triggerLabel.textContent = user ? "Account" : "Sign in";
  trigger.setAttribute("aria-label", user ? "Account for " + name : "Sign in");
  profile.src = photo || "/assets/app-icon.svg";
  title.textContent = user ? name : "Sign in to syntaX";
  description.hidden = Boolean(user);
  email.textContent = user?.email && user.email !== name ? user.email : "";
  email.hidden = !email.textContent;
  dialog.querySelector(".account-projects").hidden = !user;
  action.textContent = user ? "Sign out" : "Continue with Google";
  action.disabled = !ready || busy;
}

avatar.addEventListener("error", () => {
  if (avatar.getAttribute("src") !== "/assets/app-icon.svg") avatar.src = "/assets/app-icon.svg";
});
profile.addEventListener("error", () => {
  if (profile.getAttribute("src") !== "/assets/app-icon.svg") profile.src = "/assets/app-icon.svg";
});

export function openAccountDialog() {
  dialog.showModal();
  title.focus();
}
trigger.addEventListener("click", openAccountDialog);
dialog.querySelector(".account-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => trigger.focus({ preventScroll: true }));

action.addEventListener("click", async () => {
  if (!ready || busy) return;
  const signingOut = Boolean(user);
  busy = true;
  renderAccount();
  status.textContent = signingOut ? "Signing out…" : "Waiting for Google…";
  try {
    if (signingOut) await sdk.signOut(auth);
    else await sdk.signInWithPopup(auth, new sdk.GoogleAuthProvider());
    status.textContent = "";
    dialog.close();
  } catch (error) {
    const messages = {
      "auth/popup-closed-by-user": "The Google window was closed. You can try again.",
      "auth/popup-blocked": "Allow pop-ups for this site, then try again.",
      "auth/unauthorized-domain": "Google sign-in needs this site to be added to Firebase’s authorized domains.",
      "auth/operation-not-allowed": "The Google provider needs to be enabled in Firebase Authentication.",
      "auth/network-request-failed": "Check your connection and try again.",
    };
    status.textContent = Object.hasOwn(messages, error?.code) ? messages[error.code] :
      signingOut ? "Couldn’t sign out. Try again." : "Couldn’t sign in with Google. Try again.";
  } finally {
    busy = false;
    renderAccount();
    if (dialog.open) action.focus();
  }
});

async function initializeAccount() {
  status.textContent = "Checking sign-in availability…";
  try {
    const response = await fetch("/api/auth-config");
    if (!response.ok) throw new Error("Configuration unavailable");
    const { config } = await response.json();
    if (!config) {
      status.textContent = "Google sign-in hasn’t been configured yet.";
      return;
    }

    const [app, authentication] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
    ]);
    sdk = authentication;
    auth = sdk.getAuth(app.initializeApp(config));
    await auth.authStateReady();
    sdk.onAuthStateChanged(auth, (account) => {
      user = account;
      ready = true;
      renderAccount();
      if (!busy) status.textContent = "";
    });
  } catch {
    status.textContent = "Google sign-in is unavailable. You can still use the workspace.";
  }
}

const initialization = initializeAccount();

export async function workspaceAuth() {
  await initialization;
  return auth;
}

// Subscribe after Firebase restores the session, including later account switches.
export async function observeWorkspaceAccount(callback) {
  await initialization;
  if (!auth || !sdk) return callback(null, null);
  sdk.onAuthStateChanged(auth, owner => callback(auth, owner));
}
