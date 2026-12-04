/**
 * Clean Capacitor Native Bridge (Android / iOS / Web safe)
 * Handles system bars, keyboard viewport awareness, haptics, wake-lock & file share.
 */

import { Capacitor, registerPlugin } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { App } from '@capacitor/app';
import { Keyboard, KeyboardStyle } from '@capacitor/keyboard';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const HakiWidgetBridge = registerPlugin('HakiWidgetBridge');

class NativeBridge {
  constructor() {
    this.isNative = Capacitor.isNativePlatform();
    this.backHandler = null;
    this._keyboardListenersAttached = false;
    this.hapticsEnabled = true;
    this.soundEnabled = false;
  }

  setFeedbackPrefs({ hapticsEnabled, soundEnabled } = {}) {
    if (typeof hapticsEnabled === 'boolean') this.hapticsEnabled = hapticsEnabled;
    if (typeof soundEnabled === 'boolean') this.soundEnabled = soundEnabled;
  }

  isTouchDevice() {
    if (this.isNative) return true;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try {
        return window.matchMedia('(pointer: coarse)').matches;
      } catch {}
    }
    return false;
  }

  async init(theme = 'dark') {
    try {
      await SplashScreen.hide({ fadeOutDuration: 160 });
    } catch {}
    await this.syncTheme(theme);

    if (this.isNative) {
      try {
        App.addListener('backButton', () => {
          if (typeof this.backHandler === 'function') {
            this.backHandler();
          }
        });
      } catch {}
    }

    this._setupKeyboardAwareness();
  }

  _setKeyboardOpen(isOpen) {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('keyboard-open', Boolean(isOpen));
  }

  _setupKeyboardAwareness() {
    if (this._keyboardListenersAttached || typeof document === 'undefined') return;
    this._keyboardListenersAttached = true;

    const scrollActiveInput = () => {
      const el = document.activeElement;
      if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return;
      if (el.type === 'date' || el.type === 'checkbox' || el.type === 'file') return;
      setTimeout(() => {
        try {
          el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch {}
      }, 180);
    };

    if (this.isNative) {
      try {
        Keyboard.addListener('keyboardWillShow', () => {
          this._setKeyboardOpen(true);
          scrollActiveInput();
        });
        Keyboard.addListener('keyboardDidShow', () => {
          this._setKeyboardOpen(true);
          scrollActiveInput();
        });
        Keyboard.addListener('keyboardWillHide', () => {
          this._setKeyboardOpen(false);
        });
        Keyboard.addListener('keyboardDidHide', () => {
          this._setKeyboardOpen(false);
        });
      } catch {}
    } else {
      // Fallback for mobile browsers & Android Chrome PWA
      document.addEventListener('focusin', (e) => {
        const tag = e.target?.tagName;
        const type = e.target?.type;
        if ((tag === 'INPUT' && !['date', 'checkbox', 'file', 'button', 'submit'].includes(type)) || tag === 'TEXTAREA') {
          if (this.isTouchDevice()) {
            this._setKeyboardOpen(true);
          }
          scrollActiveInput();
        }
      });
      document.addEventListener('focusout', () => {
        setTimeout(() => {
          const active = document.activeElement;
          const isText = active && (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && !['date', 'checkbox', 'file', 'button', 'submit'].includes(active.type)));
          if (!isText) this._setKeyboardOpen(false);
        }, 80);
      });
    }
  }

  setBackHandler(fn) {
    this.backHandler = fn;
    if (typeof window !== 'undefined') {
      window.__hakiTriggerBack = () => this.backHandler?.();
    }
    return () => {
      if (this.backHandler === fn) this.backHandler = null;
      if (typeof window !== 'undefined' && !this.backHandler) {
        delete window.__hakiTriggerBack;
      }
    };
  }

  setDeepLinkHandler(fn) {
    if (typeof fn !== 'function') return () => {};
    let active = true;
    let listenerHandle = null;

    if (this.isNative) {
      try {
        App.getLaunchUrl().then((res) => {
          if (active && res?.url) fn(res.url);
        }).catch(() => {});
        App.addListener('appUrlOpen', (evt) => {
          if (active && evt?.url) fn(evt.url);
        }).then((h) => {
          if (active) listenerHandle = h;
          else h?.remove?.();
        }).catch(() => {});
      } catch {}
    } else if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const shortcut = params.get('shortcut');
        if (shortcut) fn(`haki://${shortcut}`);
      } catch {}
    }

    return () => {
      active = false;
      try { listenerHandle?.remove?.(); } catch {}
    };
  }

  async syncTheme(theme) {
    const isLight = theme === 'light';
    const bgHex = isLight ? '#E3E5EA' : '#050608';
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.dataset.skin = 'instrument';
      root.classList.toggle('theme-light', isLight);
      root.classList.toggle('theme-dark', !isLight);
      root.style.backgroundColor = bgHex;
      root.style.colorScheme = isLight ? 'light' : 'dark';
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', bgHex);
    }
    if (this.isNative) {
      try {
        await StatusBar.setOverlaysWebView({ overlay: false });
        await StatusBar.setStyle({ style: isLight ? Style.Light : Style.Dark });
        await StatusBar.setBackgroundColor({ color: bgHex });
      } catch {}
      try {
        await Keyboard.setStyle({ style: isLight ? KeyboardStyle.Light : KeyboardStyle.Dark });
      } catch {}
      try {
        await HakiWidgetBridge.syncSystemBars({ isLight, bgHex });
      } catch {}
    }
  }

  /* General-purpose haptics disabled per Phase 7: haptics trigger strictly via src/lib/feedback.js on setComplete, finish, and pr */
  async hapticLight() {}
  async hapticMedium() {}
  async hapticSelection() {}
  async hapticSuccess() {}

  async keepAwake() {
    if (this.isNative) {
      try { await KeepAwake.keepAwake(); } catch {}
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.wakeLock?.request) {
      try {
        if (!this._webWakeLock) {
          this._webWakeLock = await navigator.wakeLock.request('screen');
        }
      } catch {}
    }
  }

  async allowSleep() {
    if (this.isNative) {
      try { await KeepAwake.allowSleep(); } catch {}
      return;
    }
    if (this._webWakeLock) {
      try { await this._webWakeLock.release(); } catch {}
      this._webWakeLock = null;
    }
  }

  async exitApp() {
    if (!this.isNative) return;
    try { await App.exitApp(); } catch {}
  }

  async minimizeApp() {
    if (!this.isNative) return;
    try {
      await App.minimizeApp();
    } catch {
      try { await App.exitApp(); } catch {}
    }
  }

  async syncWidgetData(payload = {}) {
    if (!this.isNative || !payload || typeof payload !== 'object') return false;
    try {
      await HakiWidgetBridge.updateWidgetData(payload);
      return true;
    } catch {
      return false;
    }
  }

  _uniqueCacheFilename(filename) {
    const clean = String(filename || 'haki-share.png');
    const dot = clean.lastIndexOf('.');
    const stamp = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    if (dot > 0) {
      return `${clean.slice(0, dot)}_${stamp}${clean.slice(dot)}`;
    }
    return `${clean}_${stamp}`;
  }

  async _pruneOldShareCacheFiles(keepFilename) {
    if (!this.isNative) return;
    try {
      const listing = await Filesystem.readdir({ path: '', directory: Directory.Cache });
      const entries = Array.isArray(listing?.files) ? listing.files : [];
      const sharePngs = entries
        .map((f) => (typeof f === 'string' ? f : f?.name))
        .filter((name) =>
          name &&
          name !== keepFilename &&
          /^haki-(workout|week|month)-.*\.png$/i.test(name)
        );
      for (const oldName of sharePngs) {
        try {
          await Filesystem.deleteFile({ path: oldName, directory: Directory.Cache });
        } catch {}
      }
    } catch {}
  }

  async saveImageToGallery({ filename = 'haki-poster.png', base64, mimeType = 'image/png', album = 'HAKI' }) {
    if (!base64) return { ok: false, error: 'Missing image data' };
    const cleanBase64 = String(base64).includes(',') ? String(base64).split(',')[1] : String(base64);
    const uniqueName = this._uniqueCacheFilename(filename);

    if (this.isNative) {
      try {
        const res = await HakiWidgetBridge.saveImageToGallery({
          filename: uniqueName,
          base64: cleanBase64,
          mimeType,
          album,
        });
        if (res?.ok) {
          return { ok: true, method: 'gallery', path: res.album || `Pictures/${album}` };
        }
      } catch {}

      try {
        await Filesystem.writeFile({
          path: `${album}/${uniqueName}`,
          data: cleanBase64,
          directory: Directory.Documents,
          recursive: true,
        });
        return { ok: true, method: 'documents', path: `Documents/${album}` };
      } catch (err) {
        return { ok: false, error: err?.message || 'Could not save image' };
      }
    }

    // Web browser direct file download (never opens Web Share)
    try {
      const bin = atob(cleanBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return { ok: true, method: 'download' };
    } catch (err) {
      return { ok: false, error: err?.message || 'Download failed' };
    }
  }

  async shareOrDownloadFile({ filename, content, mimeType = 'application/json', isBase64 = false, title = 'HAKI Export' }) {
    if (this.isNative) {
      try {
        const isImage = String(mimeType).startsWith('image/');
        const cacheName = isImage ? this._uniqueCacheFilename(filename) : filename;
        const res = await Filesystem.writeFile({
          path: cacheName,
          data: content,
          directory: Directory.Cache,
          ...(isBase64 ? {} : { encoding: Encoding.UTF8 }),
        });
        if (isImage) {
          this._pruneOldShareCacheFiles(cacheName);
        }
        await Share.share({
          title,
          url: res.uri,
          files: [res.uri],
          dialogTitle: title,
        });
        return { ok: true, method: 'native-share' };
      } catch (err) {
        return { ok: false, error: err?.message || 'Could not share file' };
      }
    }

    // Web Share API fallback (for image/file shares on supported mobile browsers)
    if (isBase64 && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
      try {
        const bin = atob(content);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const file = new File([bytes], filename, { type: mimeType });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ title, files: [file] });
          return { ok: true, method: 'web-share' };
        }
      } catch (err) {
        if (err?.name === 'AbortError') return { ok: false, error: 'Share cancelled' };
      }
    }

    // Web download fallback
    try {
      let url;
      if (isBase64) {
        url = `data:${mimeType};base64,${content}`;
      } else {
        const blob = new Blob([content], { type: mimeType });
        url = URL.createObjectURL(blob);
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (!isBase64) {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      return { ok: true, method: 'download' };
    } catch (err) {
      return { ok: false, error: err?.message || 'Download failed' };
    }
  }
}

export const nativeBridge = new NativeBridge();
