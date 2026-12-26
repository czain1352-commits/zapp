#!/usr/bin/env node
/**
 * Patches the generated Capacitor Android project so Zapp WebRTC voice/video calls
 * have proper AndroidManifest permissions, runtime permission prompts, and a strict
 * WebChromeClient.onPermissionRequest handler.
 *
 * Usage: node ../.github/scripts/patch-android-webrtc.mjs   (run from zapp-android/)
 */
import fs from 'node:fs';
import path from 'node:path';

const projectDir = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const allowedHost = (process.env.ZAPP_ALLOWED_WEBVIEW_HOST || 'czain1352-commits.github.io').trim();

const manifestPath = path.join(projectDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const javaRoot = path.join(projectDir, 'android', 'app', 'src', 'main', 'java');

if (!fs.existsSync(manifestPath)) {
  throw new Error(`AndroidManifest.xml not found at: ${manifestPath}`);
}
if (!fs.existsSync(javaRoot)) {
  throw new Error(`Android java source directory not found at: ${javaRoot}`);
}

// ---------------------------------------------------------------------------
// 1. Patch AndroidManifest.xml (idempotent)
// ---------------------------------------------------------------------------
const REQUIRED_MANIFEST_ENTRIES = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.CAMERA" />',
  '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
  '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
  '<uses-feature android:name="android.hardware.camera" android:required="false" />',
  '<uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />',
  '<uses-feature android:name="android.hardware.camera.front" android:required="false" />',
  '<uses-feature android:name="android.hardware.microphone" android:required="false" />',
];

let manifest = fs.readFileSync(manifestPath, 'utf8');
if (!manifest.includes('</manifest>')) {
  throw new Error('Invalid AndroidManifest.xml: missing </manifest> closing tag.');
}

const missingEntries = REQUIRED_MANIFEST_ENTRIES.filter((line) => {
  const nameMatch = line.match(/android:name="([^"]+)"/);
  const tagMatch = line.match(/^<(uses-permission|uses-feature)\b/);
  if (!nameMatch || !tagMatch) return true;
  const re = new RegExp(`<${tagMatch[1]}\\b[^>]*android:name="${nameMatch[1].replace(/\./g, '\\.')}"[^>]*>`, 'i');
  return !re.test(manifest);
});

if (missingEntries.length > 0) {
  const insertion = `\n    <!-- Zapp WebRTC Camera & Microphone Permissions -->\n${missingEntries
    .map((e) => `    ${e}`)
    .join('\n')}\n`;
  manifest = manifest.replace('</manifest>', `${insertion}</manifest>`);
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log(`Patched AndroidManifest.xml with ${missingEntries.length} permission/feature entries.`);
} else {
  console.log('AndroidManifest.xml already contains all required camera & microphone entries.');
}

// ---------------------------------------------------------------------------
// 2. Locate MainActivity.java (any package name) and install WebRTC permission handler
// ---------------------------------------------------------------------------
function findMainActivity(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.name === 'MainActivity.java') {
      return full;
    }
  }
  return null;
}

const mainActivityPath = findMainActivity(javaRoot);
if (!mainActivityPath) {
  throw new Error(`MainActivity.java not found under: ${javaRoot}`);
}

const existingJava = fs.readFileSync(mainActivityPath, 'utf8');
const pkgMatch = existingJava.match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;/m);
const packageName = pkgMatch ? pkgMatch[1] : 'com.zain.zapp';

