/*
 * DMEnc: opens the encrypted adventure files (written by tools/build.py in the private
 * dm-screen-source repo).
 *
 * - keywrap.json (site root) holds the content key, locked with the site password:
 *   key = wrapped XOR PBKDF2-SHA256(password, salt, iter, 32 bytes). "check" is the first
 *   16 bytes of HMAC-SHA256(key, "dm-screen-check"), so a wrong password is caught.
 * - Once unlocked, the raw key is kept on this device (localStorage "dm-content-key"),
 *   like the password lock's own "lr-unlock".
 * - Each file is stored at <adventure>/enc/<name>.bin, where name is the first 24 hex
 *   digits of HMAC-SHA256(key, "name:" + path), as nonce (12 bytes) + AES-256-GCM
 *   ciphertext, with the path as associated data.
 *
 * Keep in step with tools/build.py and tools/set_password.py.
 */
(function () {
  var KEY_STORE = "dm-content-key";
  var root = new URL(".", document.currentScript.src).href; // the site root, wherever enc.js is loaded from
  var te = new TextEncoder();
  var b64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
  var toB64 = function (u) { var s = ""; u.forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s); };
  var hex = function (buf) { return Array.from(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, "0"); }).join(""); };
  var keys = null; // { aes, mac }

  function load(raw) {
    return Promise.all([
      crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]),
      crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]),
    ]).then(function (k) { keys = { aes: k[0], mac: k[1] }; return keys; });
  }
  function stored() { try { return localStorage.getItem(KEY_STORE); } catch (e) { return null; } }

  var wrapPromise = null;
  function keywrap() {
    if (!wrapPromise) wrapPromise = fetch(root + "keywrap.json", { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return wrapPromise;
  }

  var DMEnc = {
    /** "ready" (key on this device), "locked" (needs the password), or "unset" (no keywrap.json yet). */
    status: function () {
      if (stored()) return Promise.resolve("ready");
      return keywrap().then(function (w) { return w ? "locked" : "unset"; });
    },
    /** Unlock with the site password. Resolves true if it was right. */
    unlock: function (password) {
      return keywrap().then(function (w) {
        if (!w) return false;
        return crypto.subtle.importKey("raw", te.encode(password), "PBKDF2", false, ["deriveBits"])
          .then(function (pk) { return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: b64(w.salt), iterations: w.iter }, pk, 256); })
          .then(function (pad) {
            var p = new Uint8Array(pad), wr = b64(w.wrapped), raw = new Uint8Array(32);
            for (var i = 0; i < 32; i++) raw[i] = wr[i] ^ p[i];
            return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
              .then(function (mk) { return crypto.subtle.sign("HMAC", mk, te.encode("dm-screen-check")); })
              .then(function (sig) {
                if (toB64(new Uint8Array(sig).slice(0, 16)) !== w.check) return false;
                try { localStorage.setItem(KEY_STORE, toB64(raw)); } catch (e) {}
                return load(raw).then(function () { return true; });
              });
          });
      });
    },
    forget: function () { keys = null; try { localStorage.removeItem(KEY_STORE); } catch (e) {} },
    _keys: function () {
      if (keys) return Promise.resolve(keys);
      var s = stored();
      if (!s) return Promise.reject(new Error("locked"));
      return load(b64(s));
    },
    /** The encrypted file's address for a served path, e.g. ("reach-for-the-stars", "content/02_The_Job.md"). */
    url: function (adv, path) {
      return DMEnc._keys().then(function (k) { return crypto.subtle.sign("HMAC", k.mac, te.encode("name:" + path)); })
        .then(function (sig) { return root + adv + "/enc/" + hex(sig).slice(0, 24) + ".bin"; });
    },
    bytes: function (adv, path) {
      return Promise.all([DMEnc._keys(), DMEnc.url(adv, path)]).then(function (a) {
        return fetch(a[1]).then(function (r) {
          if (!r.ok) throw new Error(path + ": " + r.status);
          return r.arrayBuffer();
        }).then(function (buf) {
          var u = new Uint8Array(buf);
          return crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12), additionalData: te.encode(path) }, a[0].aes, u.slice(12));
        });
      });
    },
    text: function (adv, path) { return DMEnc.bytes(adv, path).then(function (b) { return new TextDecoder().decode(b); }); },
    blob: function (adv, path) {
      var type = /\.png$/i.test(path) ? "image/png" : /\.webp$/i.test(path) ? "image/webp" : "image/jpeg";
      return DMEnc.bytes(adv, path).then(function (b) { return new Blob([b], { type: type }); });
    },
  };
  window.DMEnc = DMEnc;
})();
