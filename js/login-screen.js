// js/login-screen.js
// The sign-in screen: the form (email, password, the eye that shows the password), the keyboard handling so the form stays in
// view on a phone, and taking the screen away once signed in. cloud-sync.js hands it Firebase's auth with setUpLoginScreen(auth);
// who is signed in (and when the screen comes back) stays in cloud-sync.js.

import { signInWithEmailAndPassword } from "../vendor/firebase-13.5.0.js";
import { tapFeedback } from "./ui.js?v=c0efbc8f";

const loginScreen = document.getElementById("login-screen");
const loginForm = document.getElementById("login-form");
const loginEmail = document.getElementById("login-email");
const loginPassword = document.getElementById("login-password");
const loginError = document.getElementById("login-error");
const loginSubmit = document.getElementById("login-submit");
const LOGIN_LABEL = loginSubmit.textContent;
const LOGIN_ERRORS = {
  wrong: "Wrong email or password",
  offline: "No internet connection. Try again in a moment",
  error: "Something went wrong. Please try again",
};

/** Takes the sign-in screen away, gently, and lets the intro carry on under it. */
function unlock() {
  if (!document.documentElement.dataset.auth) return;
  loginScreen.classList.add("is-leaving");
  loginScreen.addEventListener(
    "animationend",
    () => {
      delete document.documentElement.dataset.auth;
      loginScreen.classList.remove("is-leaving");
    },
    { once: true },
  );
}

// The keyboard: the screen is always as tall as what the keyboard leaves, whether the browser shrinks the page for it
// or lays it over the page, and while it is up the top becomes a band with the names (.is-typing, login.css). On a
// phone too short even for that, the labels go (.is-tight) so the button still shows above the keyboard.
let fullHeight = window.innerHeight;
function syncKeyboard() {
  const visible = Math.min(window.innerHeight, window.visualViewport?.height ?? window.innerHeight);
  const focused = loginScreen.contains(document.activeElement) && document.activeElement !== loginScreen;
  if (!focused) fullHeight = Math.max(window.innerHeight, visible);
  const typing = focused && visible < fullHeight * 0.85;
  loginScreen.style.setProperty("--login-visible", `${Math.round(visible)}px`);
  loginScreen.classList.toggle("is-typing", typing);
  loginScreen.classList.remove("is-tight");
  // The form's bottom below the screen's: not even the band fits, so the labels make room
  const form = loginForm.getBoundingClientRect();
  if (typing && form.bottom > visible + 1) loginScreen.classList.add("is-tight");
  loginScreen.scrollTop = 0;
}
window.visualViewport?.addEventListener("resize", syncKeyboard);
window.addEventListener("resize", syncKeyboard);
loginForm.addEventListener("focusout", () => setTimeout(syncKeyboard, 100));
loginForm.addEventListener("focusin", () => setTimeout(syncKeyboard, 300));
syncKeyboard();

// The eye shows the password while it is pressed in, and hides it again
const loginEye = document.getElementById("login-eye");
loginEye.addEventListener("click", () => {
  const show = loginPassword.type === "password";
  loginPassword.type = show ? "text" : "password";
  loginEye.setAttribute("aria-pressed", String(show));
  loginEye.setAttribute("aria-label", show ? "Hide password" : "Show password");
});

// Typing in the form must not reach the intro, where Enter and Space open the story
loginForm.addEventListener("keydown", (event) => event.stopPropagation());

/** Makes the form sign in with Firebase's auth. Called once by cloud-sync.js. */
export function setUpLoginScreen(auth) {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = loginEmail.value.trim();
    if (!email) return loginEmail.focus();
    if (!loginPassword.value) return loginPassword.focus();
    tapFeedback();
    loginSubmit.disabled = true;
    loginSubmit.textContent = "Signing in…";
    loginError.textContent = "";
    try {
      await signInWithEmailAndPassword(auth, email, loginPassword.value);
      loginPassword.value = "";
      unlock();
    } catch (error) {
      const code = error?.code ?? "";
      const reason = /network/.test(code) ? "offline" : /credential|password|user-not-found|invalid-email/.test(code) ? "wrong" : "error";
      loginError.textContent = LOGIN_ERRORS[reason];
      // A wrong password is not kept: the box is emptied (and hidden again) so the next try starts clean
      if (reason === "wrong") {
        loginPassword.value = "";
        loginPassword.type = "password";
        loginPassword.focus();
      }
    } finally {
      loginSubmit.disabled = false;
      loginSubmit.textContent = LOGIN_LABEL;
    }
  });
}