const mainActivityJava = `package ${packageName};

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Zapp Android MainActivity with strict runtime permission coordination for WebRTC
 * camera and microphone capture inside Capacitor's WebView.
 *
 * Security guarantees:
 * - Only grants RESOURCE_VIDEO_CAPTURE and RESOURCE_AUDIO_CAPTURE.
 * - Only accepts requests from the allowed HTTPS origin (or local Capacitor origin).
 * - Never grants WebView resources until Android OS runtime permissions are approved.
 * - Safely tracks permanently denied permissions so the UI can guide users to App Settings.
 */
public class MainActivity extends BridgeActivity {
    private static final String PREFS_NAME = "zapp_media_permissions";
    private static final String KEY_ASKED_CAMERA = "asked_camera";
    private static final String KEY_ASKED_AUDIO = "asked_audio";
    private static final String ALLOWED_HOST = "${allowedHost}";

    private PermissionRequest pendingWebPermissionRequest = null;
    private String[] pendingWebResources = null;
    private ActivityResultLauncher<String[]> mediaPermissionLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        mediaPermissionLauncher = registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(),
            this::handleRuntimePermissionResult
        );

        final Bridge bridge = getBridge();
        if (bridge == null) {
            return;
        }
        final WebView webView = bridge.getWebView();
        if (webView == null) {
            return;
        }

        final WebSettings settings = webView.getSettings();
        settings.setMediaPlaybackRequiresUserGesture(false);

        webView.addJavascriptInterface(new ZappPermissionsBridge(), "ZappAndroidPermissions");

        webView.setWebChromeClient(new BridgeWebChromeClient(bridge) {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> handleWebViewPermissionRequest(request));
            }

            @Override
            public void onPermissionRequestCanceled(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (pendingWebPermissionRequest == request) {
                        pendingWebPermissionRequest = null;
                        pendingWebResources = null;
                    }
                });
            }
        });
    }

    private boolean isTrustedOrigin(final Uri origin) {
        if (origin == null) {
            return false;
        }
        final String scheme = origin.getScheme();
        final String host = origin.getHost();
        if (host == null) {
            return false;
        }
        final String lowerHost = host.toLowerCase();
        if ("capacitor".equalsIgnoreCase(scheme) && "localhost".equals(lowerHost)) {
            return true;
        }
        if (!"https".equalsIgnoreCase(scheme)) {
            return false;
        }
        return lowerHost.equals(ALLOWED_HOST.toLowerCase())
            || lowerHost.equals("localhost")
            || lowerHost.equals("127.0.0.1")
            || lowerHost.equals("appassets.androidplatform.net");
    }

    private void handleWebViewPermissionRequest(final PermissionRequest request) {
        if (request == null) {
            return;
        }
        if (!isTrustedOrigin(request.getOrigin())) {
            request.deny();
            return;
        }

        final String[] requested = request.getResources();
        if (requested == null || requested.length == 0) {
            request.deny();
            return;
        }

        final List<String> allowedResources = new ArrayList<>();
        final List<String> missingAndroidPerms = new ArrayList<>();
        boolean wantsVideo = false;
        boolean wantsAudio = false;

        for (String res : requested) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                wantsVideo = true;
                allowedResources.add(res);
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                        != PackageManager.PERMISSION_GRANTED) {
                    missingAndroidPerms.add(Manifest.permission.CAMERA);
                }
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                wantsAudio = true;
                allowedResources.add(res);
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                        != PackageManager.PERMISSION_GRANTED) {
                    missingAndroidPerms.add(Manifest.permission.RECORD_AUDIO);
                }
            }
        }

        if (allowedResources.isEmpty()) {
            request.deny();
            return;
        }

        if (missingAndroidPerms.isEmpty()) {
            request.grant(allowedResources.toArray(new String[0]));
            return;
        }

        if (pendingWebPermissionRequest != null) {
            try {
                pendingWebPermissionRequest.deny();
            } catch (IllegalStateException ignored) {
                // Request already finalized by WebView
            }
            pendingWebPermissionRequest = null;
            pendingWebResources = null;
        }

        final SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        final SharedPreferences.Editor editor = prefs.edit();
        if (wantsVideo && missingAndroidPerms.contains(Manifest.permission.CAMERA)) {
            editor.putBoolean(KEY_ASKED_CAMERA, true);
        }
        if (wantsAudio && missingAndroidPerms.contains(Manifest.permission.RECORD_AUDIO)) {
            editor.putBoolean(KEY_ASKED_AUDIO, true);
        }
        editor.apply();

        pendingWebPermissionRequest = request;
        pendingWebResources = allowedResources.toArray(new String[0]);

        mediaPermissionLauncher.launch(missingAndroidPerms.toArray(new String[0]));
    }

    private void handleRuntimePermissionResult(Map<String, Boolean> results) {
        final PermissionRequest request = pendingWebPermissionRequest;
        final String[] requestedResources = pendingWebResources;
        pendingWebPermissionRequest = null;
        pendingWebResources = null;

        if (request == null || requestedResources == null) {
            return;
        }

        final List<String> grantedResources = new ArrayList<>();
        for (String res : requestedResources) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                        == PackageManager.PERMISSION_GRANTED) {
                    grantedResources.add(res);
                }
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                        == PackageManager.PERMISSION_GRANTED) {
                    grantedResources.add(res);
                }
            }
        }

        try {
            if (grantedResources.isEmpty()) {
                request.deny();
            } else {
                request.grant(grantedResources.toArray(new String[0]));
            }
        } catch (IllegalStateException ignored) {
            // Request was already cancelled while the permission dialog was visible
        }
    }

    @Override
    public void onDestroy() {
        if (pendingWebPermissionRequest != null) {
            try {
                pendingWebPermissionRequest.deny();
            } catch (IllegalStateException ignored) {
                // Ignore
            }
            pendingWebPermissionRequest = null;
            pendingWebResources = null;
        }
        super.onDestroy();
    }

    /**
     * Read-only permission status helper exposed to the trusted Zapp web origin.
     * Never grants permissions automatically — only reports status and opens App Settings.
     */
    private class ZappPermissionsBridge {
        @JavascriptInterface
        public String getPermissionState(String kind) {
            final String perm;
            final String askedKey;
            if ("camera".equals(kind)) {
                perm = Manifest.permission.CAMERA;
                askedKey = KEY_ASKED_CAMERA;
            } else if ("microphone".equals(kind)) {
                perm = Manifest.permission.RECORD_AUDIO;
                askedKey = KEY_ASKED_AUDIO;
            } else {
                return "unknown";
            }

            if (ContextCompat.checkSelfPermission(MainActivity.this, perm)
                    == PackageManager.PERMISSION_GRANTED) {
                return "granted";
            }

            final SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            final boolean askedBefore = prefs.getBoolean(askedKey, false);
            final boolean showRationale =
                ActivityCompat.shouldShowRequestPermissionRationale(MainActivity.this, perm);

            if (askedBefore && !showRationale) {
                return "permanently_denied";
            }
            return askedBefore ? "denied" : "prompt";
        }

        @JavascriptInterface
        public boolean openAppSettings() {
            final Bridge bridge = getBridge();
            if (bridge == null || bridge.getWebView() == null) {
                return false;
            }
            runOnUiThread(() -> {
                Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", getPackageName(), null));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            });
            return true;
        }
    }
}
`;

fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');
console.log(`Patched MainActivity.java at ${mainActivityPath} (package ${packageName}, allowed host ${allowedHost}).`);
