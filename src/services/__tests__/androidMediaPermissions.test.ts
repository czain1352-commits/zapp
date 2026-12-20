import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildVideoConstraintFallbacks,
  classifyMediaError,
} from '../mediaPermissions';

const ROOT_DIR = path.resolve(__dirname, '../../..');
const PATCH_SCRIPT = path.join(ROOT_DIR, '.github', 'scripts', 'patch-android-webrtc.mjs');
const APK_WORKFLOW = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'apk.yml'), 'utf8');

describe('Android APK WebRTC Patch Script & Workflow', () => {
  it('invokes patch-android-webrtc.mjs after cap sync android in apk.yml', () => {
    assert.match(APK_WORKFLOW, /npx cap sync android[\s\S]*patch-android-webrtc\.mjs/);
    assert.match(APK_WORKFLOW, /"cleartext": false/);
  });

  it('idempotently patches AndroidManifest.xml and MainActivity.java with strict permissions', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zapp-apk-patch-test-'));
    try {
      const mainDir = path.join(tmpDir, 'android', 'app', 'src', 'main');
      const javaDir = path.join(mainDir, 'java', 'com', 'zain', 'zapp');
      fs.mkdirSync(javaDir, { recursive: true });

      fs.writeFileSync(
        path.join(mainDir, 'AndroidManifest.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="Zapp" />
    <uses-permission android:name="android.permission.INTERNET" />
</manifest>
`,
      );
      fs.writeFileSync(
        path.join(javaDir, 'MainActivity.java'),
        `package com.zain.zapp;\nimport com.getcapacitor.BridgeActivity;\npublic class MainActivity extends BridgeActivity {}\n`,
      );

      // Run patch twice to verify idempotency
      execFileSync(process.execPath, [PATCH_SCRIPT, tmpDir]);
      execFileSync(process.execPath, [PATCH_SCRIPT, tmpDir]);

      const manifest = fs.readFileSync(path.join(mainDir, 'AndroidManifest.xml'), 'utf8');
      assert.equal((manifest.match(/android\.permission\.CAMERA/g) || []).length, 1);
      assert.equal((manifest.match(/android\.permission\.RECORD_AUDIO/g) || []).length, 1);
      assert.equal((manifest.match(/android\.permission\.MODIFY_AUDIO_SETTINGS/g) || []).length, 1);
      assert.equal((manifest.match(/android\.permission\.INTERNET/g) || []).length, 1);
      assert.match(manifest, /android\.hardware\.camera" android:required="false"/);
      assert.match(manifest, /android\.hardware\.microphone" android:required="false"/);

      const java = fs.readFileSync(path.join(javaDir, 'MainActivity.java'), 'utf8');
      assert.match(java, /package com\.zain\.zapp;/);
      assert.match(java, /extends BridgeActivity/);
      assert.match(java, /new BridgeWebChromeClient\(bridge\)/);
      assert.match(java, /public void onPermissionRequest\(final PermissionRequest request\)/);
      assert.match(java, /PermissionRequest\.RESOURCE_VIDEO_CAPTURE/);
      assert.match(java, /PermissionRequest\.RESOURCE_AUDIO_CAPTURE/);
      assert.match(java, /isTrustedOrigin\(request\.getOrigin\(\)\)/);
      assert.match(java, /czain1352-commits\.github\.io/);
      assert.match(java, /RequestMultiplePermissions/);
      assert.match(java, /shouldShowRequestPermissionRationale/);
      assert.match(java, /setMediaPlaybackRequiresUserGesture\(false\)/);
      assert.match(java, /addJavascriptInterface\(new ZappPermissionsBridge\(\), "ZappAndroidPermissions"\)/);
      assert.match(java, /ACTION_APPLICATION_DETAILS_SETTINGS/);
      // Must never blindly grant all requested resources without filtering
      assert.ok(!java.includes('request.grant(request.getResources())'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('WebRTC Media Error Classification & Constraint Fallbacks', () => {
  it('distinguishes camera permission denied, permanently denied, busy, not found, overconstrained, and insecure origin', () => {
    const camDeniedAndroid = classifyMediaError(
      Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }),
      'camera',
      { isAndroidApp: true, nativeState: 'denied' },
    );
    assert.equal(camDeniedAndroid.code, 'permission_denied');
    assert.equal(camDeniedAndroid.isPermissionDenied, true);
    assert.match(camDeniedAndroid.message, /Camera permission denied/i);
    assert.match(camDeniedAndroid.message, /Zapp app permissions/i);

    const camPermDenied = classifyMediaError(
      Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }),
      'camera',
      { isAndroidApp: true, nativeState: 'permanently_denied' },
    );
    assert.equal(camPermDenied.code, 'permanently_denied');
    assert.equal(camPermDenied.isPermanentlyDenied, true);
    assert.match(camPermDenied.message, /permanently denied/i);

    const micDenied = classifyMediaError(
      Object.assign(new Error('Denied'), { name: 'NotAllowedError' }),
      'microphone',
      { isAndroidApp: false, nativeState: 'unknown' },
    );
    assert.equal(micDenied.code, 'permission_denied');
    assert.match(micDenied.message, /Microphone permission denied/i);

    const busy = classifyMediaError(
      Object.assign(new Error('Could not start video source'), { name: 'NotReadableError' }),
      'camera',
    );
    assert.equal(busy.code, 'busy');
    assert.match(busy.message, /already in use/i);

    const missing = classifyMediaError(
      Object.assign(new Error('Requested device not found'), { name: 'NotFoundError' }),
      'camera',
    );
    assert.equal(missing.code, 'not_found');
    assert.match(missing.message, /No usable camera/i);

    const over = classifyMediaError(
      Object.assign(new Error('Constraint failed'), { name: 'OverconstrainedError' }),
      'camera',
    );
    assert.equal(over.code, 'overconstrained');

    const insecure = classifyMediaError(
      Object.assign(new Error('Only secure origins are allowed'), { name: 'SecurityError' }),
      'camera',
    );
    assert.equal(insecure.code, 'insecure_origin');
    assert.match(insecure.message, /HTTPS/i);
  });

  it('builds progressive facingMode ideal fallbacks without hard max resolution caps', () => {
    const fallbacks = buildVideoConstraintFallbacks('user', { lowData: false });
    assert.equal(fallbacks.length, 4);
    const first = fallbacks[0] as MediaTrackConstraints;
    assert.deepEqual(first.facingMode, { ideal: 'user' });
    assert.equal(typeof (first.width as ConstrainULongRange)?.max, 'undefined');
    assert.equal(typeof (first.height as ConstrainULongRange)?.max, 'undefined');
    assert.equal(fallbacks[3], true);

    const rearLow = buildVideoConstraintFallbacks('environment', { lowData: true });
    assert.deepEqual((rearLow[0] as MediaTrackConstraints).facingMode, { ideal: 'environment' });
  });
});
